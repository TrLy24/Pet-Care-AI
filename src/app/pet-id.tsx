import qrcode from 'qrcode-generator';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { petIdentityRepository, type PetFoundReport, type PetPublicProfile } from '@/data/repositories/PetIdentityRepository';
import { usePetStore } from '@/presentation/stores/usePetStore';
import { useAppTheme } from '@/presentation/theme';
import { createPetFoundUrl } from '@/utils/petIdentityLink';

type SharedFields = Pick<PetPublicProfile, 'public_name' | 'public_species' | 'public_breed' | 'public_photo_url' | 'public_message'>;

const emptyFields: SharedFields = {
  public_name: null,
  public_species: null,
  public_breed: null,
  public_photo_url: null,
  public_message: null,
};

function QrCode({ value, color, background }: { value: string; color: string; background: string }) {
  const code = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    return qr;
  }, [value]);
  const size = code.getModuleCount();
  const quietZone = 4;
  const gridSize = size + quietZone * 2;
  const cells: ReactNode[] = [];

  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      if (code.isDark(row, column)) {
        cells.push(
          <Rect
            key={`${row}-${column}`}
            x={column + quietZone}
            y={row + quietZone}
            width={1}
            height={1}
            fill={color}
          />,
        );
      }
    }
  }

  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${gridSize} ${gridSize}`}>
      <Rect width={gridSize} height={gridSize} fill={background} />
      {cells}
    </Svg>
  );
}

function CheckOption({
  label,
  description,
  selected,
  disabled,
  onPress,
  colors,
}: {
  label: string;
  description: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  colors: ReturnType<typeof useAppTheme>['colors'];
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.option, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primaryContainer : colors.surface, opacity: disabled ? 0.5 : 1 }]}
    >
      <View style={[styles.checkbox, { backgroundColor: selected ? colors.primary : 'transparent', borderColor: selected ? colors.primary : colors.textTertiary }]}>
        {selected && <MaterialCommunityIcons name="check" size={15} color={colors.onPrimary} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>{label}</Text>
        <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>{description}</Text>
      </View>
    </Pressable>
  );
}

export default function PetIdScreen() {
  const { colors, typography: typo, spacing, radius } = useAppTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ petId?: string }>();
  const { pets, selectedPet } = usePetStore();
  const pet = pets.find((item) => item.id === params.petId) ?? selectedPet ?? pets[0] ?? null;

  const [profile, setProfile] = useState<PetPublicProfile | null>(null);
  const [reports, setReports] = useState<PetFoundReport[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareName, setShareName] = useState(false);
  const [shareSpecies, setShareSpecies] = useState(false);
  const [shareBreed, setShareBreed] = useState(false);
  const [sharePhoto, setSharePhoto] = useState(false);
  const [publicMessage, setPublicMessage] = useState('');

  useEffect(() => {
    let active = true;
    if (!pet) return () => { active = false; };

    const fetchIdentity = async () => {
      try {
        const [savedProfile, foundReports] = await Promise.all([
          petIdentityRepository.getOwnerProfile(pet.id),
          petIdentityRepository.getFoundReports(pet.id),
        ]);
        if (!active) return;
        setProfile(savedProfile);
        setReports(foundReports);
        setShareName(Boolean(savedProfile?.public_name));
        setShareSpecies(Boolean(savedProfile?.public_species));
        setShareBreed(Boolean(savedProfile?.public_breed));
        setSharePhoto(Boolean(savedProfile?.public_photo_url));
        setPublicMessage(savedProfile?.public_message ?? '');
        setError(null);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Không thể tải cài đặt mã định danh.');
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void fetchIdentity();
    return () => { active = false; };
  }, [pet]);

  const shareUrl = profile?.public_token
    ? createPetFoundUrl(profile.public_token, process.env.EXPO_PUBLIC_APP_URL)
    : '';
  const hasPublicAppUrl = Boolean(process.env.EXPO_PUBLIC_APP_URL?.trim());

  const canSharePhoto = Boolean(pet?.photoUrl?.startsWith('https://'));
  const save = async () => {
    if (!pet) return;
    if (![shareName, shareSpecies, shareBreed, sharePhoto, Boolean(publicMessage.trim())].some(Boolean)) {
      Alert.alert('Chưa chọn thông tin', 'Hãy chọn ít nhất một thông tin thú cưng muốn công khai.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const fields: SharedFields = {
        public_name: shareName ? pet.name : null,
        public_species: shareSpecies ? pet.species : null,
        public_breed: shareBreed ? pet.breedName || pet.breed || null : null,
        public_photo_url: sharePhoto && canSharePhoto ? pet.photoUrl! : null,
        public_message: publicMessage.trim() || null,
      };
      const token = await petIdentityRepository.saveOwnerProfile(pet.id, fields);
      setProfile({ public_token: token, is_enabled: true, ...fields });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Không thể tạo mã QR do có lỗi không xác định.');
    } finally {
      setIsSaving(false);
    }
  };

  const disable = () => {
    if (!pet) return;
    Alert.alert('Tắt mã định danh?', 'Mã QR hiện tại sẽ ngừng hoạt động. Bạn có thể tạo lại khi cần.', [
      { text: 'Giữ mã QR', style: 'cancel' },
      {
        text: 'Tắt mã',
        style: 'destructive',
        onPress: async () => {
          setIsSaving(true);
          try {
            await petIdentityRepository.disableOwnerProfile(pet.id);
            setProfile(null);
            setReports([]);
          } catch (disableError) {
            setError(disableError instanceof Error ? disableError.message : 'Không thể tắt mã QR.');
          } finally {
            setIsSaving(false);
          }
        },
      },
    ]);
  };

  const card = { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.xl };
  const button = { backgroundColor: colors.primary, borderRadius: radius.md };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm, backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Quay lại">
          <MaterialCommunityIcons name="arrow-left" size={24} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1, marginLeft: spacing.md }}>
          <Text style={[typo.titleLarge, { color: colors.text, fontWeight: '800' }]}>Pet ID · Mã QR</Text>
          <Text style={[typo.bodySmall, { color: colors.textSecondary }]}>Giúp bé được trở về nhà an toàn</Text>
        </View>
        <MaterialCommunityIcons name="qrcode" size={24} color={colors.primary} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: insets.bottom + spacing.xxl }} showsVerticalScrollIndicator={false}>
        {!pet ? (
          <View style={[styles.card, card, { padding: spacing.lg }]}>
            <Text style={[typo.bodyMedium, { color: colors.textSecondary }]}>Thêm thú cưng để tạo mã định danh.</Text>
          </View>
        ) : (
          <>
            <View style={[styles.petCard, card, { padding: spacing.md }]}>
              {pet.photoUrl ? (
                <Image source={{ uri: pet.photoUrl }} style={styles.petPhoto} />
              ) : (
                <View style={[styles.petPhoto, { backgroundColor: colors.primaryContainer, alignItems: 'center', justifyContent: 'center' }]}>
                  <MaterialCommunityIcons name={pet.species === 'dog' ? 'dog' : 'cat'} size={32} color={colors.primary} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '800' }]}>{pet.name}</Text>
                <Text style={[typo.bodySmall, { color: colors.textSecondary }]}>{pet.breedName || pet.breed || (pet.species === 'dog' ? 'Chó cưng' : 'Mèo cưng')}</Text>
              </View>
              <View style={[styles.privateBadge, { backgroundColor: colors.primaryContainer }]}>
                <MaterialCommunityIcons name="shield-lock-outline" size={15} color={colors.primary} />
                <Text style={[typo.caption, { color: colors.primary, fontWeight: '700' }]}>Riêng tư</Text>
              </View>
            </View>

            <View style={[styles.privacyNote, { backgroundColor: colors.primaryContainer, borderRadius: radius.lg }]}>
              <MaterialCommunityIcons name="shield-check" size={21} color={colors.primary} />
              <Text style={[typo.bodySmall, { color: colors.text, flex: 1, marginLeft: 9, lineHeight: 19 }]}>
                Chỉ những mục được bật mới hiển thị công khai. Địa chỉ nhà, số điện thoại và ghi chú sức khỏe không được đưa vào mã QR.
              </Text>
            </View>

            <View style={[styles.card, card, { padding: spacing.md, marginTop: spacing.md }]}>
              <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '800', marginBottom: 5 }]}>Chọn thông tin hiển thị</Text>
              <Text style={[typo.bodySmall, { color: colors.textSecondary, marginBottom: 12 }]}>Bạn có thể thay đổi lựa chọn bất kỳ lúc nào.</Text>
              <View style={{ gap: 8 }}>
                <CheckOption label="Tên thú cưng" description={pet.name} selected={shareName} disabled={isLoading} onPress={() => setShareName(!shareName)} colors={colors} />
                <CheckOption label="Loài" description={pet.species === 'dog' ? 'Chó' : 'Mèo'} selected={shareSpecies} disabled={isLoading} onPress={() => setShareSpecies(!shareSpecies)} colors={colors} />
                <CheckOption label="Giống" description={pet.breedName || pet.breed || 'Chưa cập nhật'} selected={shareBreed} disabled={isLoading || !(pet.breedName || pet.breed)} onPress={() => setShareBreed(!shareBreed)} colors={colors} />
                <CheckOption label="Ảnh đại diện" description={canSharePhoto ? 'Chỉ ảnh có liên kết HTTPS' : 'Ảnh này chưa có liên kết công khai an toàn'} selected={sharePhoto} disabled={isLoading || !canSharePhoto} onPress={() => setSharePhoto(!sharePhoto)} colors={colors} />
              </View>
              <TextInput
                accessibilityLabel="Lời nhắn công khai"
                placeholder="Lời nhắn khi tìm thấy bé (không bắt buộc)"
                placeholderTextColor={colors.textTertiary}
                value={publicMessage}
                onChangeText={setPublicMessage}
                editable={!isLoading}
                maxLength={240}
                multiline
                style={[styles.input, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]}
              />
              <Text style={[typo.caption, { color: colors.textTertiary, marginTop: 6 }]}>
                Lời nhắn này công khai. Không nhập địa chỉ nhà, số điện thoại hoặc thông tin riêng tư.
              </Text>
              <Pressable onPress={() => void save()} disabled={isSaving || isLoading} style={[styles.primaryButton, button, { opacity: isSaving || isLoading ? 0.65 : 1 }]}>
                {isSaving ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={[typo.labelLarge, { color: colors.onPrimary, fontWeight: '800' }]}>{profile ? 'Cập nhật mã QR' : 'Tạo mã QR'}</Text>}
              </Pressable>
              {!!error && <Text accessibilityRole="alert" style={[typo.bodySmall, { color: colors.error, marginTop: 10 }]}>{error}</Text>}
            </View>

            {isLoading ? (
              <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.lg }} />
            ) : profile && shareUrl ? (
              <View style={[styles.card, card, { padding: spacing.md, marginTop: spacing.md, alignItems: 'center' }]}>
                <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '800' }]}>Mã định danh của {pet.name}</Text>
                <Text style={[typo.bodySmall, { color: colors.textSecondary, marginTop: 4, textAlign: 'center' }]}>In mã này và gắn lên vòng cổ để người tìm thấy có thể báo tin.</Text>
                {!hasPublicAppUrl && (
                  <Text style={[typo.caption, { color: colors.textTertiary, marginTop: 8, textAlign: 'center' }]}>
                    Để người khác quét bằng camera mà không cần cài ứng dụng, hãy cấu hình EXPO_PUBLIC_APP_URL bằng địa chỉ HTTPS của web đã triển khai.
                  </Text>
                )}
                <View style={[styles.qrContainer, { backgroundColor: '#FFFFFF' }]}>
                  <QrCode value={shareUrl} color="#172B28" background="#FFFFFF" />
                </View>
                <View style={[styles.activeStatus, { backgroundColor: colors.primaryContainer }]}>
                  <MaterialCommunityIcons name="check-circle" size={17} color={colors.primary} />
                  <Text style={[typo.labelSmall, { color: colors.primary, fontWeight: '700' }]}>Mã QR đang hoạt động</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void Share.share({ message: `Mã định danh thú cưng ${pet.name}: ${shareUrl}` })}
                  style={[styles.secondaryButton, { borderColor: colors.primary }]}
                >
                  <MaterialCommunityIcons name="share-variant-outline" size={18} color={colors.primary} />
                  <Text style={[typo.labelMedium, { color: colors.primary, fontWeight: '700' }]}>Chia sẻ liên kết</Text>
                </Pressable>
                <Pressable onPress={disable} style={{ padding: 12, marginTop: 4 }}>
                  <Text style={[typo.labelSmall, { color: colors.error, fontWeight: '700' }]}>Tắt mã và ngừng chia sẻ</Text>
                </Pressable>
              </View>
            ) : null}

            {!!reports.length && (
              <View style={[styles.card, card, { padding: spacing.md, marginTop: spacing.md }]}>
                <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '800' }]}>Tin báo tìm thấy ({reports.length})</Text>
                <Text style={[typo.bodySmall, { color: colors.textSecondary, marginTop: 3 }]}>Thông tin này chỉ chủ nuôi nhìn thấy.</Text>
                {reports.map((report) => (
                  <View key={report.id} style={[styles.report, { borderTopColor: colors.border }]}>
                    <Text style={[typo.labelMedium, { color: colors.primary, fontWeight: '700' }]}>{report.found_location}</Text>
                    <Text style={[typo.bodySmall, { color: colors.text, marginTop: 4 }]}>{report.message}</Text>
                    {!!report.contact_info && <Text style={[typo.bodySmall, { color: colors.textSecondary, marginTop: 4 }]}>Liên hệ người báo: {report.contact_info}</Text>}
                    <Text style={[typo.caption, { color: colors.textTertiary, marginTop: 5 }]}>{new Date(report.created_at).toLocaleString('vi-VN')}</Text>
                  </View>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: 1 },
  card: { borderWidth: 1 },
  petCard: { borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  petPhoto: { width: 54, height: 54, borderRadius: 18 },
  privateBadge: { borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 6 },
  privacyNote: { flexDirection: 'row', alignItems: 'flex-start', padding: 13, marginTop: 12 },
  option: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  checkbox: { width: 22, height: 22, borderWidth: 1.5, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 54, borderWidth: 1, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 12, marginTop: 12, textAlignVertical: 'top' },
  primaryButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  qrContainer: { width: 236, height: 236, padding: 9, borderRadius: 16, marginTop: 18 },
  activeStatus: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 7, marginTop: 14 },
  secondaryButton: { minHeight: 46, paddingHorizontal: 18, borderWidth: 1, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  report: { borderTopWidth: 1, marginTop: 10, paddingTop: 11 },
});
