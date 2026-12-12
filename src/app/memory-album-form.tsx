
import React, { useEffect, useState } from 'react';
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
import { PrimaryButton } from '@/presentation/components/PrimaryButton';
import { pickImage } from '@/data/services/ImageUploadService';

// Palette theo thiết kế mẫu
const palette = {
  background: '#FFF8F1',
  surface: '#FFFFFF',
  text: '#493831',
  secondary: '#826A60',
  placeholder: '#B89A8D',
  border: '#E9DDD6',
  pink: '#F4B5C7',
  pinkLight: '#FCE8EF',
  lavender: '#F3EDFF',
  lavenderText: '#55466F',
  teal: '#A7EDE1',
  error: '#E76F78',
};

export default function MemoryAlbumFormScreen() {
  const insets = useSafeAreaInsets();
  const { colors, typography: typo, spacing, radius } = useAppTheme();

  const params = useLocalSearchParams<{ albumId?: string }>();

  const {
    currentAlbum,
    isLoading,
    error,
    loadAlbumDetail,
    createAlbum,
    updateAlbum,
    clearError,
  } = useMemoryGalleryStore();

  const [title, setTitle] = useState('');
  const [coverImageUri, setCoverImageUri] = useState<string | null>(null);
  const [coverImageName, setCoverImageName] = useState<string | undefined>(undefined);
  const [coverImagePath, setCoverImagePath] = useState<string | null>(null);
  const [removeCoverImage, setRemoveCoverImage] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const isEditing = Boolean(params.albumId);

  useEffect(() => {
    if (params.albumId) {
      void loadAlbumDetail(params.albumId).then((detail) => {
        if (detail) {
          setTitle(detail.album.title);
          setCoverImageUri(detail.album.coverImageUrl);
          setCoverImagePath(detail.album.coverImagePath);
        }
      });
    }
  }, [params.albumId, loadAlbumDetail]);

  // Giữ nguyên chức năng chọn ảnh
  const handlePickImage = () => {
    void pickImage()
      .then((image) => {
        if (!image) return;

        setCoverImageUri(image.uri);
        setCoverImageName(image.name);
        setCoverImagePath(null);
        setRemoveCoverImage(false);
      })
      .catch((pickError: unknown) => {
        Alert.alert(
          'Không thể chọn ảnh bìa',
          pickError instanceof Error
            ? pickError.message
            : 'Vui lòng thử lại.',
        );
      });
  };

  // Giữ nguyên chức năng tạo và cập nhật album
  const handleSubmit = async () => {
    const trimmed = title.trim();

    if (!trimmed) {
      setValidationError('Vui lòng nhập tên chủ đề album.');
      return;
    }

    setValidationError(null);
    clearError();

    if (params.albumId) {
      const updated = await updateAlbum(params.albumId, {
        title: trimmed,
        coverImageUri:
          coverImageUri &&
          coverImageUri !== currentAlbum?.album.coverImageUrl
            ? coverImageUri
            : undefined,
        coverImageName,
        removeCoverImage,
      });

      if (updated) router.back();
      return;
    }

    const created = await createAlbum({
      title: trimmed,
      coverImageUri: coverImageUri ?? undefined,
      coverImageName,
    });

    if (created) {
      router.replace({
        pathname: '/memory-album',
        params: { albumId: created.id },
      });
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      {/* HEADER */}
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + spacing.sm,
          },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          hitSlop={8}
          style={styles.backButton}
        >
          <MaterialCommunityIcons
            name="arrow-left"
            size={22}
            color={palette.text}
          />
        </Pressable>

        <Text
          style={[
            typo.titleLarge,
            styles.headerTitle,
          ]}
        >
          {isEditing ? 'Chỉnh sửa album' : 'Tạo trang album mới'}
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: insets.bottom + 32,
          },
        ]}
      >
        {/* COVER PREVIEW */}
        <View style={styles.preview}>
          {/* Ảnh và nội dung nằm cùng một hàng */}
          <View style={styles.previewMain}>
            <Pressable
              onPress={handlePickImage}
              style={styles.previewCover}
            >
              {coverImageUri ? (
                <Image
                  source={{ uri: coverImageUri }}
                  style={styles.previewImage}
                  resizeMode="cover"
                />
              ) : (
                <MaterialCommunityIcons
                  name="image-plus-outline"
                  size={36}
                  color={palette.placeholder}
                />
              )}
            </Pressable>

            <View style={styles.previewInfo}>
              <Text style={styles.previewLabel}>
                Bìa sổ kỷ niệm
              </Text>

              <Text style={styles.previewTitle}>
                {title.trim() || 'Tên chủ đề album'}
              </Text>

              <Text style={styles.previewDescription}>
                Tối đa 4 ảnh mỗi trang album
              </Text>
            </View>
          </View>

          {/* TÁCH NÚT THAO TÁC RA KHỎI HÀNG TRÊN */}
          <View style={styles.coverActions}>
            <Pressable
              onPress={handlePickImage}
              style={styles.changeCoverButton}
            >
              <MaterialCommunityIcons
                name="image-edit-outline"
                size={17}
                color="#B85D83"
              />

              <Text style={styles.changeCoverText}>
                {coverImageUri ? 'Đổi ảnh bìa' : 'Chọn ảnh bìa'}
              </Text>
            </Pressable>

            {(coverImageUri || coverImagePath) ? (
              <Pressable
                onPress={() => {
                  setCoverImageUri(null);
                  setCoverImageName(undefined);
                  setCoverImagePath(null);
                  setRemoveCoverImage(true);
                }}
                style={styles.removeCoverButton}
              >
                <MaterialCommunityIcons
                  name="trash-can-outline"
                  size={17}
                  color={palette.error}
                />

                <Text style={styles.removeCoverText}>
                  Xóa ảnh bìa
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* ALBUM TITLE */}
        <Text style={styles.fieldLabel}>
          Tên chủ đề album
        </Text>

        <TextInput
          value={title}
          onChangeText={(value) => {
            setTitle(value);
            setValidationError(null);
          }}
          maxLength={100}
          placeholder="Ví dụ: Ngày đầu gặp nhau"
          placeholderTextColor={palette.placeholder}
          style={[
            styles.input,
            validationError ? styles.inputError : null,
          ]}
        />

        <Text style={styles.helperText}>
          Tên chủ đề giúp bạn tìm kiếm album nhanh trong phòng trưng bày.
        </Text>

        {validationError ? (
          <Text style={styles.errorText}>
            {validationError}
          </Text>
        ) : null}

        {/* INFORMATION */}
        <View style={styles.note}>
          <MaterialCommunityIcons
            name="information-outline"
            size={19}
            color={palette.lavenderText}
          />

          <Text style={styles.noteText}>
            Mỗi trang giấy lưu trữ tối đa 4 bức ảnh để giữ bố cục sổ ảnh gọn gàng.
            Bạn có thể tạo thêm trang mới bất cứ lúc nào.
          </Text>
        </View>

        {/* SERVER ERROR */}
        {error ? (
          <Text style={styles.errorText}>
            {error}
          </Text>
        ) : null}

        {/* LOADING */}
        {isEditing && isLoading && !currentAlbum ? (
          <View style={styles.loading}>
            <ActivityIndicator color="#D98CA8" size="large" />
          </View>
        ) : (
          <PrimaryButton
            title={isEditing ? 'Lưu thay đổi' : 'Tạo album'}
            onPress={() => {
              void handleSubmit();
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
    backgroundColor: palette.background,
  },

  // Header
  header: {
    minHeight: 76,
    paddingHorizontal: 24,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.background,
  },

  backButton: {
    width: 42,
    height: 42,
    borderRadius: 22,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },

  headerTitle: {
    flex: 1,
    marginLeft: 16,
    color: palette.text,
    fontWeight: '600',
  },

  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 20,
  },

  // Preview card
  preview: {
    backgroundColor: palette.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: palette.border,
  },

  previewMain: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },

  previewCover: {
    width: 80,
    height: 80,
    flexShrink: 0,
    borderRadius: 16,
    backgroundColor: palette.pinkLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },

  previewImage: {
    width: '100%',
    height: '100%',
  },

  previewInfo: {
    flex: 1,
    minWidth: 0,
    marginLeft: 14,
  },

  previewLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#69527F',
    backgroundColor: palette.lavender,
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
    overflow: 'hidden',
  },

  previewTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: palette.text,
    marginTop: 7,
    flexShrink: 1,
  },

  previewDescription: {
    fontSize: 12,
    color: palette.secondary,
    marginTop: 5,
  },

  // Cover actions
  coverActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
  },

  changeCoverButton: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: palette.pinkLight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  changeCoverText: {
    color: '#B85D83',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 6,
  },

  removeCoverButton: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: '#FDEBED',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  removeCoverText: {
    color: palette.error,
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 6,
  },

  // Input
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.text,
    marginTop: 24,
    marginBottom: 8,
  },

  input: {
    height: 50,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 16,
    backgroundColor: palette.surface,
    color: palette.text,
    fontSize: 14,
  },

  inputError: {
    borderColor: palette.error,
  },

  helperText: {
    fontSize: 12,
    lineHeight: 19,
    color: palette.secondary,
    marginTop: 7,
    marginHorizontal: 8,
  },

  errorText: {
    fontSize: 12,
    color: palette.error,
    marginTop: 8,
  },

  // Information box
  note: {
    marginTop: 18,
    padding: 14,
    borderRadius: 16,
    backgroundColor: palette.lavender,
    borderWidth: 1,
    borderColor: '#E8DDF7',
    flexDirection: 'row',
    alignItems: 'flex-start',
  },

  noteText: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    lineHeight: 19,
    color: palette.lavenderText,
    marginLeft: 10,
  },

  loading: {
    marginTop: 28,
    alignItems: 'center',
  },
});
