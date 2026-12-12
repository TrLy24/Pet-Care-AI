import { DEFAULT_ENCYCLOPEDIA_SPECIES } from '@/domain/services/encyclopediaSpecies';
import { getDatabase } from '../local/database';
import { supabase } from '../remote/supabaseClient';
import { MemoryGalleryRepositorySupabase } from './MemoryGalleryRepositorySupabase';
import { PetEncyclopediaRepositorySupabase } from './PetEncyclopediaRepositorySupabase';

jest.mock('../local/database', () => ({
  getDatabase: jest.fn(),
}));

jest.mock('../services/ImageUploadService', () => ({
  createSignedImageUrl: jest.fn().mockResolvedValue(null),
  removeStoredImages: jest.fn().mockResolvedValue(undefined),
  uploadImage: jest.fn().mockResolvedValue('uploaded/path.jpg'),
}));

jest.mock('../remote/supabaseClient', () => ({
  supabase: {
    from: jest.fn(),
  },
}));

const mockedGetDatabase = getDatabase as jest.MockedFunction<typeof getDatabase>;
const mockedFrom = supabase.from as jest.Mock;

describe('Supabase repositories cache fault tolerance', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('logs and still returns Supabase encyclopedia species and entries when SQLite fails', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockedGetDatabase.mockRejectedValue(
      new Error('Error code 1: no such table: encyclopedia_species'),
    );

    mockedFrom.mockImplementation((table: string) => {
      if (table === 'encyclopedia_species') {
        return {
          select: () => ({
            is: () => ({
              order: () =>
                Promise.resolve({
                  data: [
                    { id: 'sp-1', code: 'dog', label_vi: 'Chó', sort_order: 1 },
                    { id: 'sp-2', code: 'cat', label_vi: 'Mèo', sort_order: 2 },
                  ],
                  error: null,
                }),
            }),
          }),
        };
      }

      return {
        select: () => ({
          is: () => ({
            order: () =>
              Promise.resolve({
                data: [
                  {
                    id: 'breed-1',
                    species: 'dog',
                    name_en: 'Poodle',
                    name_vi: 'Poodle',
                    scientific_name: 'Canis lupus familiaris',
                    size_category: 'small',
                    typical_weight_min_kg: 4,
                    typical_weight_max_kg: 9,
                    description: 'Thông minh',
                    common_health_issues: [],
                    image_url: null,
                    created_at: '2026-12-11T00:00:00Z',
                    updated_at: '2026-12-11T00:00:00Z',
                    deleted_at: null,
                    breed_encyclopedia_sections: [],
                  },
                ],
                error: null,
              }),
          }),
        }),
      };
    });

    const repo = new PetEncyclopediaRepositorySupabase();
    const species = await repo.getSpecies();
    const entries = await repo.getEntries();

    expect(species).toHaveLength(2);
    expect(species[0].labelVi).toBe('Chó');
    expect(entries).toHaveLength(1);
    expect(entries[0].species).toBe('dog');
    expect(warnSpy).toHaveBeenCalled();

    warnSpy.mockRestore();
  });

  it('logs and returns safe fallbacks without technical SQLite errors when offline and SQLite fails', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockedGetDatabase.mockRejectedValue(
      new Error('Error code 1: no such table: encyclopedia_species'),
    );

    mockedFrom.mockImplementation(() => ({
      select: () => ({
        is: () => ({
          order: () => Promise.reject(new Error('Network request failed')),
        }),
      }),
    }));

    const repo = new PetEncyclopediaRepositorySupabase();
    await expect(repo.getSpecies()).resolves.toEqual(DEFAULT_ENCYCLOPEDIA_SPECIES);
    await expect(repo.getEntries()).resolves.toEqual([]);
    expect(warnSpy).toHaveBeenCalled();

    warnSpy.mockRestore();
  });

  it('logs and still returns Memory Gallery albums from Supabase when SQLite cache fails', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockedGetDatabase.mockRejectedValue(
      new Error('Error code 1: no such table: memory_albums'),
    );

    mockedFrom.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          is: () => ({
            order: () =>
              Promise.resolve({
                data: [
                  {
                    id: 'album-1',
                    owner_id: 'owner-1',
                    title: 'Kỷ niệm đầu tiên',
                    cover_image_path: null,
                    page_count: 1,
                    created_at: '2026-12-11T00:00:00Z',
                    updated_at: '2026-12-11T00:00:00Z',
                    deleted_at: null,
                  },
                ],
                error: null,
              }),
          }),
        }),
      }),
    }));

    const repo = new MemoryGalleryRepositorySupabase();
    const albums = await repo.getAlbums('owner-1');

    expect(albums).toHaveLength(1);
    expect(albums[0].title).toBe('Kỷ niệm đầu tiên');
    expect(warnSpy).toHaveBeenCalled();

    warnSpy.mockRestore();
  });
});
