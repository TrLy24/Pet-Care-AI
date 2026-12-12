import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/presentation/theme';
import { usePetEncyclopediaStore } from '@/presentation/stores/usePetEncyclopediaStore';
import { EncyclopediaSectionAccordion } from '@/presentation/components/EncyclopediaSectionAccordion';
import { getEncyclopediaSpeciesLabel } from '@/domain/services/encyclopediaSpecies';

const SECTION_TITLES = [
  'Thông tin cơ bản',
  'Đặc điểm ngoại hình',
  'Tính cách',
  'Chế độ dinh dưỡng',
  'Chăm sóc',
  'Sức khỏe',
  'Môi trường sống',
] as const;

const SECTION_KEYS = [
  'basic_info',
  'appearance',
  'temperament',
  'nutrition',
  'care',
  'health',
  'habitat',
] as const;

interface EncyclopediaDetailScreenProps {
  adminMode?: boolean;
}

export default function EncyclopediaDetailScreen({
  adminMode = false,
}: EncyclopediaDetailScreenProps) {
  const insets = useSafeAreaInsets();
  const { memoryGalleryColors: gallery, typography: typo, spacing } = useAppTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const {
    currentEntry,
    species,
    isLoading,
    error,
    loadEntry,
    loadSpecies,
    clearError,
  } = usePetEncyclopediaStore();
  const [expandedIndex, setExpandedIndex] = useState(0);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    if (params.id) void loadEntry(params.id);
    void loadSpecies();
  }, [params.id, loadEntry, loadSpecies]);

  const entry = currentEntry?.id === params.id ? currentEntry : null;
  const speciesLabel = useMemo(
    () => getEncyclopediaSpeciesLabel(entry?.species, species),
    [entry, species],
  );
  const sections = useMemo(() => {
    if (!entry) return [];
    return SECTION_KEYS.map((key, index) => {
      const existing = entry.sections.find((section) => section.key === key);
      return existing && existing.title.trim() && existing.content.trim()
        ? existing
        : {
            id: `${entry.id}-${key}`,
            breedId: entry.id,
            key,
            title: SECTION_TITLES[index],
            content: 'Chưa có thông tin',
            imagePath: null,
            imageUrl: null,
            sortOrder: index + 1,
            createdAt: entry.createdAt,
            updatedAt: entry.updatedAt,
          };
    });
  }, [entry]);

  if (isLoading && !entry) {
    return (
      <View style={[styles.centered, { backgroundColor: gallery.background }]}>
        <ActivityIndicator size="large" color={gallery.textSecondary} />
        <Text style={[typo.bodyMedium, { color: gallery.textSecondary, marginTop: spacing.md }]}>Đang mở quyển sách...</Text>
      </View>
    );
  }

  if (!entry) {
    return (
      <View style={[styles.centered, { backgroundColor: gallery.background }]}>
        <MaterialCommunityIcons name="book-remove-outline" size={64} color={gallery.placeholder} />
        <Text style={[typo.titleLarge, { color: gallery.text, marginTop: spacing.md }]}>Không tìm thấy nội dung</Text>
        <Pressable onPress={() => router.back()} style={{ marginTop: spacing.lg }}>
          <Text style={[typo.labelLarge, { color: gallery.textSecondary }]}>Quay lại</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: gallery.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm, backgroundColor: gallery.surface, borderBottomColor: gallery.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={[styles.iconButton, { backgroundColor: gallery.surface }]}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={gallery.text} />
        </Pressable>
        <Text style={[typo.titleMedium, { color: gallery.text, flex: 1, minWidth: 0, marginHorizontal: spacing.sm }]} numberOfLines={1}>
          {entry.nameVi}
        </Text>
        <View style={[styles.readOnlyBadge, { backgroundColor: '#ACD0A9' }]}>
          <Text style={[typo.labelSmall, { color: '#18371B' }]}>Chỉ đọc</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>
        <View style={[styles.hero, { backgroundColor: gallery.surface, borderColor: gallery.border, borderRadius: 20 }]}>
          <View style={[styles.heroImage, { backgroundColor: gallery.cover }]}>
            {entry.imageUrl && !imageFailed ? (
              <Image
                source={{ uri: entry.imageUrl }}
                style={styles.image}
                resizeMode="cover"
                onError={() => setImageFailed(true)}
              />
            ) : (
              <MaterialCommunityIcons
                name={entry.species === 'cat' ? 'cat' : entry.species === 'dog' ? 'dog' : 'paw'}
                size={64}
                color={gallery.textSecondary}
              />
            )}
          </View>
          <View style={{ padding: spacing.md }}>
            <View style={styles.badges}>
              <View style={[styles.badge, { backgroundColor: gallery.banner }]}>
                <Text style={[typo.labelSmall, { color: gallery.bannerText }]}>{speciesLabel}</Text>
              </View>
              {entry.scientificName ? (
                <View style={[styles.badge, { backgroundColor: gallery.surfaceMuted }]}>
                  <Text style={[typo.labelSmall, { color: gallery.textSecondary }]}>{entry.scientificName}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[typo.headlineMedium, { color: gallery.text, marginTop: spacing.sm }]}>{entry.nameVi}</Text>
            <Text style={[typo.bodyMedium, { color: gallery.textSecondary, marginTop: spacing.xs }]}>
              {entry.description || 'Thông tin chi tiết về giống thú cưng này.'}
            </Text>
          </View>
        </View>

        {error ? (
          <Pressable onPress={clearError} style={[styles.errorBanner, { backgroundColor: gallery.banner }]}>
            <Text style={[typo.bodySmall, { color: gallery.bannerText, flex: 1 }]}>{error}</Text>
          </Pressable>
        ) : null}

        <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.lg }}>
          <Text style={[typo.titleLarge, { color: gallery.text }]}>7 chương kiến thức</Text>
          <View style={{ gap: spacing.sm, marginTop: spacing.smd }}>
            {sections.map((section, index) => (
              <EncyclopediaSectionAccordion
                key={section.key}
                section={section}
                index={index}
                expanded={expandedIndex === index}
                onToggle={() => setExpandedIndex(expandedIndex === index ? -1 : index)}
              />
            ))}
          </View>

          <View style={styles.navigation}>
            <Pressable
              onPress={() => setExpandedIndex((index) => Math.max(0, index - 1))}
              disabled={expandedIndex <= 0}
              style={[styles.navButton, { opacity: expandedIndex <= 0 ? 0.35 : 1 }]}
            >
              <MaterialCommunityIcons name="chevron-left" size={24} color={gallery.textSecondary} />
              <Text style={[typo.labelMedium, { color: gallery.textSecondary }]}>Chương trước</Text>
            </Pressable>
            <Text style={[typo.labelMedium, { color: gallery.textSecondary }]}>
              {Math.max(0, expandedIndex + 1)} / 7
            </Text>
            <Pressable
              onPress={() => setExpandedIndex((index) => Math.min(6, index + 1))}
              disabled={expandedIndex >= 6}
              style={[styles.navButton, { opacity: expandedIndex >= 6 ? 0.35 : 1 }]}
            >
              <Text style={[typo.labelMedium, { color: gallery.textSecondary }]}>Chương sau</Text>
              <MaterialCommunityIcons name="chevron-right" size={24} color={gallery.textSecondary} />
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  header: { paddingHorizontal: 24, paddingBottom: 12, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center' },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  readOnlyBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  hero: { marginHorizontal: 24, marginTop: 16, borderWidth: 1, overflow: 'hidden' },
  heroImage: { aspectRatio: 4 / 3, alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  errorBanner: { marginHorizontal: 24, marginTop: 12, borderRadius: 12, padding: 12 },
  navigation: { marginTop: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 },
});
