import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { EncyclopediaSection } from '@/domain/entities/PetEncyclopedia';
import { useAppTheme } from '../theme';

const SECTION_ICONS = [
  'information-outline',
  'human',
  'heart-outline',
  'food-drumstick-outline',
  'shower',
  'medical-bag',
  'home-outline',
] as const;

interface EncyclopediaSectionAccordionProps {
  section: EncyclopediaSection;
  index: number;
  expanded: boolean;
  onToggle: () => void;
}

export function EncyclopediaSectionAccordion({
  section,
  index,
  expanded,
  onToggle,
}: EncyclopediaSectionAccordionProps) {
  const { memoryGalleryColors: gallery, typography: typo, spacing } = useAppTheme();
  return (
    <View style={[styles.card, { backgroundColor: gallery.surface, borderColor: expanded ? gallery.accent : gallery.border }]}>
      <Pressable onPress={onToggle} style={styles.header}>
        <View style={[styles.icon, { backgroundColor: gallery.banner }]}>
          <MaterialCommunityIcons name={SECTION_ICONS[index]} size={18} color={gallery.bannerText} />
        </View>
        <Text style={[typo.titleMedium, { color: gallery.text, flex: 1, minWidth: 0, marginHorizontal: spacing.sm }]} numberOfLines={2}>
          {section.title}
        </Text>
        <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'} size={22} color={gallery.textSecondary} />
      </Pressable>
      {expanded ? (
        <Text style={[typo.bodyMedium, { color: gallery.textSecondary, paddingHorizontal: spacing.md, paddingBottom: spacing.md }]}>
          {section.content}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 16,
    overflow: 'hidden',
  },
  header: {
    minHeight: 56,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
