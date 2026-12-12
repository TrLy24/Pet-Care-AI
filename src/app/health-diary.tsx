import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getDatabase } from '@/data/local/database';
import { WeightLogDao, type LocalWeightLog } from '@/data/local/WeightLogDao';
import { healthDiaryRepository, type HealthLog, type HealthLogType } from '@/data/repositories/HealthDiaryRepositorySupabase';
import { usePetStore } from '@/presentation/stores/usePetStore';
import { useSyncStore } from '@/presentation/stores/useSyncStore';
import { useAppTheme } from '@/presentation/theme';

const healthTypes: Array<{ value: HealthLogType; label: string; icon: string }> = [
  { value: 'symptom', label: 'Triệu chứng', icon: 'heart-pulse' },
  { value: 'checkup', label: 'Khám bệnh', icon: 'stethoscope' },
  { value: 'medication', label: 'Thuốc', icon: 'pill' },
  { value: 'meal', label: 'Bữa ăn', icon: 'food-apple-outline' },
  { value: 'note', label: 'Khác', icon: 'notebook-outline' },
];

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export default function HealthDiaryScreen() {
  const { colors, typography: typo, spacing, radius } = useAppTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ petId?: string }>();
  const { pets, selectedPet } = usePetStore();
  const pet = pets.find((item) => item.id === params.petId) ?? selectedPet ?? pets[0] ?? null;

  const [weights, setWeights] = useState<LocalWeightLog[]>([]);
  const [entries, setEntries] = useState<HealthLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [modal, setModal] = useState<'weight' | 'health' | null>(null);
  const [weightInput, setWeightInput] = useState('');
  const [weightNote, setWeightNote] = useState('');
  const [healthType, setHealthType] = useState<HealthLogType>('note');
  const [healthTitle, setHealthTitle] = useState('');
  const [healthDescription, setHealthDescription] = useState('');

  const loadData = useCallback(async () => {
    if (!pet) return;
    try {
      const database = await getDatabase();
      const localWeights = await new WeightLogDao(database).getByPetId(pet.id);
      setWeights(localWeights);
      try {
        setEntries(await healthDiaryRepository.getByPetId(pet.id));
        setError(null);
      } catch (healthError) {
        setError(healthError instanceof Error ? healthError.message : 'Không thể tải lịch sử sức khỏe trực tuyến.');
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Không thể tải nhật ký sức khỏe.');
    } finally {
      setIsLoading(false);
    }
  }, [pet]);

  useEffect(() => {
    let active = true;
    if (!pet) return () => { active = false; };

    const fetchDiary = async () => {
      try {
        const database = await getDatabase();
        const localWeights = await new WeightLogDao(database).getByPetId(pet.id);
        if (!active) return;
        setWeights(localWeights);
        try {
          const healthEntries = await healthDiaryRepository.getByPetId(pet.id);
          if (active) {
            setEntries(healthEntries);
            setError(null);
          }
        } catch (healthError) {
          if (active) setError(healthError instanceof Error ? healthError.message : 'Không thể tải lịch sử sức khỏe trực tuyến.');
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Không thể tải nhật ký sức khỏe.');
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void fetchDiary();
    return () => { active = false; };
  }, [pet]);

  const chart = useMemo(() => {
    const recent = weights.slice(-7);
    if (!recent.length) return { points: '', dots: [] as Array<{ x: number; y: number; log: LocalWeightLog }> };
    const values = recent.map((log) => log.weight_kg);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = Math.max(max - min, 0.5);
    const dots = recent.map((log, index) => ({
      x: recent.length === 1 ? 50 : 8 + (index / (recent.length - 1)) * 84,
      y: 82 - ((log.weight_kg - min) / range) * 62,
      log,
    }));
    return { points: dots.map(({ x, y }) => `${x},${y}`).join(' '), dots };
  }, [weights]);

  const saveWeight = async () => {
    if (!pet) return;
    const value = Number(weightInput.replace(',', '.'));
    if (!Number.isFinite(value) || value <= 0 || value > 500) {
      Alert.alert('Cân nặng chưa hợp lệ', 'Nhập cân nặng lớn hơn 0 và không quá 500 kg.');
      return;
    }
    setIsSaving(true);
    try {
      const database = await getDatabase();
      await new WeightLogDao(database).add(pet.id, value, weightNote.trim() || undefined);
      setWeightInput('');
      setWeightNote('');
      setModal(null);
      await loadData();
      void useSyncStore.getState().syncNow();
    } catch (saveError) {
      Alert.alert('Chưa lưu được', saveError instanceof Error ? saveError.message : 'Không thể lưu lần cân này.');
    } finally {
      setIsSaving(false);
    }
  };

  const saveHealthEntry = async () => {
    if (!pet) return;
    if (!healthTitle.trim()) {
      Alert.alert('Thiếu tiêu đề', 'Hãy nhập nội dung ngắn cho ghi nhận sức khỏe.');
      return;
    }
    setIsSaving(true);
    try {
      await healthDiaryRepository.add(pet.id, healthType, healthTitle, healthDescription);
      setHealthTitle('');
      setHealthDescription('');
      setModal(null);
      await loadData();
    } catch (saveError) {
      Alert.alert('Chưa lưu được', saveError instanceof Error ? saveError.message : 'Không thể lưu ghi nhận sức khỏe.');
    } finally {
      setIsSaving(false);
    }
  };

  const cardStyle = { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.xl };
  const inputStyle = [styles.input, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm, backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Quay lại">
          <MaterialCommunityIcons name="arrow-left" size={24} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1, marginLeft: spacing.md }}>
          <Text style={[typo.titleLarge, { color: colors.text, fontWeight: '800' }]}>Nhật ký sức khỏe</Text>
          <Text style={[typo.bodySmall, { color: colors.textSecondary }]}>{pet ? `Theo dõi ${pet.name} mỗi ngày` : 'Theo dõi cân nặng và thay đổi sức khỏe'}</Text>
        </View>
        <MaterialCommunityIcons name="heart-pulse" size={24} color={colors.primary} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: insets.bottom + spacing.xxl }} showsVerticalScrollIndicator={false}>
        {!pet ? (
          <View style={[styles.card, cardStyle, { padding: spacing.lg }]}>
            <Text style={[typo.bodyMedium, { color: colors.textSecondary }]}>Thêm thú cưng để bắt đầu nhật ký sức khỏe.</Text>
          </View>
        ) : (
          <>
            <View style={[styles.petBanner, { backgroundColor: colors.primaryContainer, borderRadius: radius.xl }]}>
              <View style={[styles.petIcon, { backgroundColor: colors.surface }]}>
                <MaterialCommunityIcons name={pet.species === 'dog' ? 'dog' : 'cat'} size={25} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '800' }]}>{pet.name}</Text>
                <Text style={[typo.bodySmall, { color: colors.textSecondary }]}>{pet.breedName || pet.breed || (pet.species === 'dog' ? 'Chó cưng' : 'Mèo cưng')}</Text>
              </View>
              <Pressable
                onPress={() => router.push({ pathname: '/pet-id', params: { petId: pet.id } })}
                style={[styles.iconButton, { backgroundColor: colors.surface }]}
                accessibilityRole="button"
                accessibilityLabel="Mở mã QR định danh"
              >
                <MaterialCommunityIcons name="qrcode" size={21} color={colors.primary} />
              </Pressable>
            </View>

            <View style={[styles.card, cardStyle, { marginTop: spacing.md, padding: spacing.md }]}>
              <View style={styles.sectionHeading}>
                <View>
                  <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '800' }]}>Diễn biến cân nặng</Text>
                  <Text style={[typo.bodySmall, { color: colors.textSecondary, marginTop: 2 }]}>Lịch sử các lần cân đã ghi</Text>
                </View>
                <Pressable onPress={() => setModal('weight')} style={[styles.addButton, { backgroundColor: colors.primary }]}>
                  <MaterialCommunityIcons name="plus" size={17} color={colors.onPrimary} />
                  <Text style={[typo.labelSmall, { color: colors.onPrimary, fontWeight: '700' }]}>Ghi cân</Text>
                </Pressable>
              </View>

              <View style={[styles.weightSummary, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
                <View>
                  <Text style={[typo.labelSmall, { color: colors.textSecondary }]}>LẦN CÂN GẦN NHẤT</Text>
                  <Text style={[typo.headlineSmall, { color: colors.primary, fontWeight: '800', marginTop: 3 }]}>
                    {weights.length ? `${weights[weights.length - 1].weight_kg.toFixed(1)} kg` : `${pet.weightKg.toFixed(1)} kg`}
                  </Text>
                  <Text style={[typo.caption, { color: colors.textSecondary }]}>
                    {weights.length ? formatDate(weights[weights.length - 1].measured_at) : 'Cân nặng trong hồ sơ'}
                  </Text>
                </View>
                {weights.length > 1 && (
                  <View style={[styles.changePill, { backgroundColor: colors.primaryContainer }]}>
                    <MaterialCommunityIcons name="chart-line" size={18} color={colors.primary} />
                    <Text style={[typo.labelSmall, { color: colors.primary, fontWeight: '700' }]}>
                      {weights[weights.length - 1].weight_kg - weights[weights.length - 2].weight_kg > 0 ? '+' : ''}
                      {(weights[weights.length - 1].weight_kg - weights[weights.length - 2].weight_kg).toFixed(1)} kg
                    </Text>
                  </View>
                )}
              </View>

              {chart.dots.length > 0 ? (
                <>
                  <Svg width="100%" height={126} viewBox="0 0 100 100" preserveAspectRatio="none" style={{ marginTop: spacing.sm }}>
                    <Polyline points={chart.points} fill="none" stroke={colors.primary} strokeWidth={2.2} />
                    {chart.dots.map((dot) => (
                      <Circle key={dot.log.id} cx={dot.x} cy={dot.y} r={2.8} fill={colors.primary} stroke={colors.surface} strokeWidth={1.2} />
                    ))}
                  </Svg>
                  <View style={styles.chartLabels}>
                    {chart.dots.map((dot) => (
                      <View key={`label-${dot.log.id}`} style={{ alignItems: 'center', flex: 1 }}>
                        <Text numberOfLines={1} style={[typo.caption, { color: colors.textSecondary, fontSize: 10 }]}>{formatDate(dot.log.measured_at).slice(0, 5)}</Text>
                      </View>
                    ))}
                  </View>
                </>
              ) : (
                <View style={[styles.emptyChart, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
                  <MaterialCommunityIcons name="chart-timeline-variant" size={24} color={colors.textTertiary} />
                  <Text style={[typo.bodySmall, { color: colors.textSecondary, marginTop: 6 }]}>Ghi lần cân đầu tiên để xem biểu đồ</Text>
                </View>
              )}
            </View>

            <View style={[styles.card, cardStyle, { marginTop: spacing.md, padding: spacing.md }]}>
              <View style={styles.sectionHeading}>
                <View>
                  <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '800' }]}>Lịch sử sức khỏe</Text>
                  <Text style={[typo.bodySmall, { color: colors.textSecondary, marginTop: 2 }]}>Triệu chứng, khám bệnh, thuốc và ghi chú</Text>
                </View>
                <Pressable onPress={() => setModal('health')} style={[styles.addButton, { backgroundColor: colors.primary }]}>
                  <MaterialCommunityIcons name="plus" size={17} color={colors.onPrimary} />
                  <Text style={[typo.labelSmall, { color: colors.onPrimary, fontWeight: '700' }]}>Thêm</Text>
                </Pressable>
              </View>
              {isLoading ? (
                <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
              ) : error ? (
                <Text accessibilityRole="alert" style={[typo.bodySmall, { color: colors.error, marginTop: spacing.md }]}>{error}</Text>
              ) : entries.length ? (
                entries.map((entry, index) => {
                  const type = healthTypes.find((item) => item.value === entry.type) ?? healthTypes[4];
                  return (
                    <View key={entry.id} style={[styles.entry, { borderTopColor: colors.border, borderTopWidth: index === 0 ? 0 : 1 }]}>
                      <View style={[styles.entryIcon, { backgroundColor: colors.primaryContainer }]}>
                        <MaterialCommunityIcons name={type.icon as 'heart-pulse'} size={18} color={colors.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.entryTitleRow}>
                          <Text style={[typo.titleSmall, { color: colors.text, fontWeight: '700', flex: 1 }]}>{entry.title}</Text>
                          <Text style={[typo.caption, { color: colors.textTertiary }]}>{formatDate(entry.logged_at)}</Text>
                        </View>
                        <Text style={[typo.caption, { color: colors.primary, marginTop: 2 }]}>{type.label}</Text>
                        {!!entry.description && <Text style={[typo.bodySmall, { color: colors.textSecondary, marginTop: 5 }]}>{entry.description}</Text>}
                      </View>
                    </View>
                  );
                })
              ) : (
                <Text style={[typo.bodySmall, { color: colors.textSecondary, marginTop: spacing.md }]}>Chưa có ghi nhận nào. Thêm một ghi chú để theo dõi thay đổi của bé.</Text>
              )}

              {!!weights.length && (
                <View style={[styles.weightHistory, { borderTopColor: colors.border }]}>
                  <Text style={[typo.labelMedium, { color: colors.text, fontWeight: '700', marginBottom: 8 }]}>Các lần cân gần đây</Text>
                  {weights.slice(-4).reverse().map((log) => (
                    <View key={log.id} style={styles.weightRow}>
                      <Text style={[typo.bodySmall, { color: colors.textSecondary }]}>{formatDate(log.measured_at)}</Text>
                      <Text style={[typo.labelMedium, { color: colors.text, fontWeight: '700' }]}>{log.weight_kg.toFixed(1)} kg</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>

      <Modal visible={modal !== null} transparent animationType="slide" onRequestClose={() => setModal(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setModal(null)} />
          <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + spacing.md }]}>
            <View style={styles.sheetHeading}>
              <Text style={[typo.titleLarge, { color: colors.text, fontWeight: '800' }]}>
                {modal === 'weight' ? 'Ghi nhận cân nặng' : 'Ghi chú sức khỏe'}
              </Text>
              <Pressable onPress={() => setModal(null)} accessibilityRole="button" accessibilityLabel="Đóng">
                <MaterialCommunityIcons name="close" size={23} color={colors.textSecondary} />
              </Pressable>
            </View>
            {modal === 'weight' ? (
              <>
                <TextInput
                  accessibilityLabel="Cân nặng tính bằng kilogram"
                  placeholder="Cân nặng (kg)"
                  placeholderTextColor={colors.textTertiary}
                  keyboardType="decimal-pad"
                  value={weightInput}
                  onChangeText={setWeightInput}
                  style={[inputStyle, { fontSize: 18, fontWeight: '700' }]}
                />
                <TextInput
                  accessibilityLabel="Ghi chú lần cân"
                  placeholder="Ghi chú (không bắt buộc)"
                  placeholderTextColor={colors.textTertiary}
                  maxLength={200}
                  value={weightNote}
                  onChangeText={setWeightNote}
                  style={inputStyle}
                />
              </>
            ) : (
              <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: spacing.sm }}>
                  {healthTypes.map((type) => (
                    <Pressable
                      key={type.value}
                      onPress={() => setHealthType(type.value)}
                      style={[styles.typeChip, { backgroundColor: healthType === type.value ? colors.primary : colors.inputBackground, borderColor: healthType === type.value ? colors.primary : colors.border }]}
                    >
                      <Text style={[typo.labelSmall, { color: healthType === type.value ? colors.onPrimary : colors.textSecondary }]}>{type.label}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
                <TextInput
                  accessibilityLabel="Tiêu đề ghi chú sức khỏe"
                  placeholder="Ví dụ: Ăn ít hơn thường ngày"
                  placeholderTextColor={colors.textTertiary}
                  maxLength={120}
                  value={healthTitle}
                  onChangeText={setHealthTitle}
                  style={inputStyle}
                />
                <TextInput
                  accessibilityLabel="Mô tả ghi chú sức khỏe"
                  placeholder="Mô tả thêm (không bắt buộc)"
                  placeholderTextColor={colors.textTertiary}
                  multiline
                  maxLength={1200}
                  value={healthDescription}
                  onChangeText={setHealthDescription}
                  style={[inputStyle, { minHeight: 94, textAlignVertical: 'top' }]}
                />
              </>
            )}
            <Pressable
              onPress={() => void (modal === 'weight' ? saveWeight() : saveHealthEntry())}
              disabled={isSaving}
              style={[styles.saveButton, { backgroundColor: colors.primary, opacity: isSaving ? 0.65 : 1 }]}
            >
              {isSaving ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={[typo.labelLarge, { color: colors.onPrimary, fontWeight: '800' }]}>Lưu ghi nhận</Text>}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: 1 },
  petBanner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  petIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  iconButton: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  card: { borderWidth: 1, padding: 16 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  addButton: { minHeight: 38, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 3 },
  weightSummary: { borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  changePill: { borderRadius: 20, paddingVertical: 6, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 5 },
  emptyChart: { height: 126, marginTop: 12, borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  chartLabels: { flexDirection: 'row', justifyContent: 'space-around' },
  entry: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 13 },
  entryIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  entryTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  weightHistory: { borderTopWidth: 1, paddingTop: 13, marginTop: 8 },
  weightRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.42)' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 12 },
  sheetHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  typeChip: { borderWidth: 1, minHeight: 36, paddingHorizontal: 12, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  saveButton: { minHeight: 50, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
});
