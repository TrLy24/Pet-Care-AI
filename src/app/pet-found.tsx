import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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

import { petIdentityRepository, type PublicPetDetails } from '@/data/repositories/PetIdentityRepository';
import { useAppTheme } from '@/presentation/theme';

export default function PetFoundScreen() {
  const { colors, typography: typo, spacing, radius } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [pet, setPet] = useState<PublicPetDetails | null>(null);
  const [location, setLocation] = useState('');
  const [message, setMessage] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let active = true;
    const loadPet = async () => {
      if (!token) {
        setIsLoading(false);
        setError('Liên kết mã định danh không hợp lệ.');
        return;
      }
      try {
        const result = await petIdentityRepository.getPublicProfile(token);
        if (active) {
          setPet(result);
          if (!result) setError('Mã định danh này không còn hoạt động.');
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Không thể tải thông tin thú cưng.');
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void loadPet();
    return () => {
      active = false;
    };
  }, [token]);

  const submit = async () => {
    if (!token) return;
    if (!location.trim() || !message.trim()) {
      setError('Vui lòng nhập vị trí tìm thấy và lời nhắn.');
      return;
    }
    setIsSending(true);
    setError(null);
    try {
      await petIdentityRepository.reportFoundPet(token, location, message, contactInfo);
      setSent(true);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'Không gửi được tin báo. Vui lòng thử lại.');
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
        <Text style={[typo.titleLarge, { color: colors.text, fontWeight: '800', marginLeft: spacing.md }]}>Đã tìm thấy bé?</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: insets.bottom + spacing.xxl }} keyboardShouldPersistTaps="handled">
        {isLoading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 70 }} />
        ) : !pet ? (
          <View style={[styles.card, card, { padding: spacing.lg, alignItems: 'center' }]}>
            <MaterialCommunityIcons name="alert-circle-outline" size={42} color={colors.warning} />
            <Text style={[typo.titleMedium, { color: colors.text, marginTop: spacing.sm }]}>Không tìm thấy mã định danh</Text>
            <Text style={[typo.bodySmall, { color: colors.textSecondary, textAlign: 'center', marginTop: 5 }]}>
              {error || 'Mã QR có thể đã bị tắt. Hãy liên hệ nơi bạn tìm thấy mã.'}
            </Text>
          </View>
        ) : sent ? (
          <View style={[styles.card, card, { padding: spacing.lg, alignItems: 'center' }]}>
            <View style={[styles.successIcon, { backgroundColor: colors.primaryContainer }]}>
              <MaterialCommunityIcons name="check" size={34} color={colors.primary} />
            </View>
            <Text style={[typo.headlineSmall, { color: colors.text, fontWeight: '800', marginTop: spacing.md, textAlign: 'center' }]}>Đã gửi tin báo</Text>
            <Text style={[typo.bodyMedium, { color: colors.textSecondary, textAlign: 'center', marginTop: 7, lineHeight: 22 }]}>
              Chủ nuôi của {pet.public_name || 'bé'} sẽ thấy vị trí và lời nhắn của bạn. Cảm ơn bạn đã giúp bé!
            </Text>
          </View>
        ) : (
          <>
            <View style={[styles.hero, { backgroundColor: colors.primary, borderRadius: radius.xl }]}>
              <MaterialCommunityIcons name="heart-pulse" size={25} color={colors.onPrimary} />
              <Text style={[typo.titleLarge, { color: colors.onPrimary, fontWeight: '800', marginTop: 7 }]}>Cảm ơn bạn đã giúp đỡ!</Text>
              <Text style={[typo.bodySmall, { color: colors.onPrimary, opacity: 0.9, marginTop: 3 }]}>Tin báo sẽ được gửi riêng cho chủ nuôi.</Text>
            </View>

            <View style={[styles.card, card, { padding: spacing.md, marginTop: spacing.md }]}>
              <View style={styles.petRow}>
                {pet.public_photo_url ? (
                  <Image source={{ uri: pet.public_photo_url }} style={styles.petPhoto} />
                ) : (
                  <View style={[styles.petPhoto, { backgroundColor: colors.primaryContainer, alignItems: 'center', justifyContent: 'center' }]}>
                    <MaterialCommunityIcons name={pet.public_species === 'cat' ? 'cat' : 'dog'} size={28} color={colors.primary} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={[typo.titleLarge, { color: colors.text, fontWeight: '800' }]}>{pet.public_name || 'Thú cưng thất lạc'}</Text>
                  {!!(pet.public_species || pet.public_breed) && (
                    <Text style={[typo.bodySmall, { color: colors.textSecondary, marginTop: 3 }]}>
                      {[pet.public_species === 'dog' ? 'Chó' : pet.public_species === 'cat' ? 'Mèo' : null, pet.public_breed].filter(Boolean).join(' · ')}
                    </Text>
                  )}
                </View>
              </View>
              {!!pet.public_message && (
                <View style={[styles.ownerMessage, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
                  <MaterialCommunityIcons name="message-text-outline" size={18} color={colors.primary} />
                  <Text style={[typo.bodySmall, { color: colors.text, flex: 1, marginLeft: 8 }]}>{pet.public_message}</Text>
                </View>
              )}
            </View>

            <View style={[styles.card, card, { padding: spacing.md, marginTop: spacing.md }]}>
              <Text style={[typo.titleMedium, { color: colors.text, fontWeight: '800' }]}>Báo tin cho chủ nuôi</Text>
              <Text style={[typo.bodySmall, { color: colors.textSecondary, marginTop: 3, marginBottom: 13 }]}>Vị trí và thông tin liên hệ chỉ chủ nuôi mới xem được.</Text>
              <TextInput
                accessibilityLabel="Vị trí tìm thấy thú cưng"
                placeholder="Vị trí tìm thấy (không cần ghi địa chỉ nhà)"
                placeholderTextColor={colors.textTertiary}
                value={location}
                onChangeText={setLocation}
                maxLength={160}
                style={inputStyle}
              />
              <TextInput
                accessibilityLabel="Lời nhắn cho chủ nuôi"
                placeholder="Mô tả tình hình hoặc cách liên hệ"
                placeholderTextColor={colors.textTertiary}
                value={message}
                onChangeText={setMessage}
                maxLength={1200}
                multiline
                style={[inputStyle, { minHeight: 94, textAlignVertical: 'top' }]}
              />
              <TextInput
                accessibilityLabel="Thông tin liên hệ của người tìm thấy"
                placeholder="Thông tin liên hệ của bạn (không bắt buộc)"
                placeholderTextColor={colors.textTertiary}
                value={contactInfo}
                onChangeText={setContactInfo}
                maxLength={180}
                style={inputStyle}
              />
              {!!error && <Text accessibilityRole="alert" style={[typo.bodySmall, { color: colors.error, marginTop: 8 }]}>{error}</Text>}
              <Pressable onPress={() => void submit()} disabled={isSending} style={[styles.submitButton, { backgroundColor: colors.primary, opacity: isSending ? 0.65 : 1 }]}>
                {isSending ? <ActivityIndicator color={colors.onPrimary} /> : (
                  <>
                    <MaterialCommunityIcons name="send" size={18} color={colors.onPrimary} />
                    <Text style={[typo.labelLarge, { color: colors.onPrimary, fontWeight: '800' }]}>Gửi tin báo</Text>
                  </>
                )}
              </Pressable>
            </View>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: 1 },
  card: { borderWidth: 1 },
  hero: { padding: 18 },
  petRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  petPhoto: { width: 58, height: 58, borderRadius: 18 },
  ownerMessage: { flexDirection: 'row', alignItems: 'flex-start', borderWidth: 1, padding: 12, borderRadius: 13, marginTop: 14 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 12, marginTop: 10, fontSize: 14 },
  submitButton: { minHeight: 50, borderRadius: 14, marginTop: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  successIcon: { width: 70, height: 70, borderRadius: 35, alignItems: 'center', justifyContent: 'center' },
});
