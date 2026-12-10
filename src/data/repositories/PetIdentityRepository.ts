import { supabase, requireSupabaseConfig } from '@/data/remote/supabaseClient';
import { mapSupabaseError } from '@/data/remote/supabaseErrors';

export interface PetPublicProfile {
  public_token: string;
  is_enabled: boolean;
  public_name: string | null;
  public_species: 'dog' | 'cat' | null;
  public_breed: string | null;
  public_photo_url: string | null;
  public_message: string | null;
}

export interface PetFoundReport {
  id: string;
  found_location: string;
  message: string;
  contact_info: string | null;
  created_at: string;
}

export interface PublicPetDetails {
  public_name: string | null;
  public_species: 'dog' | 'cat' | null;
  public_breed: string | null;
  public_photo_url: string | null;
  public_message: string | null;
}

export class PetIdentityRepository {
  async getOwnerProfile(petId: string): Promise<PetPublicProfile | null> {
    requireSupabaseConfig();
    try {
      const { data, error } = await supabase.rpc('get_pet_public_profile', { p_pet_id: petId });
      if (error) throw error;
      return Array.isArray(data) ? (data[0] as PetPublicProfile | undefined) ?? null : null;
    } catch (error) {
      throw new Error(mapSupabaseError(error));
    }
  }

  async saveOwnerProfile(
    petId: string,
    details: Omit<PetPublicProfile, 'public_token' | 'is_enabled'>,
  ): Promise<string> {
    requireSupabaseConfig();
    try {
      const { data, error } = await supabase.rpc('save_pet_public_profile', {
        p_pet_id: petId,
        p_public_name: details.public_name,
        p_public_species: details.public_species,
        p_public_breed: details.public_breed,
        p_public_photo_url: details.public_photo_url,
        p_public_message: details.public_message,
      });
      if (error) throw error;
      if (typeof data !== 'string') throw new Error('Không nhận được mã QR từ máy chủ.');
      return data;
    } catch (error) {
      throw new Error(mapSupabaseError(error));
    }
  }

  async disableOwnerProfile(petId: string): Promise<void> {
    requireSupabaseConfig();
    const { error } = await supabase.rpc('disable_pet_public_profile', { p_pet_id: petId });
    if (error) throw new Error(mapSupabaseError(error));
  }

  async getPublicProfile(token: string): Promise<PublicPetDetails | null> {
    requireSupabaseConfig();
    const { data, error } = await supabase
      .from('pet_public_profiles')
      .select('public_name, public_species, public_breed, public_photo_url, public_message')
      .eq('public_token', token)
      .eq('is_enabled', true)
      .maybeSingle();

    if (error) throw new Error(mapSupabaseError(error));
    return data as PublicPetDetails | null;
  }

  async reportFoundPet(
    token: string,
    location: string,
    message: string,
    contactInfo: string,
  ): Promise<void> {
    requireSupabaseConfig();
    const { error } = await supabase.rpc('submit_pet_found_report', {
      p_public_token: token,
      p_found_location: location.trim(),
      p_message: message.trim(),
      p_contact_info: contactInfo.trim() || null,
    });
    if (error) throw new Error(mapSupabaseError(error));
  }

  async getFoundReports(petId: string): Promise<PetFoundReport[]> {
    requireSupabaseConfig();
    const { data, error } = await supabase
      .from('pet_found_reports')
      .select('id, found_location, message, contact_info, created_at')
      .eq('pet_id', petId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(mapSupabaseError(error));
    return data ?? [];
  }
}

export const petIdentityRepository = new PetIdentityRepository();
