import { PetRepositorySupabase } from './PetRepositorySupabase';
import { supabase } from '../remote/supabaseClient';
import type { CreatePetInput } from '@/domain/repositories/PetRepository';

jest.mock('../remote/supabaseClient', () => ({
  supabase: {
    from: jest.fn(),
    auth: { getSession: jest.fn() },
    rpc: jest.fn(),
  },
  ExpoSecureStoreAdapter: { getItem: jest.fn() },
}));

jest.mock('../local/database', () => ({
  getDatabase: jest.fn().mockRejectedValue(new Error('SQLite unavailable in repository unit test')),
}));

describe('PetRepositorySupabase', () => {
  const repository = new PetRepositorySupabase();
  const mockFrom = supabase.from as jest.Mock;
  const ownerId = '123e4567-e89b-12d3-a456-426614174000';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects malformed pet IDs before querying Supabase', async () => {
    await expect(repository.getById('not-a-uuid')).resolves.toBeNull();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('maps a remote pet row and prefers the joined breed name', async () => {
    const row = {
      id: '223e4567-e89b-12d3-a456-426614174000',
      owner_id: ownerId,
      name: 'Milo',
      species: 'dog',
      breed_id: '323e4567-e89b-12d3-a456-426614174000',
      breed_name_custom: 'Custom breed',
      sex: null,
      is_neutered: true,
      birth_date: null,
      current_weight_kg: '12.5',
      activity_level: null,
      photo_url: null,
      notes: null,
      created_at: '2026-12-01T00:00:00.000Z',
      breeds: { name_vi: 'Chó Beagle', name_en: 'Beagle' },
    };
    const query = {
      select: jest.fn(),
      eq: jest.fn(),
      is: jest.fn(),
      single: jest.fn().mockResolvedValue({ data: row, error: null }),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.is.mockReturnValue(query);
    mockFrom.mockReturnValue(query);

    await expect(repository.getById(row.id)).resolves.toEqual(expect.objectContaining({
      id: row.id,
      ownerId,
      name: 'Milo',
      breed: 'Chó Beagle',
      breedName: 'Chó Beagle',
      sex: 'unknown',
      weightKg: 12.5,
      activityLevel: 'moderate',
    }));
    expect(query.is).toHaveBeenCalledWith('deleted_at', null);
  });

  it('creates a remote pet with the resolved owner and normalized optional fields', async () => {
    const petId = '423e4567-e89b-12d3-a456-426614174000';
    const row = {
      id: petId,
      owner_id: ownerId,
      name: 'Luna',
      species: 'cat',
      breed_id: null,
      breed_name_custom: 'Mèo Anh',
      sex: 'female',
      is_neutered: false,
      birth_date: null,
      current_weight_kg: 4.2,
      activity_level: 'moderate',
      photo_url: null,
      notes: null,
      created_at: '2026-12-01T00:00:00.000Z',
      breeds: null,
    };
    const query = {
      insert: jest.fn(),
      select: jest.fn(),
      single: jest.fn().mockResolvedValue({ data: row, error: null }),
    };
    query.insert.mockReturnValue(query);
    query.select.mockReturnValue(query);
    mockFrom.mockReturnValue(query);

    const input: CreatePetInput = {
      ownerId,
      name: 'Luna',
      species: 'cat',
      weightKg: 4.2,
      breedName: 'Mèo Anh',
      sex: 'female',
      isNeutered: false,
    };
    const result = await repository.create(input);

    expect(query.insert).toHaveBeenCalledWith(expect.objectContaining({
      owner_id: ownerId,
      name: 'Luna',
      species: 'cat',
      current_weight_kg: 4.2,
      breed_name_custom: 'Mèo Anh',
      is_neutered: false,
    }));
    expect(result.id).toBe(petId);
    expect(result.species).toBe('cat');
  });

  it('surfaces local persistence errors when both remote and local create paths fail', async () => {
    mockFrom.mockReturnValue({
      insert: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          single: jest.fn().mockResolvedValue({ data: null, error: new Error('remote unavailable') }),
        }),
      }),
    });
    const input: CreatePetInput = {
      ownerId,
      name: 'Luna',
      species: 'cat',
      weightKg: 4.2,
    };

    await expect(repository.create(input)).rejects.toThrow('SQLite unavailable in repository unit test');
  });
});
