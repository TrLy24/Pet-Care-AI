import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { feedbackRepository, type FeedbackCategory, type UserFeedback } from '@/data/repositories/FeedbackRepository';
import { useAppTheme } from '@/presentation/theme';

const categories: Array<{ value: FeedbackCategory; label: string; icon: string }> = [
  { value: 'suggestion', label: 'Góp ý', icon: 'lightbulb-outline' },
  { value: 'bug', label: 'Báo lỗi', icon: 'bug-outline' },
  { value: 'review', label: 'Đánh giá', icon: 'star-outline' },
];

const statusLabels = {
  new: 'Đã tiếp nhận',
  in_progress: 'Đang xử lý',
  resolved: 'Đã hoàn tất',
};

export default function FeedbackScreen() {
  const { colors, typography: typo, spacing, radius } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [category, setCategory] = useState<FeedbackCategory>('suggestion');
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [feedback, setFeedback] = useState<UserFeedback[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadFeedback = useCallback(async () => {
    try {
      setFeedback(await feedbackRepository.getOwn());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Không thể tải phản hồi của bạn.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const fetchFeedback = async () => {
      try {
        const entries = await feedbackRepository.getOwn();
        if (active) setFeedback(entries);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Không thể tải phản hồi của bạn.');
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void fetchFeedback();
    return () => { active = false; };
  }, []);

  const submit = async () => {
    if (!title.trim() || !description.trim()) {
      setError('Hãy nhập tiêu đề và nội dung phản hồi.');
      return;
    }
    setError(null);
    setNotice(null);
    setIsSending(true);
    try {
      await feedbackRepository.submit({
        category,
        rating: category === 'review' ? rating : null,
        title: title.trim(),
        description: description.trim(),
      });
      setTitle('');
      setDescription('');
      setNotice('Cảm ơn bạn! Phản hồi đã được gửi đến đội ngũ PawCare.');
      await loadFeedback();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Không gửi được phản hồi. Vui lòng thử lại.');
    } finally {
      setIsSending(false);
    }
  };

  const card = { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.xl };
  const inputStyle = [styles.input, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }];

  return (
    <KeyboardAvoidingView style={[styles.container, { backgroundColor: colors.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm, backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Quay lại">
          <MaterialCommunityIcons name="arrow-left" size={24} color={colors.text} />
        </Pressable>
        <View style={{ marginLeft: spacing.md }}>
          <Text style={[typo.titleLarge, { color: colors.text, fontWeight: '800' }]}>Góp ý & hỗ trợ</Text>
          <Text style={[typo.bodySmall, { color: colors.textSecondary }]}>Chúng tôi luôn lắng nghe bạn</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: insets.bottom + spacing.xxl }} keyboardShouldPersistTaps="handled">
        <View style={[styles.intro, { backgroundColor: colors.primary, borderRadius: radius.xl }]}>
          <MaterialCommunityIcons name="message-alert-outline" size={25} color={colors.onPrimary} />
          <Text style={[typo.titleMedium, { color: colors.onPrimary, fontWeight: '800', marginTop: 6 }]}>Cùng PawCare tốt hơn mỗi ngày</Text>
          <Text style={[typo.bodySmall, { color: colors.onPrimary, opacity: 0.9, marginTop: 4 }]}>Báo lỗi, chia sẻ ý tưởng hoặc để lại đánh giá cho ứng dụng.</Text>
        </View>

        <View style={[styles.card, card, { padding: spacing.md, marginTop: spacing.md }]}>
          <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '800' }]}>Bạn muốn chia sẻ điều gì?</Text>
          <View style={styles.categoryRow}>
            {categories.map((item) => {
              const selected = category === item.value;
              return (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  key={item.value}
                  onPress={() => setCategory(item.value)}
                  style={[styles.categoryChip, { backgroundColor: selected ? colors.primary : colors.inputBackground, borderColor: selected ? colors.primary : colors.border }]}
                >
                  <MaterialCommunityIcons name={item.icon as 'star-outline'} size={17} color={selected ? colors.onPrimary : colors.textSecondary} />
                  <Text style={[typo.labelSmall, { color: selected ? colors.onPrimary : colors.textSecondary, fontWeight: selected ? '700' : '500' }]}>{item.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {category === 'review' && (
            <View style={styles.rating}>
              <Text style={[typo.bodySmall, { color: colors.textSecondary, marginRight: 6 }]}>Đánh giá:</Text>
              {[1, 2, 3, 4, 5].map((value) => (
                <Pressable key={value} onPress={() => setRating(value)} accessibilityRole="button" accessibilityLabel={`${value} sao`}>
                  <MaterialCommunityIcons name={value <= rating ? 'star' : 'star-outline'} size={27} color={value <= rating ? '#E6A700' : colors.textTertiary} />
                </Pressable>
              ))}
            </View>
          )}

          <TextInput
            accessibilityLabel="Tiêu đề phản hồi"
            placeholder="Tiêu đề ngắn gọn"
            placeholderTextColor={colors.textTertiary}
            value={title}
            onChangeText={setTitle}
            maxLength={120}
            style={inputStyle}
          />
          <TextInput
            accessibilityLabel="Nội dung phản hồi"
            placeholder={category === 'bug' ? 'Mô tả lỗi và thao tác gây ra lỗi...' : 'Chia sẻ chi tiết với chúng tôi...'}
            placeholderTextColor={colors.textTertiary}
            value={description}
            onChangeText={setDescription}
            maxLength={3000}
            multiline
            style={[inputStyle, { minHeight: 125, textAlignVertical: 'top' }]}
          />
          {!!error && <Text accessibilityRole="alert" style={[typo.bodySmall, { color: colors.error, marginTop: 9 }]}>{error}</Text>}
          {!!notice && <Text accessibilityRole="alert" style={[typo.bodySmall, { color: colors.success, marginTop: 9 }]}>{notice}</Text>}
          <Pressable onPress={() => void submit()} disabled={isSending} style={[styles.submitButton, { backgroundColor: colors.primary, opacity: isSending ? 0.65 : 1 }]}>
            {isSending ? <ActivityIndicator color={colors.onPrimary} /> : (
              <>
                <MaterialCommunityIcons name="send" size={18} color={colors.onPrimary} />
                <Text style={[typo.labelLarge, { color: colors.onPrimary, fontWeight: '800' }]}>Gửi phản hồi</Text>
              </>
            )}
          </Pressable>
        </View>

        <View style={[styles.card, card, { padding: spacing.md, marginTop: spacing.md }]}>
          <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '800' }]}>Phản hồi của bạn</Text>
          {isLoading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.md }} />
          ) : feedback.length ? (
            feedback.map((item, index) => (
              <View key={item.id} style={[styles.feedbackItem, { borderTopColor: colors.border, borderTopWidth: index === 0 ? 0 : 1 }]}>
                <View style={styles.feedbackTitle}>
                  <Text style={[typo.titleSmall, { color: colors.text, fontWeight: '700', flex: 1 }]}>{item.title}</Text>
                  <View style={[styles.status, { backgroundColor: item.status === 'resolved' ? colors.primaryContainer : colors.inputBackground }]}>
                    <Text style={[typo.caption, { color: item.status === 'resolved' ? colors.primary : colors.textSecondary, fontWeight: '700' }]}>{statusLabels[item.status]}</Text>
                  </View>
                </View>
                <Text style={[typo.bodySmall, { color: colors.textSecondary, marginTop: 5 }]}>{item.description}</Text>
                <Text style={[typo.caption, { color: colors.textTertiary, marginTop: 6 }]}>{new Date(item.created_at).toLocaleDateString('vi-VN')}</Text>
              </View>
            ))
          ) : (
            <Text style={[typo.bodySmall, { color: colors.textSecondary, marginTop: 7 }]}>Bạn chưa gửi phản hồi nào.</Text>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: 1 },
  intro: { padding: 18 },
  card: { borderWidth: 1 },
  categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 13 },
  categoryChip: { minHeight: 39, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderWidth: 1, borderRadius: 20 },
  rating: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 12, marginTop: 11, fontSize: 14 },
  submitButton: { minHeight: 50, borderRadius: 14, marginTop: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  feedbackItem: { paddingTop: 13, paddingBottom: 5, marginTop: 10 },
  feedbackTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  status: { borderRadius: 14, paddingHorizontal: 9, paddingVertical: 5 },
});
