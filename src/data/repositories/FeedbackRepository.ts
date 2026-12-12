import { supabase } from '@/data/remote/supabaseClient';
import { useAuthStore } from '@/presentation/stores/useAuthStore';

export type FeedbackCategory = 'suggestion' | 'bug' | 'review';
export type FeedbackStatus = 'new' | 'in_progress' | 'resolved';

export interface UserFeedback {
  id: string;
  user_id: string;
  category: FeedbackCategory;
  rating: number | null;
  title: string;
  description: string;
  status: FeedbackStatus;
  created_at: string;
}

export class FeedbackRepository {
  async submit(input: {
    category: FeedbackCategory;
    rating: number | null;
    title: string;
    description: string;
  }): Promise<void> {
    const user = useAuthStore.getState().user;
    if (!user) throw new Error('Vui lòng đăng nhập để gửi phản hồi.');

    const { error } = await supabase.from('user_feedback').insert({
      user_id: user.id,
      ...input,
      title: input.title.trim(),
      description: input.description.trim(),
    });
    if (error) throw error;
  }

  async getAllForAdmin(): Promise<UserFeedback[]> {
    if (useAuthStore.getState().user?.role !== 'admin') {
      throw new Error('Chỉ quản trị viên mới được xem phản hồi.');
    }

    const { data, error } = await supabase
      .from('user_feedback')
      .select('id, user_id, category, rating, title, description, status, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as UserFeedback[];
  }

  async updateStatus(id: string, status: FeedbackStatus): Promise<void> {
    if (useAuthStore.getState().user?.role !== 'admin') {
      throw new Error('Chỉ quản trị viên mới được cập nhật phản hồi.');
    }

    const { error } = await supabase.rpc('admin_set_feedback_status', {
      p_feedback_id: id,
      p_status: status,
    });
    if (error) throw error;
  }

  async getOwn(): Promise<UserFeedback[]> {
    const user = useAuthStore.getState().user;
    if (!user) return [];

    const { data, error } = await supabase
      .from('user_feedback')
      .select('id, user_id, category, rating, title, description, status, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as UserFeedback[];
  }
}

export const feedbackRepository = new FeedbackRepository();
