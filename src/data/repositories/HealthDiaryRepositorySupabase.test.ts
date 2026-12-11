import { HealthDiaryRepositorySupabase } from './HealthDiaryRepositorySupabase';
import { supabase } from '../remote/supabaseClient';

jest.mock('../remote/supabaseClient', () => ({
  supabase: { from: jest.fn() },
}));

describe('HealthDiaryRepositorySupabase', () => {
  const repository = new HealthDiaryRepositorySupabase();
  const mockFrom = supabase.from as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('loads only non-deleted health logs for the selected pet, newest first', async () => {
    const logs = [{ id: 'log-1', pet_id: 'pet-1', type: 'symptom', title: 'Cough' }];
    const query = {
      select: jest.fn(),
      eq: jest.fn(),
      is: jest.fn(),
      order: jest.fn().mockResolvedValue({ data: logs, error: null }),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.is.mockReturnValue(query);
    mockFrom.mockReturnValue(query);

    await expect(repository.getByPetId('pet-1')).resolves.toEqual(logs);
    expect(mockFrom).toHaveBeenCalledWith('health_logs');
    expect(query.eq).toHaveBeenCalledWith('pet_id', 'pet-1');
    expect(query.is).toHaveBeenCalledWith('deleted_at', null);
    expect(query.order).toHaveBeenCalledWith('logged_at', { ascending: false });
  });

  it('returns an empty list when the pet has no health logs', async () => {
    const query = {
      select: jest.fn(),
      eq: jest.fn(),
      is: jest.fn(),
      order: jest.fn().mockResolvedValue({ data: null, error: null }),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.is.mockReturnValue(query);
    mockFrom.mockReturnValue(query);

    await expect(repository.getByPetId('pet-empty')).resolves.toEqual([]);
  });

  it('surfaces load errors instead of returning a success-shaped empty result', async () => {
    const error = new Error('database unavailable');
    const query = {
      select: jest.fn(),
      eq: jest.fn(),
      is: jest.fn(),
      order: jest.fn().mockResolvedValue({ data: null, error }),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.is.mockReturnValue(query);
    mockFrom.mockReturnValue(query);

    await expect(repository.getByPetId('pet-1')).rejects.toBe(error);
  });

  it('trims log text and stores an empty description as null', async () => {
    const insert = jest.fn().mockResolvedValue({ error: null });
    mockFrom.mockReturnValue({ insert });

    await repository.add('pet-1', 'checkup', '  Vet visit  ', '   ');

    expect(mockFrom).toHaveBeenCalledWith('health_logs');
    expect(insert).toHaveBeenCalledWith({
      pet_id: 'pet-1',
      type: 'checkup',
      title: 'Vet visit',
      description: null,
    });
  });

  it('surfaces insert failures', async () => {
    const error = new Error('insert failed');
    mockFrom.mockReturnValue({ insert: jest.fn().mockResolvedValue({ error }) });

    await expect(repository.add('pet-1', 'note', 'Note', 'Details')).rejects.toBe(error);
  });
});
