import { PetIdentityRepository } from './PetIdentityRepository';
import { supabase } from '../remote/supabaseClient';

jest.mock('../remote/supabaseClient', () => ({
  supabase: {
    rpc: jest.fn(),
    from: jest.fn(),
  },
  requireSupabaseConfig: jest.fn(),
}));

describe('PetIdentityRepository', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('sends only explicitly selected public fields when creating a QR profile', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: 'public-token', error: null });
    const repository = new PetIdentityRepository();

    await repository.saveOwnerProfile('pet-id', {
      public_name: 'Milo',
      public_species: null,
      public_breed: null,
      public_photo_url: null,
      public_message: null,
    });

    expect(supabase.rpc).toHaveBeenCalledWith('save_pet_public_profile', {
      p_pet_id: 'pet-id',
      p_public_name: 'Milo',
      p_public_species: null,
      p_public_breed: null,
      p_public_photo_url: null,
      p_public_message: null,
    });
  });

  it('does not hide errors when saving a public profile fails', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: null, error: new Error('permission denied') });
    const repository = new PetIdentityRepository();

    await expect(repository.saveOwnerProfile('pet-id', {
      public_name: null,
      public_species: 'dog',
      public_breed: null,
      public_photo_url: null,
      public_message: null,
    })).rejects.toThrow('permission denied');
  });

  it('explains when the Pet ID migration has not been applied', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({
      data: null,
      error: { code: 'PGRST202', message: 'Could not find the function public.save_pet_public_profile' },
    });
    const repository = new PetIdentityRepository();

    await expect(repository.saveOwnerProfile('pet-id', {
      public_name: 'Milo',
      public_species: null,
      public_breed: null,
      public_photo_url: null,
      public_message: null,
    })).rejects.toThrow('20261210000010_pet_identity_and_feedback.sql');
  });

  it('fetches only the public fields for an enabled token', async () => {
    const publicProfile = {
      public_name: 'Milo',
      public_species: 'dog',
      public_breed: null,
      public_photo_url: null,
      public_message: 'Please call the finder',
    };
    const query = {
      select: jest.fn(),
      eq: jest.fn(),
      maybeSingle: jest.fn().mockResolvedValue({ data: publicProfile, error: null }),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    (supabase.from as jest.Mock).mockReturnValue(query);
    const repository = new PetIdentityRepository();

    await expect(repository.getPublicProfile('token-1')).resolves.toEqual(publicProfile);
    expect(supabase.from).toHaveBeenCalledWith('pet_public_profiles');
    expect(query.select).toHaveBeenCalledWith(
      'public_name, public_species, public_breed, public_photo_url, public_message',
    );
    expect(query.eq).toHaveBeenNthCalledWith(1, 'public_token', 'token-1');
    expect(query.eq).toHaveBeenNthCalledWith(2, 'is_enabled', true);
  });

  it('trims found-pet report fields and converts an empty contact to null', async () => {
    const repository = new PetIdentityRepository();
    (supabase.rpc as jest.Mock).mockResolvedValue({ error: null });

    await repository.reportFoundPet('token-1', '  Main Park  ', '  Found the dog  ', '  ');

    expect(supabase.rpc).toHaveBeenCalledWith('submit_pet_found_report', {
      p_public_token: 'token-1',
      p_found_location: 'Main Park',
      p_message: 'Found the dog',
      p_contact_info: null,
    });
  });

  it('disables the public profile with the pet-specific RPC', async () => {
    const repository = new PetIdentityRepository();
    (supabase.rpc as jest.Mock).mockResolvedValue({ error: null });

    await expect(repository.disableOwnerProfile('pet-1')).resolves.toBeUndefined();
    expect(supabase.rpc).toHaveBeenCalledWith('disable_pet_public_profile', { p_pet_id: 'pet-1' });
  });

  it('loads found reports only for the requested pet in newest-first order', async () => {
    const reports = [{ id: 'report-1', found_location: 'Park', created_at: '2026-12-10T10:00:00Z' }];
    const query = {
      select: jest.fn(),
      eq: jest.fn(),
      order: jest.fn().mockResolvedValue({ data: reports, error: null }),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    (supabase.from as jest.Mock).mockReturnValue(query);
    const repository = new PetIdentityRepository();

    await expect(repository.getFoundReports('pet-1')).resolves.toEqual(reports);
    expect(query.eq).toHaveBeenCalledWith('pet_id', 'pet-1');
    expect(query.order).toHaveBeenCalledWith('created_at', { ascending: false });
  });
});
