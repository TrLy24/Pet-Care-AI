import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { feedbackRepository, type FeedbackStatus, type UserFeedback } from '@/data/repositories/FeedbackRepository';
import { useAuthStore } from '@/presentation/stores/useAuthStore';
import { useAppTheme } from '@/presentation/theme';

const categories = {
  suggestion: { label: 'Góp ý', icon: 'lightbulb-outline' },
  bug: { label: 'Báo lỗi', icon: 'bug-outline' },
  review: { label: 'Đánh giá', icon: 'star-outline' },
};

const statusLabels: Record<FeedbackStatus, string> = {
  new: 'Mới',
  in_progress: 'Đang xử lý',
  resolved: 'Đã giải quyết',
};

const nextStatus: Record<FeedbackStatus, FeedbackStatus> = {
  new: 'in_progress',
  in_progress: 'resolved',
  resolved: 'new',
};

export default function AdminFeedbackScreen() {
  const { colors, typography: typo, spacing, radius } = useAppTheme();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const [items, setItems] = useState<UserFeedback[]>([]);
  const [filter, setFilter] = useState<FeedbackStatus | 'all'>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (user?.role !== 'admin') {
      return;
    }
    try {
      setItems(await feedbackRepository.getAllForAdmin());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Không thể tải phản hồi.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [user?.role]);

  useEffect(() => {
    let active = true;
    if (user?.role !== 'admin') return () => { active = false; };

    const fetchFeedback = async () => {
      try {
        const feedback = await feedbackRepository.getAllForAdmin();
        if (active) setItems(feedback);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Không thể tải phản hồi.');
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void fetchFeedback();
    return () => { active = false; };
  }, [user?.role]);

  const filtered = useMemo(() => filter === 'all' ? items : items.filter((item) => item.status === filter), [items, filter]);

  const changeStatus = async (item: UserFeedback) => {
    const status = nextStatus[item.status];
    setSavingId(item.id);
    setError(null);
    try {
      await feedbackRepository.updateStatus(item.id, status);
      setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, status } : entry));
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Không thể cập nhật trạng thái.');
    } finally {
      setSavingId(null);
    }
  };

  if (user?.role !== 'admin') {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <MaterialCommunityIcons name="shield-lock-outline" size={44} color={colors.error} />
        <Text style={[typo.titleLarge, { color: colors.text, fontWeight: '800', marginTop: 12 }]}>Không có quyền truy cập</Text>
        <Pressable onPress={() => router.replace('/')} style={{ padding: 14 }}>
          <Text style={[typo.labelLarge, { color: colors.primary, fontWeight: '700' }]}>Về trang chủ</Text>
        </Pressable>
      </View>
    );
  }

  const card = { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.xl };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm, backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Quay lại">
          <MaterialCommunityIcons name="arrow-left" size={24} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1, marginLeft: spacing.md }}>
          <Text style={[typo.titleLarge, { color: colors.text, fontWeight: '800' }]}>Quản lý phản hồi</Text>
          <Text style={[typo.bodySmall, { color: colors.textSecondary }]}>{items.length} ý kiến từ người dùng</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tải lại"
          onPress={() => { setError(null); setIsRefreshing(true); void load(); }}
          style={[styles.refresh, { backgroundColor: colors.primaryContainer }]}
        >
          <MaterialCommunityIcons name="refresh" size={19} color={colors.primary} />
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: spacing.md, paddingBottom: insets.bottom + spacing.xxl }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={() => { setError(null); setIsRefreshing(true); void load(); }} tintColor={colors.primary} />}
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 10 }}>
          {([
            ['all', `Tất cả (${items.length})`],
            ['new', `Mới (${items.filter((item) => item.status === 'new').length})`],
            ['in_progress', 'Đang xử lý'],
            ['resolved', 'Đã giải quyết'],
          ] as Array<[FeedbackStatus | 'all', string]>).map(([value, label]) => {
            const active = filter === value;
            return (
              <Pressable key={value} onPress={() => setFilter(value)} style={[styles.filterChip, { backgroundColor: active ? colors.primary : colors.surface, borderColor: active ? colors.primary : colors.border }]}>
                <Text style={[typo.labelSmall, { color: active ? colors.onPrimary : colors.textSecondary, fontWeight: active ? '700' : '500' }]}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {isLoading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 50 }} />
        ) : error && items.length === 0 ? (
          <Text accessibilityRole="alert" style={[typo.bodyMedium, { color: colors.error, marginTop: spacing.md }]}>{error}</Text>
        ) : filtered.length ? (
          filtered.map((item) => {
            const category = categories[item.category];
            const next = nextStatus[item.status];
            return (
              <View key={item.id} style={[styles.feedbackCard, card]}>
                <View style={styles.cardMeta}>
                  <View style={[styles.categoryIcon, { backgroundColor: colors.primaryContainer }]}>
                    <MaterialCommunityIcons name={category.icon as 'bug-outline'} size={17} color={colors.primary} />
                  </View>
                  <Text style={[typo.labelSmall, { color: colors.textSecondary, fontWeight: '700' }]}>{category.label}</Text>
                  <View style={{ flex: 1 }} />
                  <View style={[styles.statusBadge, { backgroundColor: item.status === 'resolved' ? colors.primaryContainer : item.status === 'in_progress' ? '#FEF3C7' : colors.inputBackground }]}>
                    <Text style={[typo.caption, { color: item.status === 'resolved' ? colors.primary : item.status === 'in_progress' ? colors.warning : colors.textSecondary, fontWeight: '700' }]}>{statusLabels[item.status]}</Text>
                  </View>
                </View>
                <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '800', marginTop: 11 }]}>{item.title}</Text>
                {item.rating !== null && <Text style={[typo.caption, { color: '#B77900', marginTop: 4 }]}>{'★'.repeat(item.rating)}{'☆'.repeat(5 - item.rating)}</Text>}
                <Text style={[typo.bodySmall, { color: colors.textSecondary, lineHeight: 20, marginTop: 7 }]}>{item.description}</Text>
                <View style={[styles.cardFooter, { borderTopColor: colors.border }]}>
                  <View>
                    <Text style={[typo.caption, { color: colors.textTertiary }]}>Người gửi: {item.user_id.slice(0, 8)}…</Text>
                    <Text style={[typo.caption, { color: colors.textTertiary, marginTop: 2 }]}>{new Date(item.created_at).toLocaleString('vi-VN')}</Text>
                  </View>
                  <Pressable
                    disabled={savingId === item.id}
                    onPress={() => void changeStatus(item)}
                    style={[styles.statusButton, { backgroundColor: colors.primary, opacity: savingId === item.id ? 0.6 : 1 }]}
                  >
                    {savingId === item.id ? <ActivityIndicator size="small" color={colors.onPrimary} /> : (
                      <Text style={[typo.labelSmall, { color: colors.onPrimary, fontWeight: '700' }]}>
                        {next === 'in_progress' ? 'Bắt đầu xử lý' : next === 'resolved' ? 'Đánh dấu xong' : 'Mở lại'}
                      </Text>
                    )}
                  </Pressable>
                </View>
              </View>
            );
          })
        ) : (
          <View style={[styles.empty, card]}>
            <MaterialCommunityIcons name="inbox-outline" size={36} color={colors.textTertiary} />
            <Text style={[typo.bodyMedium, { color: colors.textSecondary, marginTop: 8 }]}>Chưa có phản hồi trong mục này.</Text>
          </View>
        )}
        {!!error && items.length > 0 && <Text accessibilityRole="alert" style={[typo.bodySmall, { color: colors.error, marginTop: 10 }]}>{error}</Text>}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: 1 },
  refresh: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  filterChip: { minHeight: 38, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 13, borderRadius: 20, borderWidth: 1 },
  feedbackCard: { borderWidth: 1, borderRadius: 18, padding: 15, marginTop: 10 },
  cardMeta: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  categoryIcon: { width: 31, height: 31, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  statusBadge: { borderRadius: 16, paddingHorizontal: 9, paddingVertical: 5 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderTopWidth: 1, marginTop: 13, paddingTop: 11 },
  statusButton: { minHeight: 38, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12 },
  empty: { alignItems: 'center', padding: 28, borderWidth: 1, marginTop: 10 },
});
