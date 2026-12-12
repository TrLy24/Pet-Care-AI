import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/presentation/theme';

/**
 * Màn hình trung gian khi nhận deep link `petcareai://auth/callback`
 * từ Google OAuth / Supabase Auth để tránh lỗi unmatched route hoặc nháy màn hình.
 */
export default function AuthCallbackScreen() {
  const { colors, typography: typo } = useAppTheme();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={[typo.bodyMedium, { color: colors.textSecondary, marginTop: 16 }]}>
        Đang hoàn tất đăng nhập...
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
});
