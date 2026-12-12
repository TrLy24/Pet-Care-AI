/**
 * PawCare AI — Pet Cooking Recipe Detail Screen (Chi tiết công thức nấu ăn)
 *
 * Features:
 * - Hero cover image, kcal & estimated macro profile
 * - Pet selector or manual weight input integrated with NutritionCalculator + RecipePortionScaler
 * - Dynamic scaled ingredient quantities based on pet MER
 * - Ordered preparation steps & red medical toxic warnings box
 * - "Đưa vào Lịch chăm sóc" action creating a feeding reminder in useCareScheduleStore
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { useAppTheme } from '@/presentation/theme';
import { useRecipeStore } from '@/presentation/stores/useRecipeStore';
import { usePetStore } from '@/presentation/stores/usePetStore';
import { useCareScheduleStore } from '@/presentation/stores/useCareScheduleStore';
import {
  calculateNutrition,
  type PetLifeStage,
} from '@/domain/services/NutritionCalculator';
import {
  calculatePortionMultiplier,
  scaleRecipeIngredients,
} from '@/domain/services/RecipePortionScaler';
import type { RecipeLifeStage, RecipeSpecies } from '@/domain/entities/Recipe';

function mapRecipeLifeStageToNutrition(stage: RecipeLifeStage): PetLifeStage {
  if (stage === 'puppy_kitten') return 'puppy_kitten_older';
  if (stage === 'senior') return 'senior';
  return 'adult';
}

function getSpeciesLabel(species: RecipeSpecies): string {
  if (species === 'dog') return 'Dành cho Chó';
  if (species === 'cat') return 'Dành cho Mèo';
  return 'Chó & Mèo';
}

export default function RecipeDetailScreen() {
  const { colors, typography: typo, spacing, radius } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();

  const { currentRecipe, isLoading, selectRecipeById } = useRecipeStore();
  const { pets, selectedPet } = usePetStore();
  const { addReminder } = useCareScheduleStore();

  const [selectedPetId, setSelectedPetId] = useState<string | null>(
    selectedPet?.id ?? pets[0]?.id ?? null,
  );
  const [manualWeightText, setManualWeightText] = useState('5');
  const [isAddingReminder, setIsAddingReminder] = useState(false);

  useEffect(() => {
    if (id) {
      void selectRecipeById(id);
    }
  }, [id, selectRecipeById]);

  const activePet = useMemo(
    () => pets.find((p) => p.id === selectedPetId) ?? null,
    [pets, selectedPetId],
  );

  // Calculate target MER (kcal) for selected pet or manual weight
  const targetMerKcal = useMemo(() => {
    if (!currentRecipe) return 200;

    const fallbackSpecies: 'dog' | 'cat' =
      currentRecipe.species === 'cat' ? 'cat' : 'dog';

    if (activePet) {
      const sp: 'dog' | 'cat' =
        activePet.species === 'cat' ? 'cat' : 'dog';
      const weight =
        activePet.weightKg > 0
          ? activePet.weightKg
          : currentRecipe.servingsBaseWeightKg || 5;

      return calculateNutrition({
        species: sp,
        weightKg: weight,
        lifeStage: mapRecipeLifeStageToNutrition(currentRecipe.lifeStage),
        isNeutered: Boolean(activePet.isNeutered),
        activityLevel:
          activePet.activityLevel === 'low' ||
          activePet.activityLevel === 'high' ||
          activePet.activityLevel === 'moderate'
            ? activePet.activityLevel
            : 'moderate',
      }).merKcal;
    }

    const parsedWeight = Number(manualWeightText.replace(',', '.'));
    const safeWeight =
      Number.isFinite(parsedWeight) && parsedWeight > 0
        ? parsedWeight
        : currentRecipe.servingsBaseWeightKg || 5;

    return calculateNutrition({
      species: fallbackSpecies,
      weightKg: safeWeight,
      lifeStage: mapRecipeLifeStageToNutrition(currentRecipe.lifeStage),
      isNeutered: true,
      activityLevel: 'moderate',
    }).merKcal;
  }, [activePet, manualWeightText, currentRecipe]);

  const multiplier = useMemo(() => {
    if (!currentRecipe) return 1;
    return calculatePortionMultiplier(
      currentRecipe.caloriesPerServing,
      targetMerKcal,
    );
  }, [currentRecipe, targetMerKcal]);

  const scaledIngredients = useMemo(() => {
    if (!currentRecipe) return [];
    return scaleRecipeIngredients(currentRecipe, targetMerKcal);
  }, [currentRecipe, targetMerKcal]);

  const handleAddToCareSchedule = async () => {
    if (!currentRecipe) return;
    const targetPet = activePet ?? pets[0] ?? null;

    if (!targetPet) {
      Alert.alert(
        'Chưa có thú cưng',
        'Vui lòng thêm hồ sơ thú cưng ở Trang chủ trước khi đưa công thức vào Lịch chăm sóc.',
      );
      return;
    }

    try {
      setIsAddingReminder(true);
      await addReminder({
        petId: targetPet.id,
        title: `Nấu bữa tươi: ${currentRecipe.title} (${Math.round(targetMerKcal)} kcal)`,
        time: '11:30',
        category: 'feeding',
        icon: 'food-drumstick',
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        'Đã thêm vào Lịch chăm sóc',
        `Đã tạo nhắc nhở cho bé ${targetPet.name} vào 11:30 hôm nay.`,
        [
          { text: 'Ở lại trang', style: 'cancel' },
          { text: 'Xem Trang chủ', onPress: () => router.push('/(app)' as any) },
        ],
      );
    } catch {
      Alert.alert('Lỗi', 'Không thể tạo nhắc nhở chăm sóc. Vui lòng thử lại.');
    } finally {
      setIsAddingReminder(false);
    }
  };

  if (isLoading && !currentRecipe) {
    return (
      <SafeAreaView style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  if (!currentRecipe) {
    return (
      <SafeAreaView style={[styles.centered, { backgroundColor: colors.background }]}>
        <MaterialCommunityIcons name="food-off-outline" size={52} color={colors.textTertiary} />
        <Text style={[typo.titleMedium, { color: colors.text, marginTop: 12 }]}>
          Không tìm thấy công thức
        </Text>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backActionBtn, { backgroundColor: colors.primary }]}
        >
          <Text style={[typo.labelLarge, { color: '#FFFFFF', fontWeight: '700' }]}>
            Quay lại
          </Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const macroProfile =
    currentRecipe.species === 'cat'
      ? { protein: '42%', fat: '32%', fiber: '4%' }
      : { protein: '32%', fat: '22%', fiber: '8%' };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}>
        {/* Hero Image */}
        <View style={[styles.heroWrap, { backgroundColor: colors.sage }]}>
          {currentRecipe.coverImageUrl ? (
            <Image source={{ uri: currentRecipe.coverImageUrl }} style={styles.heroImage} />
          ) : (
            <View style={styles.heroPlaceholder}>
              <MaterialCommunityIcons name="pot-steam" size={64} color={colors.primary} />
            </View>
          )}
          <Pressable
            onPress={() => router.back()}
            style={[styles.floatingBackBtn, { top: insets.top + 10 }]}
          >
            <MaterialCommunityIcons name="arrow-left" size={22} color="#1F2937" />
          </Pressable>
        </View>

        <View style={{ padding: spacing.md, gap: spacing.md }}>
          {/* Title & Badges */}
          <View>
            <View style={styles.badgeRow}>
              <View style={[styles.badge, { backgroundColor: colors.primaryContainer }]}>
                <Text style={[typo.labelSmall, { color: colors.primary, fontWeight: '700' }]}>
                  {getSpeciesLabel(currentRecipe.species)}
                </Text>
              </View>
              <View style={[styles.badge, { backgroundColor: '#FFF1EC' }]}>
                <Text style={[typo.labelSmall, { color: colors.accent, fontWeight: '700' }]}>
                  {currentRecipe.prepTimeMinutes} phút chế biến
                </Text>
              </View>
            </View>
            <Text style={[typo.headlineSmall, { color: colors.text, fontWeight: '800', marginTop: 8 }]}>
              {currentRecipe.title}
            </Text>
            {currentRecipe.description ? (
              <Text style={[typo.bodyMedium, { color: colors.textSecondary, marginTop: 6 }]}>
                {currentRecipe.description}
              </Text>
            ) : null}
          </View>

          {/* Nutrition Summary Card */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.xl },
            ]}
          >
            <Text style={[typo.titleSmall, { color: colors.text, fontWeight: '700', marginBottom: 10 }]}>
              Thông số dinh dưỡng ước tính
            </Text>
            <View style={styles.macroGrid}>
              <View style={[styles.macroBox, { backgroundColor: colors.primaryContainer }]}>
                <Text style={[typo.titleMedium, { color: colors.primary, fontWeight: '800' }]}>
                  {currentRecipe.caloriesPerServing}
                </Text>
                <Text style={[typo.labelSmall, { color: colors.primary }]}>kcal / phần</Text>
              </View>
              <View style={[styles.macroBox, { backgroundColor: colors.inputBackground }]}>
                <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '800' }]}>
                  {macroProfile.protein}
                </Text>
                <Text style={[typo.labelSmall, { color: colors.textSecondary }]}>Đạm</Text>
              </View>
              <View style={[styles.macroBox, { backgroundColor: colors.inputBackground }]}>
                <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '800' }]}>
                  {macroProfile.fat}
                </Text>
                <Text style={[typo.labelSmall, { color: colors.textSecondary }]}>Béo</Text>
              </View>
              <View style={[styles.macroBox, { backgroundColor: colors.inputBackground }]}>
                <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '800' }]}>
                  {macroProfile.fiber}
                </Text>
                <Text style={[typo.labelSmall, { color: colors.textSecondary }]}>Chất xơ</Text>
              </View>
            </View>
          </View>

          {/* Portion Scaler Card */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.xl },
            ]}
          >
            <View style={styles.sectionHeader}>
              <MaterialCommunityIcons name="scale-balance" size={20} color={colors.primary} />
              <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '700', marginLeft: 8 }]}>
                Quy đổi định lượng theo thú cưng
              </Text>
            </View>

            {/* Pet Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, marginTop: 10 }}
            >
              {pets.map((p) => {
                const active = selectedPetId === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setSelectedPetId(p.id);
                    }}
                    style={[
                      styles.petChip,
                      {
                        backgroundColor: active ? colors.primary : colors.inputBackground,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        typo.labelMedium,
                        { color: active ? '#FFFFFF' : colors.text, fontWeight: '600' },
                      ]}
                    >
                      {p.name} ({p.weightKg}kg)
                    </Text>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => setSelectedPetId(null)}
                style={[
                  styles.petChip,
                  {
                    backgroundColor: selectedPetId === null ? colors.accent : colors.inputBackground,
                    borderColor: selectedPetId === null ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    typo.labelMedium,
                    { color: selectedPetId === null ? '#FFFFFF' : colors.text, fontWeight: '600' },
                  ]}
                >
                  Nhập cân nặng
                </Text>
              </Pressable>
            </ScrollView>

            {selectedPetId === null && (
              <View style={styles.manualWeightRow}>
                <Text style={[typo.bodySmall, { color: colors.textSecondary }]}>
                  Cân nặng thú cưng (kg):
                </Text>
                <TextInput
                  value={manualWeightText}
                  onChangeText={setManualWeightText}
                  keyboardType="decimal-pad"
                  style={[
                    styles.weightInput,
                    {
                      backgroundColor: colors.inputBackground,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              </View>
            )}

            {/* Target MER Banner */}
            <View style={[styles.merBanner, { backgroundColor: colors.primaryContainer }]}>
              <Text style={[typo.bodySmall, { color: colors.primary, fontWeight: '600' }]}>
                Nhu cầu năng lượng: <Text style={{ fontWeight: '800' }}>{Math.round(targetMerKcal)} kcal/ngày</Text>
              </Text>
              <Text style={[typo.labelMedium, { color: colors.primary, fontWeight: '800' }]}>
                ×{multiplier.toFixed(2)} khẩu phần
              </Text>
            </View>

            {/* Scaled Ingredients Table */}
            <View style={{ marginTop: 12, gap: 8 }}>
              {scaledIngredients.map((ing, idx) => (
                <View
                  key={`scaled-${idx}`}
                  style={[styles.ingRow, { borderBottomColor: colors.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[typo.bodyMedium, { color: colors.text, fontWeight: '600' }]}>
                      {ing.name}
                    </Text>
                    {ing.isOptional && (
                      <Text style={[typo.labelSmall, { color: colors.textTertiary }]}>
                        (Tùy chọn)
                      </Text>
                    )}
                  </View>
                  <Text style={[typo.titleSmall, { color: colors.primary, fontWeight: '800' }]}>
                    {ing.amount} {ing.unit}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* Preparation Steps */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.xl },
            ]}
          >
            <View style={styles.sectionHeader}>
              <MaterialCommunityIcons name="silverware-fork-knife" size={20} color={colors.accent} />
              <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '700', marginLeft: 8 }]}>
                Các bước chế biến
              </Text>
            </View>
            <View style={{ marginTop: 12, gap: 12 }}>
              {currentRecipe.steps.map((step, idx) => (
                <View key={`step-${idx}`} style={styles.stepRow}>
                  <View style={[styles.stepNumber, { backgroundColor: colors.primary }]}>
                    <Text style={[typo.labelMedium, { color: '#FFFFFF', fontWeight: '800' }]}>
                      {step.order || idx + 1}
                    </Text>
                  </View>
                  <Text style={[typo.bodyMedium, { color: colors.text, flex: 1, lineHeight: 21 }]}>
                    {step.instruction}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* Nutrition Notes */}
          {currentRecipe.nutritionNotes ? (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.sage, borderColor: colors.border, borderRadius: radius.xl },
              ]}
            >
              <View style={styles.sectionHeader}>
                <MaterialCommunityIcons name="leaf" size={20} color={colors.primary} />
                <Text style={[typo.titleSmall, { color: colors.primary, fontWeight: '700', marginLeft: 8 }]}>
                  Lưu ý dinh dưỡng thú y
                </Text>
              </View>
              <Text style={[typo.bodySmall, { color: colors.text, marginTop: 6, lineHeight: 20 }]}>
                {currentRecipe.nutritionNotes}
              </Text>
            </View>
          ) : null}

          {/* Toxic Warnings Red Box */}
          {currentRecipe.toxicWarnings ? (
            <View
              style={[
                styles.warningBox,
                {
                  backgroundColor: colors.errorContainer,
                  borderColor: colors.error,
                  borderRadius: radius.xl,
                },
              ]}
            >
              <View style={styles.sectionHeader}>
                <MaterialCommunityIcons name="alert-octagon" size={22} color={colors.error} />
                <Text style={[typo.titleSmall, { color: colors.error, fontWeight: '800', marginLeft: 8 }]}>
                  Cảnh báo an toàn y khoa
                </Text>
              </View>
              <Text style={[typo.bodySmall, { color: '#7F1D1D', marginTop: 6, lineHeight: 20 }]}>
                {currentRecipe.toxicWarnings}
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Bottom Sticky CTA */}
      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            paddingBottom: insets.bottom + 12,
          },
        ]}
      >
        <Pressable
          onPress={handleAddToCareSchedule}
          disabled={isAddingReminder}
          style={({ pressed }) => [
            styles.ctaBtn,
            {
              backgroundColor: colors.primary,
              opacity: pressed || isAddingReminder ? 0.85 : 1,
            },
          ]}
        >
          <MaterialCommunityIcons name="calendar-plus" size={20} color="#FFFFFF" />
          <Text style={[typo.labelLarge, { color: '#FFFFFF', fontWeight: '700', marginLeft: 8 }]}>
            {isAddingReminder ? 'Đang lưu...' : 'Đưa vào Lịch chăm sóc'}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  backActionBtn: { marginTop: 16, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12 },
  heroWrap: { height: 240, width: '100%', position: 'relative' },
  heroImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  heroPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  floatingBackBtn: {
    position: 'absolute',
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeRow: { flexDirection: 'row', gap: 8 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  card: { padding: 16, borderWidth: 1 },
  macroGrid: { flexDirection: 'row', gap: 8 },
  macroBox: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center' },
  petChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
  },
  manualWeightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  weightInput: {
    width: 90,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    textAlign: 'center',
    fontWeight: '700',
  },
  merBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  ingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  stepNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  warningBox: {
    padding: 16,
    borderWidth: 1.5,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  ctaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    borderRadius: 14,
  },
});
