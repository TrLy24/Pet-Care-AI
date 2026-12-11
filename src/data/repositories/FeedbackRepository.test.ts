import { FeedbackRepository } from './FeedbackRepository';
import { supabase } from '../remote/supabaseClient';
import { useAuthStore } from '@/presentation/stores/useAuthStore';

jest.mock('../remote/supabaseClient', () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn(),
  },
}));

jest.mock('@/presentation/stores/useAuthStore', () => ({
  useAuthStore: { getState: jest.fn() },
}));

describe('FeedbackRepository', () => {
  const repository = new FeedbackRepository();
  const mockFrom = supabase.from as jest.Mock;
  const mockRpc = supabase.rpc as jest.Mock;
  const mockGetState = useAuthStore.getState as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('requires an authenticated user before submitting feedback', async () => {
    mockGetState.mockReturnValue({ user: null });

    await expect(repository.submit({
      category: 'bug',
      rating: null,
      title: 'Bug',
      description: 'Details',
    })).rejects.toThrow('Vui lòng đăng nhập để gửi phản hồi.');

    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('stores the signed-in user and trimmed feedback fields', async () => {
    mockGetState.mockReturnValue({ user: { id: 'owner-1', role: 'owner' } });
    const insert = jest.fn().mockResolvedValue({ error: null });
    mockFrom.mockReturnValue({ insert });

    await repository.submit({
      category: 'review',
      rating: 5,
      title: '  Great app  ',
      description: '  Helpful features  ',
    });

    expect(mockFrom).toHaveBeenCalledWith('user_feedback');
    expect(insert).toHaveBeenCalledWith({
      user_id: 'owner-1',
      category: 'review',
      rating: 5,
      title: 'Great app',
      description: 'Helpful features',
    });
  });

  it('surfaces database errors when submitting feedback', async () => {
    mockGetState.mockReturnValue({ user: { id: 'owner-1', role: 'owner' } });
    const error = new Error('insert rejected');
    mockFrom.mockReturnValue({ insert: jest.fn().mockResolvedValue({ error }) });

    await expect(repository.submit({
      category: 'suggestion',
      rating: null,
      title: 'Idea',
      description: 'Details',
    })).rejects.toBe(error);
  });

  it('denies non-admin access to the full feedback queue and status updates', async () => {
    mockGetState.mockReturnValue({ user: { id: 'owner-1', role: 'owner' } });

    await expect(repository.getAllForAdmin()).rejects.toThrow('Chỉ quản trị viên mới được xem phản hồi.');
    await expect(repository.updateStatus('feedback-1', 'resolved'))
      .rejects.toThrow('Chỉ quản trị viên mới được cập nhật phản hồi.');
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('loads the admin queue in newest-first order', async () => {
    const rows = [{ id: 'feedback-1', status: 'new' }];
    const query = {
      select: jest.fn(),
      order: jest.fn().mockResolvedValue({ data: rows, error: null }),
    };
    query.select.mockReturnValue(query);
    mockGetState.mockReturnValue({ user: { id: 'admin-1', role: 'admin' } });
    mockFrom.mockReturnValue(query);

    await expect(repository.getAllForAdmin()).resolves.toEqual(rows);
    expect(query.order).toHaveBeenCalledWith('created_at', { ascending: false });
  });

  it('updates status through the admin-only RPC and surfaces RPC errors', async () => {
    mockGetState.mockReturnValue({ user: { id: 'admin-1', role: 'admin' } });
    mockRpc.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: new Error('rpc failed') });

    await expect(repository.updateStatus('feedback-1', 'in_progress')).resolves.toBeUndefined();
    expect(mockRpc).toHaveBeenNthCalledWith(1, 'admin_set_feedback_status', {
      p_feedback_id: 'feedback-1',
      p_status: 'in_progress',
    });
    await expect(repository.updateStatus('feedback-1', 'resolved')).rejects.toThrow('rpc failed');
  });

  it('scopes a user history query to the authenticated user and returns an empty list when signed out', async () => {
    const rows = [{ id: 'feedback-1', user_id: 'owner-1' }];
    const query = {
      select: jest.fn(),
      eq: jest.fn(),
      order: jest.fn().mockResolvedValue({ data: rows, error: null }),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    mockGetState.mockReturnValue({ user: { id: 'owner-1', role: 'owner' } });
    mockFrom.mockReturnValue(query);

    await expect(repository.getOwn()).resolves.toEqual(rows);
    expect(query.eq).toHaveBeenCalledWith('user_id', 'owner-1');

    mockGetState.mockReturnValue({ user: null });
    await expect(repository.getOwn()).resolves.toEqual([]);
    expect(mockFrom).toHaveBeenCalledTimes(1);
  });
});
