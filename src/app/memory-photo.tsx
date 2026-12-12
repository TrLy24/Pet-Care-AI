import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/presentation/theme';
import { useMemoryGalleryStore } from '@/presentation/stores/useMemoryGalleryStore';
import { ConfirmDialog } from '@/presentation/components/ConfirmDialog';

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
}

export default function MemoryPhotoScreen() {
  const insets = useSafeAreaInsets();
  const { colors, memoryGalleryColors: gallery, typography: typo, spacing, radius } = useAppTheme();
  const params = useLocalSearchParams<{ albumId?: string; photoId?: string }>();
  const {
    currentAlbum,
    isLoading,
    error,
    loadAlbumDetail,
    updatePhoto,
    deletePhoto,
  } = useMemoryGalleryStore();
  const [isFlipped, setIsFlipped] = useState(false);
  const [isEditVisible, setIsEditVisible] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editNote, setEditNote] = useState('');
  const [isDeletePhotoVisible, setIsDeletePhotoVisible] = useState(false);
  const rotation = useSharedValue(0);
  const webBackfaceStyle = (
    Platform.OS === 'web'
      ? ({ WebkitBackfaceVisibility: 'hidden' } as unknown as ViewStyle)
      : undefined
  ) as StyleProp<ViewStyle>;

  useEffect(() => {
    if (
      params.albumId
      && (!currentAlbum || currentAlbum.album.id !== params.albumId)
    ) {
      void loadAlbumDetail(params.albumId);
    }
  }, [params.albumId, currentAlbum, loadAlbumDetail]);

  const photo = useMemo(
    () => currentAlbum?.photos.find((item) => item.id === params.photoId) ?? null,
    [currentAlbum, params.photoId],
  );

  const frontStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { perspective: 1000 },
        { rotateY: `${interpolate(rotation.value, [0, 180], [0, 180])}deg` },
      ],
    };
  });

  const backStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { perspective: 1000 },
        { rotateY: `${interpolate(rotation.value, [0, 180], [180, 360])}deg` },
      ],
    };
  });

  const handleFlip = () => {
    const next = !isFlipped;
    setIsFlipped(next);
    rotation.set(withTiming(next ? 180 : 0, {
      duration: 420,
    }));
  };

  const openEdit = () => {
    if (!photo) return;
    setEditTitle(photo.title ?? '');
    setEditNote(photo.note ?? '');
    setIsEditVisible(true);
  };

  const handleSaveEdit = async () => {
    if (!photo) return;
    const updated = await updatePhoto(photo.id, {
      title: editTitle,
      note: editNote,
    });
    if (updated) setIsEditVisible(false);
  };

  const handleDelete = () => {
    if (!photo) return;
    setIsDeletePhotoVisible(true);
  };

  if (isLoading && !photo) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[typo.bodyMedium, { color: colors.textSecondary, marginTop: spacing.md }]}>
          Đang tải kỷ niệm...
        </Text>
      </View>
    );
  }

  if (!photo) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <MaterialCommunityIcons name="image-off-outline" size={64} color={colors.textTertiary} />
        <Text style={[typo.titleLarge, { color: colors.text, marginTop: spacing.md }]}>
          Không tìm thấy ảnh
        </Text>
        <Pressable onPress={() => router.back()} style={{ marginTop: spacing.lg }}>
          <Text style={[typo.labelLarge, { color: colors.primary }]}>Quay lại</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: gallery.background }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + spacing.sm,
            backgroundColor: gallery.surface,
            borderBottomColor: gallery.border,
          },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          hitSlop={8}
          style={[styles.iconButton, { backgroundColor: gallery.surface }]}
        >
          <MaterialCommunityIcons name="arrow-left" size={24} color={gallery.text} />
        </Pressable>
        <Text style={[typo.titleLarge, { color: gallery.text, flex: 1, marginHorizontal: spacing.sm }]}>
          Chi tiết kỷ niệm
        </Text>
        <Pressable
          onPress={handleFlip}
          style={[styles.flipButton, { backgroundColor: gallery.banner }]}
        >
          <MaterialCommunityIcons name="rotate-3d-variant" size={18} color={gallery.bannerText} />
          <Text style={[typo.labelSmall, { color: gallery.bannerText, marginLeft: 6 }]}>
            {isFlipped ? 'Mặt trước' : 'Mặt sau'}
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}>
        <Text style={[typo.bodySmall, { color: gallery.textSecondary, textAlign: 'center' }]}>
          Chạm vào thẻ để lật mặt trước và mặt sau
        </Text>

        <Pressable onPress={handleFlip} style={styles.cardContainer}>
          <Animated.View
            style={[
              styles.card,
              {
                backgroundColor: gallery.surface,
                borderColor: gallery.border,
                borderRadius: 28,
              },
              frontStyle,
              webBackfaceStyle,
            ]}
          >
            <View style={styles.imageFrame}>
              {photo.imageUrl ? (
                <Image source={{ uri: photo.imageUrl }} style={styles.photoImage} resizeMode="contain" />
              ) : (
                <MaterialCommunityIcons name="image-outline" size={64} color={gallery.textSecondary} />
              )}
            </View>
            <View style={styles.cardFooter}>
              <Text style={[typo.titleMedium, { color: gallery.text, flexShrink: 1 }]} numberOfLines={2}>
                {photo.title || 'Kỷ niệm đáng nhớ'}
              </Text>
              <Text style={[typo.labelSmall, { color: gallery.textSecondary }]}>
                {formatDate(photo.savedAt)}
              </Text>
            </View>
          </Animated.View>

          <Animated.View
            style={[
              styles.card,
              {
                backgroundColor: gallery.surface,
                borderColor: gallery.border,
                borderRadius: 28,
              },
              backStyle,
              webBackfaceStyle,
            ]}
          >
            <View style={styles.backContent}>
              <View style={[styles.backIcon, { backgroundColor: gallery.banner }]}>
                <MaterialCommunityIcons name="book-heart-outline" size={34} color={gallery.bannerText} />
              </View>
              <Text style={[typo.titleLarge, { color: gallery.text, marginTop: spacing.md, flexShrink: 1 }]}>
                {photo.title || 'Kỷ niệm đáng nhớ'}
              </Text>
              <View style={[styles.dateRow, { backgroundColor: gallery.surfaceMuted }]}>
                <MaterialCommunityIcons name="calendar-outline" size={18} color={gallery.textSecondary} />
                <Text style={[typo.bodySmall, { color: gallery.textSecondary, marginLeft: spacing.xs, flexShrink: 1 }]}>
                  Ngày lưu: {formatDate(photo.savedAt)}
                </Text>
              </View>
              <Text style={[typo.bodyMedium, { color: gallery.text, marginTop: spacing.lg }]}>Ghi chú</Text>
              <Text style={[typo.bodyMedium, { color: gallery.textSecondary, marginTop: spacing.xs, flexShrink: 1 }]}>
                {photo.note || 'Chưa có ghi chú cho bức ảnh này.'}
              </Text>
              <Pressable
                onPress={openEdit}
                style={[styles.editButton, { backgroundColor: gallery.banner }]}
              >
                <MaterialCommunityIcons name="pencil-outline" size={18} color={gallery.bannerText} />
                <Text style={[typo.labelLarge, { color: gallery.bannerText, marginLeft: spacing.xs }]}>
                  Sửa tên và ghi chú
                </Text>
              </Pressable>
            </View>
          </Animated.View>
        </Pressable>

        {error ? (
          <Text style={[typo.bodySmall, { color: colors.error, marginTop: spacing.md }]}>
            {error}
          </Text>
        ) : null}

        <View style={styles.actions}>
          <Pressable
            onPress={openEdit}
            style={[
              styles.actionButton,
              { backgroundColor: gallery.surface, borderColor: gallery.border },
            ]}
          >
            <MaterialCommunityIcons name="pencil-outline" size={16} color={gallery.text} />
            <Text style={[typo.labelLarge, { color: gallery.text, marginLeft: 4 }]}>Chỉnh sửa</Text>
          </Pressable>
          <Pressable
            onPress={handleDelete}
            style={[
              styles.actionButton,
              {
                backgroundColor: gallery.cover,
                borderColor: gallery.accentText,
              },
            ]}
          >
            <MaterialCommunityIcons name="trash-can-outline" size={16} color={gallery.accentText} />
            <Text style={[typo.labelLarge, { color: gallery.accentText, marginLeft: 4 }]}>Xóa ảnh</Text>
          </Pressable>
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={isDeletePhotoVisible}
        title="Xóa ảnh kỷ niệm"
        message={`Ảnh "${photo.title || 'bức ảnh này'}" sẽ bị xóa khỏi trang album.`}
        confirmLabel="Xóa ảnh"
        destructive
        onCancel={() => setIsDeletePhotoVisible(false)}
        onConfirm={() => {
          setIsDeletePhotoVisible(false);
          void deletePhoto(photo.id).then((deleted) => {
            if (deleted) router.back();
          });
        }}
      />

      <Modal
        visible={isEditVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsEditVisible(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.surface,
                borderRadius: radius.xl,
                paddingBottom: insets.bottom + spacing.lg,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[typo.titleLarge, { color: colors.text }]}>Sửa kỷ niệm</Text>
              <Pressable onPress={() => setIsEditVisible(false)} hitSlop={8}>
                <MaterialCommunityIcons name="close" size={24} color={colors.textSecondary} />
              </Pressable>
            </View>
            <Text style={[typo.labelLarge, { color: colors.text }]}>Tên ảnh</Text>
            <TextInput
              value={editTitle}
              onChangeText={setEditTitle}
              maxLength={120}
              placeholder="Tên ảnh"
              placeholderTextColor={colors.textTertiary}
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBackground,
                  borderColor: colors.border,
                  color: colors.text,
                  borderRadius: radius.md,
                },
              ]}
            />
            <Text style={[typo.labelLarge, { color: colors.text, marginTop: spacing.md }]}>
              Ghi chú kỷ niệm
            </Text>
            <TextInput
              value={editNote}
              onChangeText={setEditNote}
              maxLength={1000}
              multiline
              textAlignVertical="top"
              placeholder="Ghi chú..."
              placeholderTextColor={colors.textTertiary}
              style={[
                styles.textArea,
                {
                  backgroundColor: colors.inputBackground,
                  borderColor: colors.border,
                  color: colors.text,
                  borderRadius: radius.md,
                },
              ]}
            />
            <Pressable
              onPress={() => {
                void handleSaveEdit();
              }}
              disabled={isLoading}
              style={[
                styles.saveButton,
                {
                  backgroundColor: gallery.accent,
                  opacity: isLoading ? 0.6 : 1,
                },
              ]}
            >
              {isLoading ? (
                <ActivityIndicator color={gallery.accentText} />
              ) : (
                <Text style={[typo.labelLarge, { color: gallery.accentText }]}>Lưu thay đổi</Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  header: {
    paddingHorizontal: 24,
    paddingBottom: 12,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flipButton: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardContainer: {
    height: 510,
    marginTop: 20,
  },
  card: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderWidth: 1,
    padding: 0,
    backfaceVisibility: 'hidden',
  },
  imageFrame: {
    flex: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  cardFooter: {
    minHeight: 62,
    paddingHorizontal: 16,
    paddingBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  backContent: {
    flex: 1,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateRow: {
    marginTop: 12,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  editButton: {
    marginTop: 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  actions: {
    marginTop: 20,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  actionButton: {
    minHeight: 46,
    flexGrow: 1,
    flexBasis: 140,
    minWidth: 0,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButton: {
    minHeight: 46,
    marginTop: 24,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalCard: {
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  input: {
    height: 56,
    marginTop: 8,
    paddingHorizontal: 16,
    borderWidth: 1,
  },
  textArea: {
    minHeight: 112,
    marginTop: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
  },
});
