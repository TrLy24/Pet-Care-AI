import React from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { MemoryPhoto } from '@/domain/entities/MemoryGallery';
import { useAppTheme } from '../theme';

interface MemoryPhotoTileProps {
  photo: MemoryPhoto;
  width: number;
  height: number;
  onPress: () => void;
}

export function MemoryPhotoTile({ photo, width, height, onPress }: MemoryPhotoTileProps) {
  const { memoryGalleryColors: gallery, radius } = useAppTheme();

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.card,
        {
          width,
          height,
          backgroundColor: gallery.surface,
          borderColor: gallery.border,
          borderRadius: radius.lg,
        },
      ]}
    >
      <View style={[styles.imageContainer, { backgroundColor: gallery.cover }]}>
        {photo.imageUrl ? (
          <Image source={{ uri: photo.imageUrl }} style={styles.image} resizeMode="cover" />
        ) : (
          <MaterialCommunityIcons name="image-outline" size={34} color={gallery.textSecondary} />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  imageContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
