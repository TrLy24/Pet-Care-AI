/**
 * PawCare AI — Pet Cooking Recipes List Screen (Công thức nấu ăn cho thú cưng)
 *
 * Client-facing recipe catalog with:
 * - Search by recipe name or ingredient
 * - Species filter chips (Tất cả, Chó, Mèo) & Life Stage filter chips
 * - Visual recipe cards with cover image, species badge, prep time, difficulty, kcal, and ingredient tags
 * - Pull-to-refresh offline-first synchronization
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { useAppTheme } from '@/presentation/theme';
import { useRecipeStore } from '@/presentation/stores/useRecipeStore';
import type {
  Recipe,
  RecipeLifeStage,
  RecipeSpecies,
} from '@/domain/entities/Recipe';

const SPECIES_FILTERS: { id: RecipeSpecies; label: string; icon: string }[] = [
  { id: 'all', label: 'Tất cả', icon: 'paw' },
  { id: 'dog', label: 'Chó', icon: 'dog' },
  { id: 'cat', label: 'Mèo', icon: 'cat' },
];

const LIFE_STAGE_FILTERS: { id: RecipeLifeStage; label: string }[] = [
  { id: 'all', label: 'Mọi lứa tuổi' },
  { id: 'puppy_kitten', label: 'Chó/Mèo con' },
  { id: 'adult', label: 'Trưởng thành' },
  { id: 'senior', label: 'Cao tuổi' },
];

function getSpeciesMeta(species: RecipeSpecies): { label: string; bg: string; text: string } {
  if (species === 'dog') return { label: 'Chó', bg: '#E0F2FE', text: '#0369A1' };
  if (species === 'cat') return { label: 'Mèo', bg: '#FCE7F3', text: '#BE185D' };
  return { label: 'Chó & Mèo', bg: '#CCFBF1', text: '#0F766E' };
}

function getDifficultyLabel(recipe: Recipe): string {
  if (recipe.prepTimeMinutes <= 20 && recipe.steps.length <= 4) return 'Dễ';
  if (recipe.prepTimeMinutes <= 35) return 'Trung bình';
  return 'Cầu kỳ';
}

export default function RecipesScreen() {
  const { colors, typography: typo, spacing, radius } = useAppTheme();
  const insets = useSafeAreaInsets();
  const {
    recipes,
    selectedSpecies,
    selectedLifeStage,
    searchQuery,
    isLoading,
    fetchPublishedRecipes,
    setSelectedSpecies,
    setSelectedLifeStage,
    setSearchQuery,
  } = useRecipeStore();

  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    void fetchPublishedRecipes();
  }, [fetchPublishedRecipes]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchPublishedRecipes();
    setRefreshing(false);
  }, [fetchPublishedRecipes]);

  const handleSearchChange = (text: string) => {
    setLocalSearch(text);
    setSearchQuery(text);
  };

  // Also match ingredient names on the client for instant UX
  const filteredRecipes = useMemo(() => {
    const term = localSearch.trim().toLowerCase();
    if (!term) return recipes;
    return recipes.filter((r) => {
      const inTitle = r.title.toLowerCase().includes(term);
      const inDesc = (r.description || '').toLowerCase().includes(term);
      const inIngredients = r.ingredients.some((ing) =>
        ing.name.toLowerCase().includes(term),
      );
      return inTitle || inDesc || inIngredients;
    });
  }, [recipes, localSearch]);

  const renderRecipeCard = ({ item }: { item: Recipe }) => {
    const speciesMeta = getSpeciesMeta(item.species);
    const difficulty = getDifficultyLabel(item);
    const topIngredients = item.ingredients.slice(0, 3);
    const extraCount = Math.max(0, item.ingredients.length - 3);

    return (
      <Pressable
        onPress={() => {
          void Haptics.selectionAsync();
          router.push({
            pathname: '/recipe-detail',
            params: { id: item.id },
          });
        }}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radius.xl,
            opacity: pressed ? 0.94 : 1,
          },
        ]}
      >
        {/* Cover Image */}
        <View style={[styles.imageWrap, { backgroundColor: colors.sage }]}>
          {item.coverImageUrl ? (
            <Image source={{ uri: item.coverImageUrl }} style={styles.coverImage} />
          ) : (
            <View style={styles.imagePlaceholder}>
              <MaterialCommunityIcons name="pot-steam-outline" size={44} color={colors.primary} />
            </View>
          )}
          <View style={[styles.speciesBadge, { backgroundColor: speciesMeta.bg }]}>
            <Text style={[typo.labelSmall, { color: speciesMeta.text, fontWeight: '700' }]}>
              {speciesMeta.label}
            </Text>
          </View>
          <View style={[styles.kcalBadge, { backgroundColor: 'rgba(15, 118, 110, 0.92)' }]}>
            <MaterialCommunityIcons name="fire" size={13} color="#FFFFFF" />
            <Text style={[typo.labelSmall, { color: '#FFFFFF', fontWeight: '700', marginLeft: 3 }]}>
              {item.caloriesPerServing} kcal
            </Text>
          </View>
        </View>

        {/* Card Content */}
        <View style={{ padding: spacing.md }}>
          <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '700' }]} numberOfLines={2}>
            {item.title}
          </Text>
          {item.description ? (
            <Text
              style={[typo.bodySmall, { color: colors.textSecondary, marginTop: 4 }]}
              numberOfLines={2}
            >
              {item.description}
            </Text>
          ) : null}

          {/* Meta Row */}
          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <MaterialCommunityIcons name="clock-outline" size={15} color={colors.primary} />
              <Text style={[typo.bodySmall, { color: colors.textSecondary, marginLeft: 4 }]}>
                {item.prepTimeMinutes} phút
              </Text>
            </View>
            <View style={styles.metaItem}>
              <MaterialCommunityIcons name="chef-hat" size={15} color={colors.accent} />
              <Text style={[typo.bodySmall, { color: colors.textSecondary, marginLeft: 4 }]}>
                {difficulty}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <MaterialCommunityIcons name="scale-bathroom" size={15} color={colors.primary} />
              <Text style={[typo.bodySmall, { color: colors.textSecondary, marginLeft: 4 }]}>
                Chuẩn {item.servingsBaseWeightKg} kg
              </Text>
            </View>
          </View>

          {/* Ingredient Tags */}
          {topIngredients.length > 0 && (
            <View style={styles.tagsWrap}>
              {topIngredients.map((ing, idx) => (
                <View
                  key={`${item.id}-ing-${idx}`}
                  style={[styles.ingTag, { backgroundColor: colors.primaryContainer }]}
                >
                  <Text style={[typo.labelSmall, { color: colors.primary, fontWeight: '600' }]}>
                    {ing.name}
                  </Text>
                </View>
              ))}
              {extraCount > 0 && (
                <View style={[styles.ingTag, { backgroundColor: colors.inputBackground }]}>
                  <Text style={[typo.labelSmall, { color: colors.textSecondary, fontWeight: '600' }]}>
                    +{extraCount}
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={8}
          style={[styles.backBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <MaterialCommunityIcons name="arrow-left" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={[typo.titleLarge, { color: colors.text, fontWeight: '700' }]}>
            Công thức nấu ăn
          </Text>
          <Text style={[typo.bodySmall, { color: colors.textSecondary }]}>
            Bếp tươi chuẩn thú y, quy đổi theo cân nặng bé
          </Text>
        </View>
      </View>

      {/* Search & Filters */}
      <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.sm }}>
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radius.lg,
            },
          ]}
        >
          <MaterialCommunityIcons name="magnify" size={20} color={colors.textSecondary} />
          <TextInput
            placeholder="Tìm món ăn hoặc nguyên liệu (gà, cá hồi, bí đỏ...)"
            placeholderTextColor={colors.textTertiary}
            value={localSearch}
            onChangeText={handleSearchChange}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {localSearch.length > 0 && (
            <Pressable onPress={() => handleSearchChange('')} hitSlop={8}>
              <MaterialCommunityIcons name="close-circle" size={18} color={colors.textSecondary} />
            </Pressable>
          )}
        </View>

        {/* Species Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {SPECIES_FILTERS.map((sp) => {
            const active = selectedSpecies === sp.id;
            return (
              <Pressable
                key={sp.id}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setSelectedSpecies(sp.id);
                }}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name={sp.icon as any}
                  size={15}
                  color={active ? '#FFFFFF' : colors.textSecondary}
                  style={{ marginRight: 5 }}
                />
                <Text
                  style={[
                    typo.labelMedium,
                    { color: active ? '#FFFFFF' : colors.text, fontWeight: '600' },
                  ]}
                >
                  {sp.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Life Stage Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.chipsRow, { paddingBottom: spacing.xs }]}
        >
          {LIFE_STAGE_FILTERS.map((st) => {
            const active = selectedLifeStage === st.id;
            return (
              <Pressable
                key={st.id}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setSelectedLifeStage(st.id);
                }}
                style={[
                  styles.stageChip,
                  {
                    backgroundColor: active ? colors.accent : colors.surface,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    typo.labelSmall,
                    { color: active ? '#FFFFFF' : colors.textSecondary, fontWeight: '600' },
                  ]}
                >
                  {st.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Recipe List */}
      {isLoading && recipes.length === 0 ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[typo.bodyMedium, { color: colors.textSecondary, marginTop: 10 }]}>
            Đang tải công thức nấu ăn...
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredRecipes}
          keyExtractor={(item) => item.id}
          renderItem={renderRecipeCard}
          contentContainerStyle={{
            padding: spacing.md,
            paddingBottom: insets.bottom + 24,
            gap: spacing.md,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          ListEmptyComponent={
            <View style={styles.centered}>
              <MaterialCommunityIcons name="food-off-outline" size={52} color={colors.textTertiary} />
              <Text style={[typo.titleMedium, { color: colors.text, marginTop: 12 }]}>
                Chưa tìm thấy công thức phù hợp
              </Text>
              <Text
                style={[
                  typo.bodySmall,
                  { color: colors.textSecondary, textAlign: 'center', marginTop: 4 },
                ]}
              >
                Hãy thử đổi bộ lọc loài, lứa tuổi hoặc từ khóa tìm kiếm khác.
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 10,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  stageChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
  },
  card: {
    borderWidth: 1,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  imageWrap: {
    height: 168,
    width: '100%',
    position: 'relative',
  },
  coverImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  imagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speciesBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  kcalBadge: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 10,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  ingTag: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
});
