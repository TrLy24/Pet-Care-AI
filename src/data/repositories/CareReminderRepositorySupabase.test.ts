import { CareReminderRepositorySupabase } from './CareReminderRepositorySupabase';
import { supabase } from '../remote/supabaseClient';

jest.mock('../remote/supabaseClient', () => ({
  supabase: {
    from: jest.fn(),
    auth: { getSession: jest.fn() },
    ExpoSecureStoreAdapter: { getItem: jest.fn() },
  },
  ExpoSecureStoreAdapter: { getItem: jest.fn() },
}));

jest.mock('../local/database', () => ({
  getDatabase: jest.fn().mockRejectedValue(new Error('SQLite unavailable in repository unit test')),
}));

describe('CareReminderRepositorySupabase', () => {
  const repository = new CareReminderRepositorySupabase();
  const mockFrom = supabase.from as jest.Mock;
  const mockGetSession = supabase.auth.getSession as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'owner-1' } } } });
  });

  it('maps reminders for the selected pet and date in ascending time order', async () => {
    const row = {
      id: 'reminder-1',
      pet_id: 'pet-1',
      owner_id: 'owner-1',
      kind: 'custom',
      title: 'Drink water',
      remind_at: '2026-12-10T08:30:00.000Z',
      is_done: true,
      created_at: '2026-12-01T00:00:00.000Z',
    };
    const query = {
      select: jest.fn(),
      eq: jest.fn(),
      is: jest.fn(),
      order: jest.fn().mockResolvedValue({ data: [row], error: null }),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.is.mockReturnValue(query);
    mockFrom.mockReturnValue(query);

    const results = await repository.getByPetIdAndDate('pet-1', '2026-12-10');

    expect(results).toHaveLength(1);
    expect(results[0]).toEqual(expect.objectContaining({
      id: 'reminder-1',
      petId: 'pet-1',
      ownerId: 'owner-1',
      title: 'Drink water',
      date: '2026-12-10',
      isDone: true,
    }));
    expect(query.eq).toHaveBeenCalledWith('pet_id', 'pet-1');
    expect(query.is).toHaveBeenCalledWith('deleted_at', null);
    expect(query.order).toHaveBeenCalledWith('remind_at', { ascending: true });
  });

  it('stores the authenticated owner and persists a valid reminder', async () => {
    const row = {
      id: 'reminder-2',
      pet_id: 'pet-1',
      owner_id: 'owner-1',
      title: 'Vet check',
      is_done: false,
      created_at: '2026-12-10T00:00:00.000Z',
    };
    const query = {
      insert: jest.fn(),
      select: jest.fn(),
      single: jest.fn().mockResolvedValue({ data: row, error: null }),
    };
    query.insert.mockReturnValue(query);
    query.select.mockReturnValue(query);
    mockFrom.mockReturnValue(query);

    const result = await repository.create({
      petId: 'pet-1',
      ownerId: 'different-owner',
      title: 'Vet check',
      time: '09:15',
      category: 'other',
      icon: 'clock',
      isDone: false,
      date: '2026-12-10',
    });

    expect(query.insert).toHaveBeenCalledWith(expect.objectContaining({
      pet_id: 'pet-1',
      owner_id: 'owner-1',
      kind: 'custom',
      title: 'Vet check',
      is_done: false,
    }));
    expect(result.ownerId).toBe('owner-1');
  });

  it('maps the configured schedule category to the allowed backend kind', async () => {
    const query = {
      insert: jest.fn(),
      select: jest.fn(),
      single: jest.fn().mockResolvedValue({
        data: {
          id: 'reminder-3',
          pet_id: 'pet-1',
          owner_id: 'owner-1',
          title: 'Medication',
          is_done: false,
          created_at: '2026-12-10T00:00:00.000Z',
        },
        error: null,
      }),
    };
    query.insert.mockReturnValue(query);
    query.select.mockReturnValue(query);
    mockFrom.mockReturnValue(query);

    await repository.create({
      petId: 'pet-1',
      ownerId: 'owner-1',
      title: 'Medication',
      time: '10:00',
      category: 'other',
      icon: 'pill',
      isDone: false,
      date: '2026-12-10',
    });

    expect(query.insert).toHaveBeenCalledWith(expect.objectContaining({ kind: 'custom' }));
  });

  it('updates completion and soft-deletes reminder records by ID', async () => {
    const query = {
      update: jest.fn(),
      eq: jest.fn().mockResolvedValue({ error: null }),
    };
    query.update.mockReturnValue(query);
    mockFrom.mockReturnValue(query);

    await repository.updateDone('123e4567-e89b-12d3-a456-426614174000', true);
    expect(mockFrom).toHaveBeenCalledWith('reminders');
    expect(query.update).toHaveBeenCalledWith({ is_done: true });
    expect(query.eq).toHaveBeenCalledWith('id', '123e4567-e89b-12d3-a456-426614174000');

    query.update.mockClear();
    await repository.delete('123e4567-e89b-12d3-a456-426614174000');
    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({ deleted_at: expect.any(String) }));
  });
});
