import { supabase } from '@/data/remote/supabaseClient';

export type HealthLogType = 'symptom' | 'checkup' | 'medication' | 'note' | 'meal';

export interface HealthLog {
  id: string;
  type: HealthLogType;
  title: string;
  description: string | null;
  logged_at: string;
}

export class HealthDiaryRepositorySupabase {
  async getByPetId(petId: string): Promise<HealthLog[]> {
    const { data, error } = await supabase
      .from('health_logs')
      .select('id, type, title, description, logged_at')
      .eq('pet_id', petId)
      .is('deleted_at', null)
      .order('logged_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as HealthLog[];
  }

  async add(petId: string, type: HealthLogType, title: string, description: string): Promise<void> {
    const { error } = await supabase.from('health_logs').insert({
      pet_id: petId,
      type,
      title: title.trim(),
      description: description.trim() || null,
    });

    if (error) throw error;
  }
}

export const healthDiaryRepository = new HealthDiaryRepositorySupabase();
