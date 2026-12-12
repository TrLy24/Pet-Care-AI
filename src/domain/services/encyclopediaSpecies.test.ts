import {
  buildEncyclopediaSpeciesFilters,
  DEFAULT_ENCYCLOPEDIA_SPECIES,
  getEncyclopediaSpeciesLabel,
} from './encyclopediaSpecies';

describe('encyclopediaSpecies', () => {
  it('maps raw English species codes to Vietnamese labels without mutating inputs', () => {
    expect(getEncyclopediaSpeciesLabel('dog')).toBe('Chó');
    expect(getEncyclopediaSpeciesLabel('cat')).toBe('Mèo');
    expect(getEncyclopediaSpeciesLabel('bird')).toBe('Chim');
    expect(getEncyclopediaSpeciesLabel('other')).toBe('Khác');
    expect(getEncyclopediaSpeciesLabel('DOG')).toBe('Chó');
  });

  it('prefers Vietnamese mapping when remote species option contains raw English code', () => {
    const rawOptions = [
      { id: '1', code: 'dog', labelVi: 'dog', sortOrder: 1 },
      { id: '2', code: 'cat', labelVi: 'Cat', sortOrder: 2 },
      { id: '3', code: 'tho', labelVi: 'Thỏ', sortOrder: 3 },
    ];

    expect(getEncyclopediaSpeciesLabel('dog', rawOptions)).toBe('Chó');
    expect(getEncyclopediaSpeciesLabel('cat', rawOptions)).toBe('Mèo');
    expect(getEncyclopediaSpeciesLabel('tho', rawOptions)).toBe('Thỏ');
    expect(rawOptions[0].labelVi).toBe('dog');
  });

  it('builds Vietnamese filter chips with default fallback when species list is empty', () => {
    const emptyFilters = buildEncyclopediaSpeciesFilters([]);
    expect(emptyFilters).toEqual([
      { code: 'all', labelVi: 'Tất cả' },
      ...DEFAULT_ENCYCLOPEDIA_SPECIES.map((item) => ({
        code: item.code,
        labelVi: item.labelVi,
      })),
    ]);

    const customFilters = buildEncyclopediaSpeciesFilters([
      { id: '1', code: 'dog', labelVi: 'dog', sortOrder: 1 },
      { id: '2', code: 'tho', labelVi: 'Thỏ', sortOrder: 2 },
    ]);
    expect(customFilters).toEqual([
      { code: 'all', labelVi: 'Tất cả' },
      { code: 'dog', labelVi: 'Chó' },
      { code: 'tho', labelVi: 'Thỏ' },
    ]);
  });
});
