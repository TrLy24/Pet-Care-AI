import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/presentation/theme';
import { useMemoryGalleryStore } from '@/presentation/stores/useMemoryGalleryStore';
import { MemoryPhotoTile } from '@/presentation/components/MemoryPhotoTile';

export default function MemoryAlbumScreen() {
  const insets = useSafeAreaInsets();
  const { colors, memoryGalleryColors: gallery, typography: typo, spacing, radius } = useAppTheme();
  const params = useLocalSearchParams<{ albumId?: string }>();
  const { currentAlbum, isLoading, error, loadAlbumDetail, clearError } = useMemoryGalleryStore();
  const [pageIndex, setPageIndex] = useState(0);
  const [search, setSearch] = useState('');
  const [gridSize, setGridSize] = useState({ width: 0, height: 0 });
  const [pagePickerVisible, setPagePickerVisible] = useState(false);
  const [pageInput, setPageInput] = useState('');

  useEffect(() => {
    if (params.albumId) void loadAlbumDetail(params.albumId);
  }, [params.albumId, loadAlbumDetail]);

  const pageCount = currentAlbum?.pages.length ?? 1;
  const activePageIndex = Math.min(pageIndex, Math.max(0, pageCount - 1));
  const page = currentAlbum?.pages[activePageIndex] ?? null;
  const pagePhotos = useMemo(() => {
    if (!currentAlbum || !page) return [];
    const query = search.trim().toLowerCase();
    return currentAlbum.photos.filter((photo) => {
      if (photo.pageId !== page.id) return false;
      if (!query) return true;
      return `${photo.title ?? ''} ${photo.note ?? ''}`.toLowerCase().includes(query);
    });
  }, [currentAlbum, page, search]);
  const tileWidth = gridSize.width > 0 ? Math.floor((gridSize.width - 12) / 2) : 0;
  const tileHeight = gridSize.height > 0 ? Math.floor((gridSize.height - 12) / 2) : 0;
  const photosByPosition = new Map(pagePhotos.map((photo) => [photo.position, photo]));

  const jumpToPage = () => {
    const target = Number.parseInt(pageInput, 10);
    if (!Number.isInteger(target) || target < 1 || target > pageCount) return;
    setPageIndex(target - 1);
    setPagePickerVisible(false);
    setPageInput('');
  };

  const openPhotoPicker = () => {
    if (!params.albumId || !page) return;
    const used = new Set(
      currentAlbum?.photos
        .filter((photo) => photo.pageId === page.id)
        .map((photo) => photo.position) ?? [],
    );
    const position = [0, 1, 2, 3].find((item) => !used.has(item));
    if (position === undefined) return;
    router.push({
      pathname: '/memory-photo-add',
      params: {
        albumId: params.albumId,
        pageId: page.id,
        position: String(position),
      },
    });
  };

  if (!params.albumId) return null;

  if (isLoading && !currentAlbum) {
    return (
      <View style={[styles.centered, { backgroundColor: gallery.background }]}>
        <ActivityIndicator size="large" color={gallery.textSecondary} />
      </View>
    );
  }

  if (!currentAlbum || !page) {
    return (
      <View style={[styles.centered, { backgroundColor: gallery.background }]}>
        <Text style={[typo.titleLarge, { color: gallery.text }]}>Không tìm thấy album</Text>
        <Pressable onPress={() => router.back()} style={{ marginTop: spacing.lg }}>
          <Text style={[typo.labelLarge, { color: gallery.textSecondary }]}>Quay lại</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: gallery.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm, backgroundColor: gallery.surface, borderBottomColor: gallery.border }]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} hitSlop={8} style={[styles.iconButton, { backgroundColor: gallery.surface }]}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={gallery.text} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0, marginHorizontal: spacing.sm }}>
            <Text style={[typo.titleLarge, { color: gallery.text }]} numberOfLines={1}>{currentAlbum.album.title}</Text>
            <Text style={[typo.bodySmall, { color: gallery.textSecondary }]}>Trang {page.pageNumber} / {pageCount}</Text>
          </View>
          <Pressable
            onPress={() => router.push({ pathname: '/memory-album-form', params: { albumId: currentAlbum.album.id } })}
            hitSlop={8}
            style={[styles.iconButton, { backgroundColor: gallery.banner }]}
          >
            <MaterialCommunityIcons name="pencil-outline" size={20} color={gallery.bannerText} />
          </Pressable>
        </View>
        <View style={[styles.search, { backgroundColor: gallery.surface, borderColor: gallery.border, borderRadius: radius.md }]}>
          <MaterialCommunityIcons name="magnify" size={20} color={gallery.placeholder} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Tìm ảnh theo tên hoặc ghi chú..."
            placeholderTextColor={gallery.placeholder}
            style={[styles.searchInput, { color: gallery.text }]}
          />
        </View>
      </View>

      {error ? (
        <Pressable onPress={clearError} style={[styles.errorBanner, { backgroundColor: gallery.banner }]}>
          <Text style={[typo.bodySmall, { color: gallery.bannerText, flex: 1 }]}>{error}</Text>
        </Pressable>
      ) : null}

      <View style={styles.content}>
        <View style={[styles.pageCard, { backgroundColor: gallery.surface, borderColor: gallery.border }]}>
          <View style={styles.pageHeader}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[typo.titleMedium, { color: gallery.text }]}>Kỷ niệm đáng nhớ</Text>
            </View>
            <Pressable onPress={() => { setPageInput(String(page.pageNumber)); setPagePickerVisible(true); }} style={[styles.countBadge, { backgroundColor: gallery.banner }]}>
              <Text style={[typo.labelSmall, { color: gallery.bannerText }]}>Trang {page.pageNumber} / {pageCount}</Text>
            </Pressable>
          </View>

          <View
            style={styles.grid}
            onLayout={(event) => setGridSize({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}
          >
            {[0, 1, 2, 3].map((position) => {
              const photo = photosByPosition.get(position);
              return photo ? (
                <MemoryPhotoTile
                  key={photo.id}
                  photo={photo}
                  width={tileWidth}
                  height={tileHeight}
                  onPress={() => router.push({ pathname: '/memory-photo', params: { albumId: params.albumId, photoId: photo.id } })}
                />
              ) : (
                <Pressable
                  key={`empty-${position}`}
                  onPress={openPhotoPicker}
                  style={[styles.emptyTile, { width: tileWidth, height: tileHeight, backgroundColor: gallery.surfaceMuted, borderColor: gallery.border }]}
                >
                  <MaterialCommunityIcons name="image-plus-outline" size={32} color={gallery.placeholder} />
                  <Text style={[typo.labelSmall, { color: gallery.placeholder, marginTop: 6 }]}>Thêm ảnh</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.navigation}>
          <Pressable onPress={() => setPageIndex(0)} disabled={activePageIndex === 0} style={[styles.navButton, { opacity: activePageIndex === 0 ? 0.35 : 1 }]}>
            <MaterialCommunityIcons name="page-first" size={22} color={gallery.textSecondary} />
          </Pressable>
          <Pressable onPress={() => setPageIndex((index) => Math.max(0, index - 1))} disabled={activePageIndex === 0} style={[styles.navButton, { opacity: activePageIndex === 0 ? 0.35 : 1 }]}>
            <MaterialCommunityIcons name="chevron-left" size={24} color={gallery.textSecondary} />
          </Pressable>
          <Pressable onPress={() => { setPageInput(String(page.pageNumber)); setPagePickerVisible(true); }}>
            <Text style={[typo.labelLarge, { color: gallery.text }]}>Trang {page.pageNumber} / {pageCount}</Text>
          </Pressable>
          <Pressable onPress={() => setPageIndex((index) => Math.min(pageCount - 1, index + 1))} disabled={activePageIndex === pageCount - 1} style={[styles.navButton, { opacity: activePageIndex === pageCount - 1 ? 0.35 : 1 }]}>
            <MaterialCommunityIcons name="chevron-right" size={24} color={gallery.textSecondary} />
          </Pressable>
          <Pressable onPress={() => setPageIndex(pageCount - 1)} disabled={activePageIndex === pageCount - 1} style={[styles.navButton, { opacity: activePageIndex === pageCount - 1 ? 0.35 : 1 }]}>
            <MaterialCommunityIcons name="page-last" size={22} color={gallery.textSecondary} />
          </Pressable>
        </View>
      </View>

      <Modal visible={pagePickerVisible} transparent animationType="fade" onRequestClose={() => setPagePickerVisible(false)}>
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}>
          <View style={[styles.pagePicker, { backgroundColor: gallery.surface, borderRadius: radius.lg }]}>
            <Text style={[typo.titleMedium, { color: gallery.text }]}>Chuyển tới trang</Text>
            <Text style={[typo.bodySmall, { color: gallery.textSecondary, marginTop: 4 }]}>Nhập số từ 1 đến {pageCount}</Text>
            <TextInput
              value={pageInput}
              onChangeText={setPageInput}
              keyboardType="number-pad"
              autoFocus
              style={[styles.pageInput, { backgroundColor: gallery.surfaceMuted, borderColor: gallery.border, color: gallery.text, borderRadius: radius.md }]}
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setPagePickerVisible(false)} style={[styles.modalButton, { borderColor: gallery.border }]}>
                <Text style={[typo.labelLarge, { color: gallery.text }]}>Hủy</Text>
              </Pressable>
              <Pressable onPress={jumpToPage} style={[styles.modalButton, { backgroundColor: gallery.accent }]}>
                <Text style={[typo.labelLarge, { color: gallery.accentText }]}>Chuyển</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  header: { paddingHorizontal: 24, paddingBottom: 14, borderBottomWidth: 1 },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  search: { height: 48, marginTop: 14, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
  searchInput: { flex: 1, minWidth: 0, marginHorizontal: 10 },
  errorBanner: { marginHorizontal: 24, marginTop: 12, borderRadius: 12, padding: 12 },
  content: { flex: 1, minHeight: 0, width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 24, paddingTop: 24, paddingBottom: 12 },
  pageCard: { flex: 1, minHeight: 0, padding: 14, borderWidth: 1, borderRadius: 20 },
  pageHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 },
  countBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  grid: { flex: 1, minHeight: 0, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 },
  emptyTile: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  navigation: { marginTop: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 24 },
  pagePicker: { padding: 20 },
  pageInput: { height: 48, marginTop: 12, paddingHorizontal: 14, borderWidth: 1 },
  modalActions: { marginTop: 16, flexDirection: 'row', gap: 12 },
  modalButton: { minHeight: 46, flex: 1, borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});