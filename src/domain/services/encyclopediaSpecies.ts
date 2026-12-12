import type { EncyclopediaSpeciesOption } from '@/domain/entities/PetEncyclopedia';

/**
 * Shared Vietnamese display labels for encyclopedia species codes.
 * Keeps original species codes ('dog', 'cat', etc.) untouched in data/storage.
 */
export const ENCYCLOPEDIA_SPECIES_LABELS_VI: Record<string, string> = {
  all: 'Tất cả',
  dog: 'Chó',
  cat: 'Mèo',
  bird: 'Chim',
  rabbit: 'Thỏ',
  hamster: 'Hamster',
  fish: 'Cá',
  turtle: 'Rùa',
  reptile: 'Bò sát',
  other: 'Khác',
};

export const DEFAULT_ENCYCLOPEDIA_SPECIES: EncyclopediaSpeciesOption[] = [
  { id: 'species-dog', code: 'dog', labelVi: 'Chó', sortOrder: 1 },
  { id: 'species-cat', code: 'cat', labelVi: 'Mèo', sortOrder: 2 },
  { id: 'species-bird', code: 'bird', labelVi: 'Chim', sortOrder: 3 },
  { id: 'species-other', code: 'other', labelVi: 'Khác', sortOrder: 4 },
];

export interface EncyclopediaSpeciesFilterItem {
  code: string;
  labelVi: string;
}

/**
 * Resolve a Vietnamese display label for a species code without mutating the source entry.
 */
export function getEncyclopediaSpeciesLabel(
  speciesCode: string | null | undefined,
  speciesOptions: readonly EncyclopediaSpeciesOption[] = [],
): string {
  const raw = speciesCode?.trim() ?? '';
  if (!raw) return '';

  const normalized = raw.toLowerCase();
  const mappedVi = ENCYCLOPEDIA_SPECIES_LABELS_VI[normalized];
  const option = speciesOptions.find(
    (item) => item.code.trim().toLowerCase() === normalized,
  );
  const optionLabel = option?.labelVi?.trim();

  if (optionLabel && optionLabel.toLowerCase() !== normalized) {
    return optionLabel;
  }

  return mappedVi ?? optionLabel ?? raw;
}

/**
 * Build filter chips with Vietnamese labels, falling back to default species when empty.
 */
export function buildEncyclopediaSpeciesFilters(
  speciesOptions: readonly EncyclopediaSpeciesOption[],
): EncyclopediaSpeciesFilterItem[] {
  const source = speciesOptions.length > 0 ? speciesOptions : DEFAULT_ENCYCLOPEDIA_SPECIES;
  return [
    { code: 'all', labelVi: ENCYCLOPEDIA_SPECIES_LABELS_VI.all },
    ...source.map((item) => ({
      code: item.code,
      labelVi: getEncyclopediaSpeciesLabel(item.code, source),
    })),
  ];
}
