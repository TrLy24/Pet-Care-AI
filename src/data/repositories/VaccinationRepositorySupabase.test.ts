import { VaccinationRepositorySupabase } from './VaccinationRepositorySupabase';
import { supabase } from '../remote/supabaseClient';

jest.mock('../remote/supabaseClient', () => ({
  supabase: { from: jest.fn() },
}));

jest.mock('../local/database', () => ({
  getDatabase: jest.fn().mockRejectedValue(new Error('SQLite unavailable in repository unit test')),
}));

describe('VaccinationRepositorySupabase', () => {
  const repository = new VaccinationRepositorySupabase();
  const mockFrom = supabase.from as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('maps planned status, dose number, and note metadata from stored rows', async () => {
    const row = {
      id: 'vaccination-1',
      pet_id: 'pet-1',
      type: 'vaccine',
      name: 'Rabies',
      administered_at: '2026-01-02T00:00:00.000Z',
      next_due_at: '2027-01-02T00:00:00.000Z',
      note: '[STATUS:planned;DOSE:2]  booster appointment  ',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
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

    await expect(repository.getByPetId('pet-1')).resolves.toEqual([
      expect.objectContaining({
        id: 'vaccination-1',
        petId: 'pet-1',
        status: 'planned',
        doseNumber: 2,
        administeredAt: '2026-01-02',
        nextDueAt: '2027-01-02',
        note: 'booster appointment',
      }),
    ]);
    expect(query.eq).toHaveBeenCalledWith('pet_id', 'pet-1');
    expect(query.is).toHaveBeenCalledWith('deleted_at', null);
    expect(query.order).toHaveBeenCalledWith('administered_at', { ascending: false });
  });

  it('does not query Supabase for upcoming alerts when no pet IDs are supplied', async () => {
    await expect(repository.getUpcomingAlerts([])).resolves.toEqual([]);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('encodes planned status, dose, and trimmed note when creating a record', async () => {
    const row = {
      id: 'vaccination-2',
      pet_id: 'pet-1',
      type: 'deworming',
      name: 'Deworming',
      administered_at: '2026-12-01T00:00:00.000Z',
      next_due_at: '2027-01-01T00:00:00.000Z',
      vet_clinic: 'Clinic',
      note: '[STATUS:planned;DOSE:3] Follow-up',
      created_at: '2026-12-01T00:00:00.000Z',
      updated_at: '2026-12-01T00:00:00.000Z',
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
      type: 'deworming',
      name: '  Deworming  ',
      status: 'planned',
      doseNumber: 3,
      administeredAt: '2026-12-01',
      nextDueAt: '2027-01-01',
      vetClinic: '  Clinic  ',
      note: '  Follow-up  ',
    });

    expect(query.insert).toHaveBeenCalledWith(expect.objectContaining({
      pet_id: 'pet-1',
      name: 'Deworming',
      vet_clinic: 'Clinic',
      note: '[STATUS:planned;DOSE:3] Follow-up',
    }));
    expect(result).toEqual(expect.objectContaining({ status: 'planned', doseNumber: 3, note: 'Follow-up' }));
  });

  it('encodes status and dose metadata when updating a record', async () => {
    const row = {
      id: 'vaccination-1',
      pet_id: 'pet-1',
      type: 'vaccine',
      name: 'Rabies',
      administered_at: '2026-01-02T00:00:00.000Z',
      next_due_at: null,
      note: '[STATUS:completed;DOSE:2] Updated note',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-02T00:00:00.000Z',
    };
    const query = {
      update: jest.fn(),
      eq: jest.fn(),
      select: jest.fn(),
      single: jest.fn().mockResolvedValue({ data: row, error: null }),
    };
    query.update.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.select.mockReturnValue(query);
    mockFrom.mockReturnValue(query);

    await repository.update({
      id: 'vaccination-1',
      status: 'completed',
      doseNumber: 2,
      note: ' Updated note ',
    });

    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({
      note: '[STATUS:completed;DOSE:2] Updated note',
    }));
  });

  it('soft-deletes the server row rather than issuing a hard delete', async () => {
    const query = {
      update: jest.fn(),
      eq: jest.fn().mockResolvedValue({ error: null }),
    };
    query.update.mockReturnValue(query);
    mockFrom.mockReturnValue(query);

    await expect(repository.delete('vaccination-1')).resolves.toBeUndefined();
    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({
      deleted_at: expect.any(String),
    }));
    expect(query.eq).toHaveBeenCalledWith('id', 'vaccination-1');
  });
});
