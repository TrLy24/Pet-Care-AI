import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { EncyclopediaSpeciesOption, PetEncyclopediaEntry } from '@/domain/entities/PetEncyclopedia';
import { getEncyclopediaSpeciesLabel } from '@/domain/services/encyclopediaSpecies';
import { useAppTheme } from '../theme';

interface EncyclopediaBookCardProps {
  entry: PetEncyclopediaEntry;
  species: EncyclopediaSpeciesOption[];
  onPress: () => void;
}

export function EncyclopediaBookCard({
  entry,
  species,
  onPress,
}: EncyclopediaBookCardProps) {
  const { memoryGalleryColors: gallery, typography: typo, applyShadow, shadows } = useAppTheme();
  const [imageFailed, setImageFailed] = useState(false);
  const speciesLabel = getEncyclopediaSpeciesLabel(entry.species, species);

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.card,
        {
          backgroundColor: gallery.surface,
          borderColor: gallery.border,
          ...applyShadow(shadows.sm),
        },
      ]}
    >
      <View style={[styles.accent, { backgroundColor: '#C9BCEB' }]} />
      <View style={[styles.image, { backgroundColor: gallery.cover }]}>
        {entry.imageUrl && !imageFailed ? (
          <Image
            source={{ uri: entry.imageUrl }}
            style={styles.imageFill}
            resizeMode="cover"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <MaterialCommunityIcons
            name={entry.species === 'cat' ? 'cat' : entry.species === 'dog' ? 'dog' : 'paw'}
            size={44}
            color={gallery.textSecondary}
          />
        )}
        <View style={[styles.badge, { backgroundColor: gallery.banner }]}>
          <Text style={[typo.labelSmall, { color: gallery.bannerText }]}>{speciesLabel}</Text>
        </View>
      </View>
      <Text style={[typo.titleMedium, { color: gallery.text, marginTop: 8 }]} numberOfLines={2}>
        {entry.nameVi}
      </Text>
      <Text
        style={[typo.bodySmall, { color: gallery.textSecondary, marginTop: 4, flexShrink: 1 }]}
        numberOfLines={2}
      >
        {entry.description || 'Khám phá đặc điểm và cách chăm sóc giống thú cưng này.'}
      </Text>
      <View style={styles.footer}>
        <Text style={[typo.labelSmall, { color: gallery.textSecondary }]}>7 chương</Text>
        <MaterialCommunityIcons name="chevron-right" size={18} color={gallery.textSecondary} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 20,
    padding: 12,
    overflow: 'hidden',
  },
  accent: {
    position: 'absolute',
    left: 0,
    top: 8,
    bottom: 8,
    width: 6,
    borderTopRightRadius: 6,
    borderBottomRightRadius: 6,
  },
  image: {
    aspectRatio: 4 / 3,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageFill: {
    width: '100%',
    height: '100%',
  },
  badge: {
    position: 'absolute',
    left: 8,
    top: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  footer: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E7E1DE',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
