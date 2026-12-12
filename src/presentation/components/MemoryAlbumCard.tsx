import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { MemoryAlbum } from '@/domain/entities/MemoryGallery';
import { useAppTheme } from '../theme';

const COVER_INSET = 9;
const CARD_BORDER = 1;

interface MemoryAlbumCardProps {
  album: MemoryAlbum;
  coverUrl?: string | null;
  photoCount?: number;
  onPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function MemoryAlbumCard({
  album,
  coverUrl,
  photoCount,
  onPress,
  onEdit,
  onDelete,
}: MemoryAlbumCardProps) {
  const { memoryGalleryColors: gallery, typography: typo, spacing, applyShadow, shadows } = useAppTheme();
  // Measure the card and size the square cover explicitly, so the left and right
  // spacing are always identical instead of depending on the layout engine's aspectRatio.
  const [cardWidth, setCardWidth] = useState(0);
  const coverSize = Math.max(0, Math.floor(cardWidth - CARD_BORDER * 2 - COVER_INSET * 2));

  return (
    <Pressable
      onPress={onPress}
      onLayout={(event) => setCardWidth(event.nativeEvent.layout.width)}
      style={[
        styles.card,
        {
          backgroundColor: gallery.surface,
          borderColor: gallery.border,
          borderRadius: 20,
          ...applyShadow(shadows.sm),
        },
      ]}
    >
      {/* Padding (not margin) around the cover keeps left/right spacing equal. */}
      <View style={styles.coverWrap}>
        <View
          style={[
            styles.cover,
            { backgroundColor: gallery.cover },
            coverSize > 0 ? { width: coverSize, height: coverSize } : styles.coverFallback,
          ]}
        >
          {coverUrl ? (
            <Image source={{ uri: coverUrl }} style={styles.coverImage} resizeMode="cover" />
          ) : (
            <MaterialCommunityIcons name="book-open-page-variant-outline" size={42} color={gallery.textSecondary} />
          )}
          {photoCount !== undefined ? (
            <View style={[styles.countBadge, { backgroundColor: gallery.surface }]}>
              <Text style={[typo.labelSmall, { color: gallery.text }]}>{photoCount} ảnh</Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={{ paddingHorizontal: spacing.smd, paddingBottom: spacing.smd }}>
        <Text style={[typo.titleMedium, { color: gallery.text, flexShrink: 1 }]} numberOfLines={2}>
          {album.title}
        </Text>
        <View style={styles.actions}>
          <Pressable onPress={onEdit} hitSlop={8} accessibilityRole="button" accessibilityLabel="Sửa album">
            <MaterialCommunityIcons name="pencil-outline" size={20} color={gallery.textSecondary} />
          </Pressable>
          <Pressable onPress={onDelete} hitSlop={8} accessibilityRole="button" accessibilityLabel="Xóa album">
            <MaterialCommunityIcons name="trash-can-outline" size={20} color={gallery.textSecondary} />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    overflow: 'hidden',
  },
  coverWrap: {
    padding: COVER_INSET,
    alignItems: 'center',
  },
  coverFallback: {
    width: '100%',
    aspectRatio: 1,
  },
  cover: {
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  countBadge: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 18,
    marginTop: 8,
  },
});