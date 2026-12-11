import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/presentation/theme';
import { useMemoryGalleryStore } from '@/presentation/stores/useMemoryGalleryStore';
import { pickImage, type PickedImage } from '@/data/services/ImageUploadService';
import { PrimaryButton } from '@/presentation/components/PrimaryButton';

function formatToday(): string {
  const now = new Date();
  return `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
}

export default function MemoryPhotoAddScreen() {
  const insets = useSafeAreaInsets();
  const { colors, typography: typo, spacing, radius } = useAppTheme();
  const params = useLocalSearchParams<{
    albumId?: string;
    pageId?: string;
    position?: string;
  }>();
  const {
    currentAlbum,
    isLoading,
    error,
    loadAlbumDetail,
    createPhoto,
    clearError,
  } = useMemoryGalleryStore();
  const [pickedImage, setPickedImage] = useState<PickedImage | null>(null);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (params.albumId && (!currentAlbum || currentAlbum.album.id !== params.albumId)) {
      void loadAlbumDetail(params.albumId);
    }
  }, [params.albumId, currentAlbum, loadAlbumDetail]);

  const position = useMemo(() => {
    const parsed = Number(params.position);
    return Number.isInteger(parsed) && parsed >= 0 && parsed <= 3 ? parsed : null;
  }, [params.position]);

  const handlePick = async () => {
    try {
      const image = await pickImage({ aspect: [1, 1] });
      if (image) {
        setPickedImage(image);
        setValidationError(null);
      }
    } catch (pickError) {
      Alert.alert(
        'Không thể chọn ảnh',
        pickError instanceof Error ? pickError.message : 'Vui lòng thử lại.',
      );
    }
  };

  const handleSave = async () => {
    if (!params.albumId || !params.pageId || position === null) {
      setValidationError('Thiếu thông tin trang album.');
      return;
    }
    if (!pickedImage) {
      setValidationError('Vui lòng chọn một bức ảnh.');
      return;
    }

    setValidationError(null);
    clearError();
    const photo = await createPhoto({
      albumId: params.albumId,
      pageId: params.pageId,
      imageUri: pickedImage.uri,
      imageName: pickedImage.name,
      title,
      note,
      position,
    });
    if (photo) router.back();
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + spacing.sm,
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          hitSlop={8}
          style={[styles.iconButton, { backgroundColor: colors.surfaceElevated }]}
        >
          <MaterialCommunityIcons name="arrow-left" size={24} color={colors.text} />
        </Pressable>
        <Text style={[typo.titleLarge, { color: colors.text, flex: 1, marginHorizontal: spacing.sm }]}>
          Thêm ảnh kỷ niệm
        </Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}>
        <Text style={[typo.labelLarge, { color: colors.text }]}>Ảnh kỷ niệm</Text>
        <Pressable
          onPress={() => {
            void handlePick();
          }}
          style={[
            styles.imagePicker,
            {
              backgroundColor: colors.surface,
              borderColor: validationError && !pickedImage ? colors.error : colors.border,
              borderRadius: radius.lg,
            },
          ]}
        >
          {pickedImage ? (
            <>
              <Image source={{ uri: pickedImage.uri }} style={styles.previewImage} resizeMode="cover" />
              <View style={[styles.changeBadge, { backgroundColor: colors.surface }]}>
                <MaterialCommunityIcons name="image-edit-outline" size={18} color={colors.primary} />
                <Text style={[typo.labelSmall, { color: colors.primary, marginLeft: 6 }]}>Đổi ảnh</Text>
              </View>
            </>
          ) : (
            <>
              <MaterialCommunityIcons name="image-plus-outline" size={42} color={colors.primary} />
              <Text style={[typo.labelLarge, { color: colors.text, marginTop: spacing.sm }]}>
                Chọn ảnh từ thiết bị
              </Text>
              <Text style={[typo.bodySmall, { color: colors.textSecondary, marginTop: 4 }]}>
                JPG, PNG hoặc WebP
              </Text>
            </>
          )}
        </Pressable>

        <Text style={[typo.labelLarge, { color: colors.text, marginTop: spacing.lg }]}>Tên ảnh</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          maxLength={120}
          placeholder="Ví dụ: Chiều nắng ở công viên"
          placeholderTextColor={colors.textTertiary}
          style={[
            styles.input,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.text,
              borderRadius: radius.md,
            },
          ]}
        />

        <Text style={[typo.labelLarge, { color: colors.text, marginTop: spacing.lg }]}>
          Ghi chú kỷ niệm
        </Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          maxLength={1000}
          multiline
          textAlignVertical="top"
          placeholder="Chia sẻ câu chuyện phía sau bức ảnh..."
          placeholderTextColor={colors.textTertiary}
          style={[
            styles.textArea,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.text,
              borderRadius: radius.md,
            },
          ]}
        />

        <Text style={[typo.labelLarge, { color: colors.text, marginTop: spacing.lg }]}>Ngày lưu</Text>
        <View
          style={[
            styles.readOnly,
            {
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.border,
              borderRadius: radius.md,
            },
          ]}
        >
          <MaterialCommunityIcons name="calendar-outline" size={20} color={colors.textTertiary} />
          <Text style={[typo.bodyMedium, { color: colors.textSecondary, marginLeft: spacing.sm }]}>
            {formatToday()}
          </Text>
          <Text style={[typo.labelSmall, { color: colors.textTertiary, marginLeft: 'auto' }]}>Tự động</Text>
        </View>

        {validationError ? (
          <Text style={[typo.bodySmall, { color: colors.error, marginTop: spacing.md }]}>
            {validationError}
          </Text>
        ) : null}
        {error ? (
          <Text style={[typo.bodySmall, { color: colors.error, marginTop: spacing.md }]}>
            {error}
          </Text>
        ) : null}

        {isLoading && !pickedImage ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <PrimaryButton
            title="Lưu ảnh"
            onPress={() => {
              void handleSave();
            }}
            loading={isLoading}
            disabled={isLoading}
            style={{ marginTop: spacing.xl }}
          />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 24,
    paddingBottom: 12,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imagePicker: {
    height: 260,
    marginTop: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  changeBadge: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    height: 56,
    marginTop: 8,
    paddingHorizontal: 16,
    borderWidth: 1,
  },
  textArea: {
    minHeight: 112,
    marginTop: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
  },
  readOnly: {
    height: 56,
    marginTop: 8,
    paddingHorizontal: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  loading: {
    marginTop: 24,
  },
});
