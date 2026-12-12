import React, { useMemo, useState } from 'react';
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
import { useMemoryGalleryStore } from '@/presentation/stores/useMemoryGalleryStore';
import { MemoryAlbumCard } from '@/presentation/components/MemoryAlbumCard';
import { NetworkBanner } from '@/presentation/components/NetworkBanner';
import { ConfirmDialog } from '@/presentation/components/ConfirmDialog';

export default function MemoryGalleryScreen() {
  const insets = useSafeAreaInsets();
  const { memoryGalleryColors: gallery, typography: typo, spacing } = useAppTheme();
  const { albums, isLoading, error, loadAlbums, deleteAlbum, clearError } = useMemoryGalleryStore();
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [albumToDelete, setAlbumToDelete] = useState<{ id: string; title: string } | null>(null);

  useFocusEffect(
    React.useCallback(() => {
      void loadAlbums();
    }, [loadAlbums]),
  );

  const filteredAlbums = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query
      ? albums.filter((album) => album.title.toLowerCase().includes(query))
      : albums;
  }, [albums, search]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadAlbums();
    setRefreshing(false);
  };

  return (
    <View style={[styles.container, { backgroundColor: gallery.background }]}>
      <NetworkBanner />
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm, backgroundColor: gallery.surface, borderBottomColor: gallery.border }]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} hitSlop={8} style={[styles.iconButton, { backgroundColor: gallery.surface }]}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={gallery.text} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0, marginHorizontal: spacing.sm }}>
            <Text style={[typo.titleLarge, { color: gallery.text }]}>Phòng trưng bày</Text>
            <Text style={[typo.bodySmall, { color: gallery.textSecondary }]}>Lưu giữ những khoảnh khắc đáng yêu</Text>
          </View>
          <View style={[styles.brandMark, { backgroundColor: gallery.banner }]}>
            <MaterialCommunityIcons name="paw" size={20} color={gallery.bannerText} />
          </View>
        </View>
        <View style={[styles.search, { backgroundColor: gallery.surface, borderColor: gallery.border, borderRadius: 999 }]}>
          <MaterialCommunityIcons name="magnify" size={20} color={gallery.placeholder} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Tìm kiếm theo tên chủ đề..."
            placeholderTextColor={gallery.placeholder}
            style={[styles.searchInput, { color: gallery.text }]}
          />
          {search ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <MaterialCommunityIcons name="close-circle" size={20} color={gallery.placeholder} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {error ? (
        <Pressable onPress={clearError} style={[styles.errorBanner, { backgroundColor: gallery.banner }]}>
          <Text style={[typo.bodySmall, { color: gallery.bannerText, flex: 1 }]}>{error}</Text>
          <MaterialCommunityIcons name="close" size={18} color={gallery.bannerText} />
        </Pressable>
      ) : null}

      <View style={styles.sectionTitle}>
        <Text style={[typo.titleMedium, { color: gallery.text }]}>Bộ sưu tập album</Text>
        <View style={[styles.countBadge, { backgroundColor: gallery.banner }]}>
          <Text style={[typo.labelMedium, { color: gallery.bannerText }]}>{albums.length} album</Text>
        </View>
      </View>

      {isLoading && albums.length === 0 ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={gallery.textSecondary} />
        </View>
      ) : filteredAlbums.length === 0 ? (
        <View style={styles.centered}>
          <MaterialCommunityIcons name="book-open-page-variant-outline" size={64} color={gallery.placeholder} />
          <Text style={[typo.titleLarge, { color: gallery.text, marginTop: spacing.md }]}>
            {search ? 'Không tìm thấy album' : 'Chưa có album nào'}
          </Text>
          {search ? (
            <Pressable onPress={() => setSearch('')} style={[styles.actionButton, { backgroundColor: gallery.accent }]}>
              <Text style={[typo.labelLarge, { color: gallery.accentText }]}>Xóa tìm kiếm</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <FlatList
          data={filteredAlbums}
          keyExtractor={(item) => item.id}
          numColumns={2}
          columnWrapperStyle={{ gap: spacing.smd }}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 112, gap: spacing.smd }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void handleRefresh(); }} tintColor={gallery.textSecondary} />}
          renderItem={({ item }) => (
            <MemoryAlbumCard
              album={item}
              coverUrl={item.coverImageUrl}
              onPress={() => router.push({ pathname: '/memory-album', params: { albumId: item.id } })}
              onEdit={() => router.push({ pathname: '/memory-album-form', params: { albumId: item.id } })}
              onDelete={() => setAlbumToDelete({ id: item.id, title: item.title })}
            />
          )}
        />
      )}

      <Pressable
        onPress={() => router.push('/memory-album-form')}
        accessibilityLabel="Tạo album mới"
        style={[styles.fab, { backgroundColor: gallery.accent, bottom: insets.bottom + spacing.lg }]}
      >
        <MaterialCommunityIcons name="plus" size={28} color={gallery.accentText} />
      </Pressable>

      <ConfirmDialog
        visible={Boolean(albumToDelete)}
        title="Xóa album"
        message={albumToDelete ? `Album "${albumToDelete.title}" và toàn bộ trang, ảnh bìa, ảnh trong album sẽ bị xóa.` : ''}
        confirmLabel="Xóa album"
        destructive
        onCancel={() => setAlbumToDelete(null)}
        onConfirm={() => {
          if (!albumToDelete) return;
          const albumId = albumToDelete.id;
          setAlbumToDelete(null);
          void deleteAlbum(albumId);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 24, paddingBottom: 16, borderBottomWidth: 1 },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  brandMark: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  search: { height: 48, marginTop: 16, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
  searchInput: { flex: 1, minWidth: 0, marginHorizontal: 10 },
  errorBanner: { marginHorizontal: 24, marginTop: 12, borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'center' },
  sectionTitle: { width: '100%', maxWidth: 480, alignSelf: 'center', marginTop: 18, marginBottom: 12, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  countBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  actionButton: { minHeight: 44, marginTop: 16, paddingHorizontal: 20, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  fab: { position: 'absolute', right: 24, width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
});
