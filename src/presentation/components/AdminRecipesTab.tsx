/**
 * PawCare AI — Admin Recipes Management Tab
 *
 * Separated from admin.tsx to keep Admin Portal modular:
 * - Search & status filter chips ('all', 'published', 'draft', 'hidden')
 * - Create / Edit Recipe Modal with dynamic ingredients & steps lists
 * - Quick status toggle (published <-> hidden) and soft delete
 */
import React, { useEffect, useState } from 'react';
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
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { useAppTheme } from '@/presentation/theme';
import { useRecipeStore } from '@/presentation/stores/useRecipeStore';
import type {
  Recipe,
  RecipeIngredient,
  RecipeLifeStage,
  RecipeSpecies,
  RecipeStatus,
  RecipeStep,
} from '@/domain/entities/Recipe';

const STATUS_FILTERS: { id: RecipeStatus | 'all'; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'published', label: 'Đã xuất bản' },
  { id: 'draft', label: 'Bản nháp' },
  { id: 'hidden', label: 'Đã ẩn' },
];

const SPECIES_OPTIONS: { id: RecipeSpecies; label: string }[] = [
  { id: 'all', label: 'Chó & Mèo' },
  { id: 'dog', label: 'Chó' },
  { id: 'cat', label: 'Mèo' },
];

const LIFE_STAGE_OPTIONS: { id: RecipeLifeStage; label: string }[] = [
  { id: 'all', label: 'Mọi lứa tuổi' },
  { id: 'puppy_kitten', label: 'Chó/Mèo con' },
  { id: 'adult', label: 'Trưởng thành' },
  { id: 'senior', label: 'Cao tuổi' },
];

const STATUS_OPTIONS: { id: RecipeStatus; label: string }[] = [
  { id: 'published', label: 'Xuất bản' },
  { id: 'draft', label: 'Bản nháp' },
  { id: 'hidden', label: 'Tạm ẩn' },
];

function getStatusBadge(status: RecipeStatus): { label: string; bg: string; text: string } {
  if (status === 'published') return { label: 'Đã xuất bản', bg: '#DCFCE7', text: '#15803D' };
  if (status === 'hidden') return { label: 'Đã ẩn', bg: '#F3F4F6', text: '#4B5563' };
  return { label: 'Bản nháp', bg: '#FEF3C7', text: '#B45309' };
}

export function AdminRecipesTab() {
  const { colors, typography: typo, radius } = useAppTheme();
  const {
    adminRecipes,
    adminStatusFilter,
    adminSearch,
    isAdminLoading,
    fetchAdminRecipes,
    setAdminStatusFilter,
    setAdminSearch,
    createRecipe,
    updateRecipe,
    deleteRecipe,
    toggleRecipeStatus,
  } = useRecipeStore();

  const [isModalVisible, setIsModalVisible] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Form states
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [species, setSpecies] = useState<RecipeSpecies>('all');
  const [lifeStage, setLifeStage] = useState<RecipeLifeStage>('all');
  const [status, setStatus] = useState<RecipeStatus>('published');
  const [prepTime, setPrepTime] = useState('20');
  const [baseWeight, setBaseWeight] = useState('5');
  const [calories, setCalories] = useState('200');
  const [nutritionNotes, setNutritionNotes] = useState('');
  const [toxicWarnings, setToxicWarnings] = useState('');
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([
    { name: '', amount: 100, unit: 'g', isOptional: false },
  ]);
  const [steps, setSteps] = useState<RecipeStep[]>([
    { order: 1, instruction: '' },
  ]);

  useEffect(() => {
    void fetchAdminRecipes();
  }, [fetchAdminRecipes]);

  const openCreateModal = () => {
    setEditingRecipe(null);
    setTitle('');
    setSlug('');
    setDescription('');
    setCoverImageUrl('');
    setSpecies('all');
    setLifeStage('all');
    setStatus('published');
    setPrepTime('20');
    setBaseWeight('5');
    setCalories('200');
    setNutritionNotes('');
    setToxicWarnings('');
    setIngredients([{ name: '', amount: 100, unit: 'g', isOptional: false }]);
    setSteps([{ order: 1, instruction: '' }]);
    setIsModalVisible(true);
  };

  const openEditModal = (recipe: Recipe) => {
    setEditingRecipe(recipe);
    setTitle(recipe.title);
    setSlug(recipe.slug);
    setDescription(recipe.description || '');
    setCoverImageUrl(recipe.coverImageUrl || '');
    setSpecies(recipe.species);
    setLifeStage(recipe.lifeStage);
    setStatus(recipe.status);
    setPrepTime(String(recipe.prepTimeMinutes));
    setBaseWeight(String(recipe.servingsBaseWeightKg));
    setCalories(String(recipe.caloriesPerServing));
    setNutritionNotes(recipe.nutritionNotes || '');
    setToxicWarnings(recipe.toxicWarnings || '');
    setIngredients(
      recipe.ingredients.length > 0
        ? recipe.ingredients.map((i) => ({ ...i }))
        : [{ name: '', amount: 100, unit: 'g', isOptional: false }],
    );
    setSteps(
      recipe.steps.length > 0
        ? recipe.steps.map((s) => ({ ...s }))
        : [{ order: 1, instruction: '' }],
    );
    setIsModalVisible(true);
  };

  const handleSave = async () => {
    if (!title.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tên công thức.');
      return;
    }

    const validIngredients = ingredients
      .filter((i) => i.name.trim())
      .map((i) => ({
        name: i.name.trim(),
        amount: Number(i.amount) || 0,
        unit: i.unit.trim() || 'g',
        isOptional: Boolean(i.isOptional),
      }));

    const validSteps = steps
      .filter((s) => s.instruction.trim())
      .map((s, idx) => ({
        order: idx + 1,
        instruction: s.instruction.trim(),
      }));

    if (validIngredients.length === 0 || validSteps.length === 0) {
      Alert.alert('Thiếu dữ liệu', 'Cần ít nhất 1 nguyên liệu và 1 bước chế biến.');
      return;
    }

    try {
      setIsSaving(true);
      const payload = {
        title: title.trim(),
        slug: slug.trim() || undefined,
        description: description.trim() || null,
        coverImageUrl: coverImageUrl.trim() || null,
        species,
        lifeStage,
        status,
        prepTimeMinutes: Math.max(1, Number(prepTime) || 15),
        servingsBaseWeightKg: Math.max(0.5, Number(baseWeight) || 5),
        caloriesPerServing: Math.max(10, Number(calories) || 200),
        ingredients: validIngredients,
        steps: validSteps,
        nutritionNotes: nutritionNotes.trim() || null,
        toxicWarnings: toxicWarnings.trim() || null,
      };

      if (editingRecipe) {
        await updateRecipe(editingRecipe.id, payload);
      } else {
        await createRecipe(payload);
      }

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setIsModalVisible(false);
    } catch (e: any) {
      Alert.alert('Lỗi lưu công thức', e?.message || 'Vui lòng thử lại.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = (recipe: Recipe) => {
    Alert.alert(
      'Xóa công thức',
      `Bạn có chắc muốn xóa mềm "${recipe.title}"?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: () => {
            void deleteRecipe(recipe.id);
          },
        },
      ],
    );
  };

  return (
    <View style={{ gap: 12 }}>
      {/* Header + Add Button */}
      <View style={styles.topRow}>
        <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '700' }]}>
          Quản lý Công thức ({adminRecipes.length})
        </Text>
        <Pressable
          onPress={openCreateModal}
          style={[styles.addBtn, { backgroundColor: colors.primary }]}
        >
          <MaterialCommunityIcons name="plus" size={18} color="#FFFFFF" />
          <Text style={[typo.labelMedium, { color: '#FFFFFF', fontWeight: '700', marginLeft: 4 }]}>
            Thêm công thức mới
          </Text>
        </Pressable>
      </View>

      {/* Search Box */}
      <View
        style={[
          styles.searchBox,
          { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg },
        ]}
      >
        <MaterialCommunityIcons name="magnify" size={18} color={colors.textSecondary} />
        <TextInput
          placeholder="Tìm theo tên công thức..."
          placeholderTextColor={colors.textTertiary}
          value={adminSearch}
          onChangeText={setAdminSearch}
          style={[styles.searchInput, { color: colors.text }]}
        />
      </View>

      {/* Status Filter Chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {STATUS_FILTERS.map((f) => {
          const active = adminStatusFilter === f.id;
          return (
            <Pressable
              key={f.id}
              onPress={() => setAdminStatusFilter(f.id)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.primary : colors.surface,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  typo.labelSmall,
                  { color: active ? '#FFFFFF' : colors.textSecondary, fontWeight: '700' },
                ]}
              >
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Recipe List */}
      {isAdminLoading && adminRecipes.length === 0 ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginVertical: 24 }} />
      ) : adminRecipes.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <MaterialCommunityIcons name="pot-steam-outline" size={40} color={colors.textTertiary} />
          <Text style={[typo.bodyMedium, { color: colors.textSecondary, marginTop: 8 }]}>
            Chưa có công thức nào khớp bộ lọc.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {adminRecipes.map((item) => {
            const st = getStatusBadge(item.status);
            const nextStatus: RecipeStatus =
              item.status === 'published' ? 'hidden' : 'published';

            return (
              <View
                key={item.id}
                style={[
                  styles.recipeCard,
                  { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg },
                ]}
              >
                <View style={styles.cardHeader}>
                  <Text
                    style={[typo.titleSmall, { color: colors.text, fontWeight: '700', flex: 1 }]}
                    numberOfLines={2}
                  >
                    {item.title}
                  </Text>
                  <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                    <Text style={[typo.labelSmall, { color: st.text, fontWeight: '700' }]}>
                      {st.label}
                    </Text>
                  </View>
                </View>

                <Text style={[typo.bodySmall, { color: colors.textSecondary, marginTop: 4 }]}>
                  Loài: {item.species.toUpperCase()} • {item.prepTimeMinutes} phút •{' '}
                  {item.caloriesPerServing} kcal • {item.ingredients.length} nguyên liệu
                </Text>

                <View style={styles.actionsRow}>
                  <Pressable
                    onPress={() => openEditModal(item)}
                    style={[styles.actionBtn, { backgroundColor: colors.primaryContainer }]}
                  >
                    <MaterialCommunityIcons name="pencil-outline" size={15} color={colors.primary} />
                    <Text style={[typo.labelSmall, { color: colors.primary, fontWeight: '700', marginLeft: 4 }]}>
                      Sửa
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => void toggleRecipeStatus(item.id, nextStatus)}
                    style={[styles.actionBtn, { backgroundColor: colors.inputBackground }]}
                  >
                    <MaterialCommunityIcons
                      name={item.status === 'published' ? 'eye-off-outline' : 'eye-outline'}
                      size={15}
                      color={colors.text}
                    />
                    <Text style={[typo.labelSmall, { color: colors.text, fontWeight: '700', marginLeft: 4 }]}>
                      {item.status === 'published' ? 'Tạm ẩn' : 'Xuất bản'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => handleDelete(item)}
                    style={[styles.actionBtn, { backgroundColor: colors.errorContainer }]}
                  >
                    <MaterialCommunityIcons name="trash-can-outline" size={15} color={colors.error} />
                    <Text style={[typo.labelSmall, { color: colors.error, fontWeight: '700', marginLeft: 4 }]}>
                      Xóa
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* Create / Edit Modal */}
      <Modal visible={isModalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={[styles.modalSheet, { backgroundColor: colors.surface }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '700' }]}>
                {editingRecipe ? 'Chỉnh sửa công thức' : 'Thêm công thức mới'}
              </Text>
              <Pressable onPress={() => setIsModalVisible(false)} hitSlop={8}>
                <MaterialCommunityIcons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
              <Text style={[typo.labelMedium, { color: colors.text }]}>Tên món *</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Vd: Pate Ức Gà Bí Đỏ"
                placeholderTextColor={colors.textTertiary}
                style={[styles.input, { borderColor: colors.border, color: colors.text }]}
              />

              <Text style={[typo.labelMedium, { color: colors.text }]}>Slug (tùy chọn)</Text>
              <TextInput
                value={slug}
                onChangeText={setSlug}
                placeholder="tu-dong-tao-neu-de-trong"
                placeholderTextColor={colors.textTertiary}
                style={[styles.input, { borderColor: colors.border, color: colors.text }]}
              />

              <Text style={[typo.labelMedium, { color: colors.text }]}>Mô tả ngắn</Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                multiline
                placeholder="Lợi ích dinh dưỡng của món ăn..."
                placeholderTextColor={colors.textTertiary}
                style={[styles.textArea, { borderColor: colors.border, color: colors.text }]}
              />

              <Text style={[typo.labelMedium, { color: colors.text }]}>Link ảnh bìa (URL)</Text>
              <TextInput
                value={coverImageUrl}
                onChangeText={setCoverImageUrl}
                placeholder="https://..."
                placeholderTextColor={colors.textTertiary}
                style={[styles.input, { borderColor: colors.border, color: colors.text }]}
              />

              {/* Species Selector */}
              <Text style={[typo.labelMedium, { color: colors.text }]}>Loài áp dụng</Text>
              <View style={styles.optionRow}>
                {SPECIES_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.id}
                    onPress={() => setSpecies(opt.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: species === opt.id ? colors.primary : colors.inputBackground,
                        borderColor: species === opt.id ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: species === opt.id ? '#FFF' : colors.text, fontSize: 12, fontWeight: '600' }}>
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Life Stage Selector */}
              <Text style={[typo.labelMedium, { color: colors.text }]}>Giai đoạn tuổi</Text>
              <View style={[styles.optionRow, { flexWrap: 'wrap' }]}>
                {LIFE_STAGE_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.id}
                    onPress={() => setLifeStage(opt.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: lifeStage === opt.id ? colors.accent : colors.inputBackground,
                        borderColor: lifeStage === opt.id ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: lifeStage === opt.id ? '#FFF' : colors.text, fontSize: 12, fontWeight: '600' }}>
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Numeric Row */}
              <View style={styles.numGrid}>
                <View style={{ flex: 1 }}>
                  <Text style={[typo.labelSmall, { color: colors.textSecondary }]}>Phút nấu</Text>
                  <TextInput
                    value={prepTime}
                    onChangeText={setPrepTime}
                    keyboardType="number-pad"
                    style={[styles.input, { borderColor: colors.border, color: colors.text, marginTop: 4 }]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[typo.labelSmall, { color: colors.textSecondary }]}>Chuẩn (kg)</Text>
                  <TextInput
                    value={baseWeight}
                    onChangeText={setBaseWeight}
                    keyboardType="decimal-pad"
                    style={[styles.input, { borderColor: colors.border, color: colors.text, marginTop: 4 }]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[typo.labelSmall, { color: colors.textSecondary }]}>Calo/phần</Text>
                  <TextInput
                    value={calories}
                    onChangeText={setCalories}
                    keyboardType="number-pad"
                    style={[styles.input, { borderColor: colors.border, color: colors.text, marginTop: 4 }]}
                  />
                </View>
              </View>

              {/* Dynamic Ingredients */}
              <View style={styles.sectionTop}>
                <Text style={[typo.labelMedium, { color: colors.text, fontWeight: '700' }]}>
                  Nguyên liệu *
                </Text>
                <Pressable
                  onPress={() =>
                    setIngredients((prev) => [
                      ...prev,
                      { name: '', amount: 50, unit: 'g', isOptional: false },
                    ])
                  }
                >
                  <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
                    + Thêm hàng
                  </Text>
                </Pressable>
              </View>
              {ingredients.map((ing, idx) => (
                <View key={`ing-edit-${idx}`} style={styles.dynamicRow}>
                  <TextInput
                    value={ing.name}
                    onChangeText={(val) =>
                      setIngredients((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, name: val } : item)),
                      )
                    }
                    placeholder="Tên nguyên liệu"
                    placeholderTextColor={colors.textTertiary}
                    style={[styles.input, { flex: 2, borderColor: colors.border, color: colors.text }]}
                  />
                  <TextInput
                    value={String(ing.amount)}
                    onChangeText={(val) =>
                      setIngredients((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, amount: Number(val) || 0 } : item,
                        ),
                      )
                    }
                    keyboardType="decimal-pad"
                    placeholder="SL"
                    style={[styles.input, { width: 58, borderColor: colors.border, color: colors.text }]}
                  />
                  <TextInput
                    value={ing.unit}
                    onChangeText={(val) =>
                      setIngredients((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, unit: val } : item)),
                      )
                    }
                    placeholder="Đơn vị"
                    style={[styles.input, { width: 54, borderColor: colors.border, color: colors.text }]}
                  />
                  {ingredients.length > 1 && (
                    <Pressable
                      onPress={() =>
                        setIngredients((prev) => prev.filter((_, i) => i !== idx))
                      }
                      hitSlop={6}
                    >
                      <MaterialCommunityIcons name="close-circle" size={20} color={colors.error} />
                    </Pressable>
                  )}
                </View>
              ))}

              {/* Dynamic Steps */}
              <View style={styles.sectionTop}>
                <Text style={[typo.labelMedium, { color: colors.text, fontWeight: '700' }]}>
                  Các bước chế biến *
                </Text>
                <Pressable
                  onPress={() =>
                    setSteps((prev) => [
                      ...prev,
                      { order: prev.length + 1, instruction: '' },
                    ])
                  }
                >
                  <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
                    + Thêm bước
                  </Text>
                </Pressable>
              </View>
              {steps.map((st, idx) => (
                <View key={`step-edit-${idx}`} style={styles.dynamicRow}>
                  <Text style={{ color: colors.primary, fontWeight: '700', width: 22 }}>
                    {idx + 1}.
                  </Text>
                  <TextInput
                    value={st.instruction}
                    onChangeText={(val) =>
                      setSteps((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, instruction: val } : item,
                        ),
                      )
                    }
                    placeholder={`Hướng dẫn bước ${idx + 1}...`}
                    placeholderTextColor={colors.textTertiary}
                    style={[styles.input, { flex: 1, borderColor: colors.border, color: colors.text }]}
                  />
                  {steps.length > 1 && (
                    <Pressable
                      onPress={() => setSteps((prev) => prev.filter((_, i) => i !== idx))}
                      hitSlop={6}
                    >
                      <MaterialCommunityIcons name="close-circle" size={20} color={colors.error} />
                    </Pressable>
                  )}
                </View>
              ))}

              <Text style={[typo.labelMedium, { color: colors.text }]}>Lưu ý dinh dưỡng</Text>
              <TextInput
                value={nutritionNotes}
                onChangeText={setNutritionNotes}
                multiline
                placeholder="Ghi chú hàm lượng đạm, chất xơ..."
                placeholderTextColor={colors.textTertiary}
                style={[styles.textArea, { borderColor: colors.border, color: colors.text }]}
              />

              <Text style={[typo.labelMedium, { color: colors.error }]}>Cảnh báo y khoa (độc hại)</Text>
              <TextInput
                value={toxicWarnings}
                onChangeText={setToxicWarnings}
                multiline
                placeholder="Không dùng hành, tỏi, muối, gia vị..."
                placeholderTextColor={colors.textTertiary}
                style={[styles.textArea, { borderColor: colors.error, color: colors.text }]}
              />

              {/* Status Selector */}
              <Text style={[typo.labelMedium, { color: colors.text }]}>Trạng thái</Text>
              <View style={styles.optionRow}>
                {STATUS_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.id}
                    onPress={() => setStatus(opt.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: status === opt.id ? colors.primary : colors.inputBackground,
                        borderColor: status === opt.id ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: status === opt.id ? '#FFF' : colors.text, fontSize: 12, fontWeight: '600' }}>
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Pressable
                onPress={handleSave}
                disabled={isSaving}
                style={[styles.saveBtn, { backgroundColor: colors.primary, opacity: isSaving ? 0.7 : 1 }]}
              >
                <Text style={[typo.labelLarge, { color: '#FFFFFF', fontWeight: '700' }]}>
                  {isSaving ? 'Đang lưu...' : editingRecipe ? 'Cập nhật công thức' : 'Tạo công thức'}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  searchBox: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, paddingHorizontal: 10, height: 40 },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 14 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1 },
  emptyCard: { padding: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center' },
  recipeCard: { padding: 14, borderWidth: 1 },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalSheet: { maxHeight: '90%', borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, height: 40, fontSize: 14 },
  textArea: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, minHeight: 68, fontSize: 14, textAlignVertical: 'top' },
  optionRow: { flexDirection: 'row', gap: 8 },
  numGrid: { flexDirection: 'row', gap: 8 },
  sectionTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  dynamicRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  saveBtn: { height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 8, marginBottom: 20 },
});
