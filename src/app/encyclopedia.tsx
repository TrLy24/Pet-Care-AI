import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/presentation/theme';
import { usePetEncyclopediaStore } from '@/presentation/stores/usePetEncyclopediaStore';
import { EncyclopediaBookCard } from '@/presentation/components/EncyclopediaBookCard';
import { NetworkBanner } from '@/presentation/components/NetworkBanner';
import {
  buildEncyclopediaSpeciesFilters,
  getEncyclopediaSpeciesLabel,
} from '@/domain/services/encyclopediaSpecies';
import { normalizeSearchText } from '@/domain/services/normalizeSearchText';

export default function EncyclopediaScreen() {
  const insets = useSafeAreaInsets();
  const { colors, memoryGalleryColors: gallery, typography: typo, spacing } = useAppTheme();
  const {
    entries,
    species,
    isLoading,
    error,
    loadEntries,
    loadSpecies,
  } = usePetEncyclopediaStore();
  const [selectedSpecies, setSelectedSpecies] = useState('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  useFocusEffect(
    React.useCallback(() => {
      void loadEntries();
      void loadSpecies();
    }, [loadEntries, loadSpecies]),
  );

  const filteredEntries = useMemo(() => {
    const query = normalizeSearchText(debouncedSearch);
    return entries.filter((entry) => {
      if (selectedSpecies !== 'all' && entry.species !== selectedSpecies) return false;
      if (!query) return true;
      const speciesLabel = getEncyclopediaSpeciesLabel(entry.species, species);
      return normalizeSearchText([
        entry.nameVi,
        entry.nameEn,
        entry.description ?? '',
        entry.species,
        speciesLabel,
        ...entry.sections.flatMap((section) => [section.title, section.content]),
      ].join(' ')).includes(query);
    });
  }, [entries, species, selectedSpecies, debouncedSearch]);

  const clearFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setSelectedSpecies('all');
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadEntries(), loadSpecies()]);
    setRefreshing(false);
  };

  const filters = useMemo(
    () => buildEncyclopediaSpeciesFilters(species),
    [species],
  );

  return (
    <View style={[styles.container, { backgroundColor: gallery.background }]}>
      <NetworkBanner />
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm, backgroundColor: gallery.surface, borderBottomColor: gallery.border }]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} hitSlop={8} style={[styles.iconButton, { backgroundColor: gallery.surface }]}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={gallery.text} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0, marginHorizontal: spacing.sm }}>
            <Text style={[typo.titleLarge, { color: gallery.text }]}>Sổ nghiên cứu</Text>
            <Text style={[typo.bodySmall, { color: gallery.textSecondary }]}>Khám phá thế giới thú cưng</Text>
          </View>
          <View style={[styles.brandMark, { backgroundColor: '#ACD0A9' }]}>
            <MaterialCommunityIcons name="paw" size={20} color="#18371B" />
          </View>
        </View>

        <View style={[styles.search, { backgroundColor: gallery.surface, borderColor: gallery.border, borderRadius: 999 }]}>
          <MaterialCommunityIcons name="magnify" size={20} color={gallery.placeholder} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Tìm loài, giống hoặc chủ đề..."
            placeholderTextColor={gallery.placeholder}
            style={[styles.searchInput, { color: gallery.text }]}
            returnKeyType="search"
          />
          {search ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <MaterialCommunityIcons name="close-circle" size={20} color={gallery.placeholder} />
            </Pressable>
          ) : null}
        </View>

        <FlatList
          horizontal
          data={filters}
          keyExtractor={(item) => item.code}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.sm, paddingTop: spacing.smd }}
          renderItem={({ item }) => {
            const selected = selectedSpecies === item.code;
            return (
              <Pressable
                onPress={() => setSelectedSpecies(item.code)}
                style={[styles.filterChip, { backgroundColor: selected ? gallery.accent : gallery.surface, borderColor: selected ? gallery.accent : gallery.border }]}
              >
                <Text style={[typo.labelMedium, { color: selected ? gallery.accentText : gallery.text }]}>{item.labelVi}</Text>
              </Pressable>
            );
          }}
        />
      </View>

      {error ? (
        <View style={[styles.errorBanner, { backgroundColor: colors.errorContainer }]}>
          <Text style={[typo.bodySmall, { color: colors.error, flex: 1 }]}>{error}</Text>
          <Pressable onPress={() => { void handleRefresh(); }}>
            <Text style={[typo.labelMedium, { color: colors.error }]}>Thử lại</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.sectionTitle}>
        <Text style={[typo.titleMedium, { color: gallery.text }]}>Thư viện giống thú cưng</Text>
        <View style={[styles.countBadge, { backgroundColor: gallery.banner }]}>
          <Text style={[typo.labelMedium, { color: gallery.bannerText }]}>{filteredEntries.length} sách</Text>
        </View>
      </View>

      {isLoading && entries.length === 0 ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={gallery.textSecondary} />
          <Text style={[typo.bodyMedium, { color: gallery.textSecondary, marginTop: spacing.md }]}>Đang tải sổ nghiên cứu...</Text>
        </View>
      ) : filteredEntries.length === 0 ? (
        <View style={styles.centered}>
          <MaterialCommunityIcons name="book-search-outline" size={64} color={gallery.placeholder} />
          <Text style={[typo.titleLarge, { color: gallery.text, marginTop: spacing.md }]}>Không tìm thấy giống phù hợp</Text>
          <Pressable onPress={clearFilters} style={[styles.clearButton, { backgroundColor: gallery.accent }]}>
            <Text style={[typo.labelLarge, { color: gallery.accentText }]}>Xóa bộ lọc</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={filteredEntries}
          keyExtractor={(item) => item.id}
          numColumns={2}
          columnWrapperStyle={{ gap: spacing.smd }}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.smd }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void handleRefresh(); }} tintColor={gallery.textSecondary} />}
          renderItem={({ item }) => (
            <EncyclopediaBookCard
              entry={item}
              species={species}
              onPress={() => router.push({ pathname: '/encyclopedia-detail', params: { id: item.id } })}
            />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 24, paddingBottom: 14, borderBottomWidth: 1 },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  brandMark: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  search: { height: 48, marginTop: 16, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
  searchInput: { flex: 1, minWidth: 0, marginHorizontal: 10 },
  filterChip: { height: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  errorBanner: { marginHorizontal: 24, marginTop: 12, borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'center' },
  sectionTitle: { width: '100%', maxWidth: 480, alignSelf: 'center', marginTop: 18, marginBottom: 12, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  countBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  clearButton: { minHeight: 44, marginTop: 16, paddingHorizontal: 20, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
});
