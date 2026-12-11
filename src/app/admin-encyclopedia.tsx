import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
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
import { usePetEncyclopediaStore } from '@/presentation/stores/usePetEncyclopediaStore';
import { ConfirmDialog } from '@/presentation/components/ConfirmDialog';
import { pickImage } from '@/data/services/ImageUploadService';
import {
  buildEncyclopediaSpeciesFilters,
  DEFAULT_ENCYCLOPEDIA_SPECIES,
  getEncyclopediaSpeciesLabel,
} from '@/domain/services/encyclopediaSpecies';
import type {
  CreatePetEncyclopediaEntryInput,
  EncyclopediaSectionKey,
  EncyclopediaSpecies,
  EncyclopediaValidationErrors,
  PetEncyclopediaEntry,
} from '@/domain/entities/PetEncyclopedia';

const SECTION_DEFINITIONS: { key: EncyclopediaSectionKey; title: string; hint: string }[] = [
  { key: 'basic_info', title: 'Thông tin cơ bản', hint: 'Tên giống, tên khoa học, nguồn gốc, đặc điểm nhận dạng.' },
  { key: 'appearance', title: 'Ngoại hình', hint: 'Kích thước, cân nặng, màu lông, đặc điểm cơ thể.' },
  { key: 'temperament', title: 'Tính cách', hint: 'Năng động, thân thiện, khả năng hòa nhập, hành vi.' },
  { key: 'nutrition', title: 'Dinh dưỡng', hint: 'Thức ăn phù hợp, thực phẩm nên hạn chế hoặc tránh.' },
  { key: 'care', title: 'Chăm sóc', hint: 'Vệ sinh, tắm rửa, lông, răng và móng.' },
  { key: 'health', title: 'Sức khỏe', hint: 'Vấn đề thường gặp và lưu ý phòng ngừa.' },
  { key: 'habitat', title: 'Môi trường sống', hint: 'Không gian, nhiệt độ và điều kiện sinh hoạt.' },
];

interface FormState {
  nameVi: string;
  nameEn: string;
  scientificName: string;
  species: EncyclopediaSpecies;
  description: string;
  imagePath: string | null;
  imagePreviewUrl: string | null;
  imageUri: string | null;
  imageName: string | undefined;
  removeImage: boolean;
  sizeCategory: 'toy' | 'small' | 'medium' | 'large' | 'giant' | '';
  weightMin: string;
  weightMax: string;
  healthIssues: string;
  sections: { key: EncyclopediaSectionKey; title: string; content: string }[];
}

function makeEmptyForm(): FormState {
  return {
    nameVi: '',
    nameEn: '',
    scientificName: '',
    species: 'dog',
    description: '',
    imagePath: null,
    imagePreviewUrl: null,
    imageUri: null,
    imageName: undefined,
    removeImage: false,
    sizeCategory: '',
    weightMin: '',
    weightMax: '',
    healthIssues: '',
    sections: SECTION_DEFINITIONS.map(({ key, title }) => ({ key, title, content: '' })),
  };
}

function makeForm(entry: PetEncyclopediaEntry): FormState {
  return {
    nameVi: entry.nameVi,
    nameEn: entry.nameEn,
    scientificName: entry.scientificName ?? '',
    species: entry.species,
    description: entry.description ?? '',
    imagePath: entry.imagePath,
    imagePreviewUrl: entry.imageUrl,
    imageUri: null,
    imageName: undefined,
    removeImage: false,
    sizeCategory: entry.sizeCategory ?? '',
    weightMin: entry.typicalWeightMinKg?.toString() ?? '',
    weightMax: entry.typicalWeightMaxKg?.toString() ?? '',
    healthIssues: entry.commonHealthIssues.join(', '),
    sections: SECTION_DEFINITIONS.map((definition) => {
      const section = entry.sections.find((item) => item.key === definition.key);
      return {
        key: definition.key,
        title: section?.title ?? definition.title,
        content: section?.content ?? '',
      };
    }),
  };
}

function validateForm(form: FormState): EncyclopediaValidationErrors {
  const errors: EncyclopediaValidationErrors = {};
  if (!form.nameVi.trim()) errors.nameVi = 'Vui lòng nhập tên giống tiếng Việt.';
  else if (form.nameVi.trim().length > 120) errors.nameVi = 'Tên giống tối đa 120 ký tự.';

  if (!form.nameEn.trim()) errors.nameEn = 'Vui lòng nhập tên giống tiếng Anh.';
  else if (form.nameEn.trim().length > 120) errors.nameEn = 'Tên giống tối đa 120 ký tự.';

  if (form.scientificName.trim().length > 160) {
    errors.scientificName = 'Tên khoa học tối đa 160 ký tự.';
  }
  if (!form.description.trim()) errors.description = 'Vui lòng nhập mô tả ngắn.';
  else if (form.description.trim().length > 500) errors.description = 'Mô tả tối đa 500 ký tự.';

  const min = form.weightMin.trim() ? Number(form.weightMin) : null;
  const max = form.weightMax.trim() ? Number(form.weightMax) : null;
  if ((min !== null && (!Number.isFinite(min) || min < 0)) || (max !== null && (!Number.isFinite(max) || max < 0))) {
    errors.description = 'Cân nặng phải là số không âm.';
  } else if (min !== null && max !== null && min > max) {
    errors.description = 'Cân nặng thấp không được lớn hơn cân nặng cao.';
  }

  errors.sections = {};
  for (const section of form.sections) {
    const sectionErrors: { title?: string; content?: string } = {};
    if (!section.title.trim()) sectionErrors.title = 'Vui lòng nhập tiêu đề mục.';
    else if (section.title.trim().length > 120) sectionErrors.title = 'Tiêu đề tối đa 120 ký tự.';
    if (!section.content.trim()) sectionErrors.content = 'Vui lòng nhập nội dung mục.';
    else if (section.content.trim().length > 5000) sectionErrors.content = 'Nội dung tối đa 5.000 ký tự.';
    if (sectionErrors.title || sectionErrors.content) errors.sections[section.key] = sectionErrors;
  }
  if (Object.keys(errors.sections).length === 0) delete errors.sections;
  return errors;
}

function hasErrors(errors: EncyclopediaValidationErrors): boolean {
  return Boolean(
    errors.nameVi
    || errors.nameEn
    || errors.scientificName
    || errors.description
    || errors.sections,
  );
}

function completionLabel(entry: PetEncyclopediaEntry): 'Đủ nội dung' | 'Thiếu nội dung' {
  const complete = entry.sections.length === 7
    && entry.sections.every((section) => section.title.trim() && section.content.trim());
  return complete ? 'Đủ nội dung' : 'Thiếu nội dung';
}

interface AdminEncyclopediaScreenProps {
  embedded?: boolean;
}

export default function AdminEncyclopediaScreen({
  embedded = false,
}: AdminEncyclopediaScreenProps) {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ editId?: string }>();
  const { colors, memoryGalleryColors: gallery, typography: typo, spacing, radius } = useAppTheme();
  const {
    entries,
    species,
    isLoading,
    error,
    loadEntries,
    loadSpecies,
    createSpecies,
    createEntry,
    updateEntry,
    deleteEntry,
    clearError,
  } = usePetEncyclopediaStore();
  const [search, setSearch] = useState('');
  const [speciesFilter, setSpeciesFilter] = useState<EncyclopediaSpecies | 'all'>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [editingEntry, setEditingEntry] = useState<PetEncyclopediaEntry | null>(null);
  const [form, setForm] = useState<FormState>(makeEmptyForm);
  const [errors, setErrors] = useState<EncyclopediaValidationErrors>({});
  const [expandedSection, setExpandedSection] = useState<EncyclopediaSectionKey>('basic_info');
  const [isUploading, setIsUploading] = useState(false);
  const [entryToDelete, setEntryToDelete] = useState<PetEncyclopediaEntry | null>(null);
  const [isExitConfirmVisible, setIsExitConfirmVisible] = useState(false);
  const [isAddingSpecies, setIsAddingSpecies] = useState(false);
  const [newSpeciesLabel, setNewSpeciesLabel] = useState('');
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());
  const initialFormRef = useRef<FormState>(makeEmptyForm());

  useEffect(() => {
    void loadEntries();
    void loadSpecies();
  }, [loadEntries, loadSpecies]);

  useEffect(() => {
    if (!embedded && params.editId && entries.length > 0) {
      const entry = entries.find((item) => item.id === params.editId);
      if (entry) openEdit(entry);
    }
  }, [embedded, entries, params.editId]);

  const filteredEntries = useMemo(() => {
    const query = search.trim().toLowerCase();
    return entries
      .filter((entry) => speciesFilter === 'all' || entry.species === speciesFilter)
      .filter((entry) => !query
        || entry.nameVi.toLowerCase().includes(query)
        || entry.nameEn.toLowerCase().includes(query)
        || getEncyclopediaSpeciesLabel(entry.species, species).toLowerCase().includes(query));
  }, [entries, search, species, speciesFilter]);

  const speciesFilters = useMemo(
    () => buildEncyclopediaSpeciesFilters(species),
    [species],
  );

  const selectableSpecies = useMemo(
    () => (species.length > 0 ? species : DEFAULT_ENCYCLOPEDIA_SPECIES),
    [species],
  );

  const isDirty = JSON.stringify(form) !== JSON.stringify(initialFormRef.current);

  const openCreate = () => {
    const next = makeEmptyForm();
    setEditingEntry(null);
    setForm(next);
    initialFormRef.current = next;
    setErrors({});
    setExpandedSection('basic_info');
    setIsFormVisible(true);
  };

  const openEdit = (entry: PetEncyclopediaEntry) => {
    const next = makeForm(entry);
    setEditingEntry(entry);
    setForm(next);
    initialFormRef.current = next;
    setErrors({});
    setExpandedSection('basic_info');
    setIsFormVisible(true);
  };

  const closeForm = () => {
    if (isDirty) {
      setIsExitConfirmVisible(true);
      return;
    }
    setIsFormVisible(false);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadEntries(), loadSpecies()]);
    setRefreshing(false);
  };

  const handlePickImage = async () => {
    try {
      setIsUploading(true);
      const image = await pickImage({ aspect: [1, 1] });
      if (!image) return;
      setForm((current) => ({
        ...current,
        imageUri: image.uri,
        imageName: image.name,
        imagePreviewUrl: image.uri,
        removeImage: false,
      }));
    } catch (pickError) {
      setErrors((current) => ({
        ...current,
        imagePath: pickError instanceof Error ? pickError.message : 'Không thể chọn ảnh.',
      }));
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveImage = () => {
    setForm((current) => ({
      ...current,
      imagePath: null,
      imagePreviewUrl: null,
      imageUri: null,
      imageName: undefined,
      removeImage: true,
    }));
  };

  const handleAddSpecies = async () => {
    const item = await createSpecies(newSpeciesLabel);
    if (item) {
      setForm((current) => ({ ...current, species: item.code }));
      setNewSpeciesLabel('');
      setIsAddingSpecies(false);
    }
  };

  const handleSave = async () => {
    const nextErrors = validateForm(form);
    setErrors(nextErrors);
    if (hasErrors(nextErrors) || isUploading) return;

    const min = form.weightMin.trim() ? Number(form.weightMin) : null;
    const max = form.weightMax.trim() ? Number(form.weightMax) : null;
    const input: CreatePetEncyclopediaEntryInput = {
      species: form.species,
      nameEn: form.nameEn.trim(),
      nameVi: form.nameVi.trim(),
      scientificName: form.scientificName.trim() || null,
      description: form.description.trim(),
      imagePath: form.imagePath,
      imageUri: form.imageUri ?? undefined,
      imageName: form.imageName,
      sizeCategory: form.sizeCategory || null,
      typicalWeightMinKg: min,
      typicalWeightMaxKg: max,
      commonHealthIssues: form.healthIssues.split(',').map((item) => item.trim()).filter(Boolean),
      sections: form.sections,
    };

    const result = editingEntry
      ? await updateEntry(editingEntry.id, {
          ...input,
          removeImage: form.removeImage,
        })
      : await createEntry(input);
    if (result) {
      setIsFormVisible(false);
      initialFormRef.current = makeEmptyForm();
    }
  };

  const renderEntry = ({ item }: { item: PetEncyclopediaEntry }) => {
    const label = completionLabel(item);
    const speciesLabel = getEncyclopediaSpeciesLabel(item.species, species);
    return (
      <Pressable
        onPress={() => {
          router.push({
            pathname: '/admin-encyclopedia-detail',
            params: { id: item.id },
          });
        }}
        style={[styles.entryCard, { backgroundColor: gallery.surface, borderColor: gallery.border }]}
      >
        <View style={[styles.entryImage, { backgroundColor: gallery.cover }]}>
          {item.imageUrl && !failedImages.has(item.id) ? (
            <Image
              source={{ uri: item.imageUrl }}
              style={styles.entryImageContent}
              resizeMode="cover"
              onError={() => {
                setFailedImages((current) => new Set(current).add(item.id));
              }}
            />
          ) : (
            <MaterialCommunityIcons name="paw" size={30} color={gallery.textSecondary} />
          )}
        </View>
        <View style={styles.entryContent}>
          <Text style={[typo.titleMedium, { color: gallery.text }]} numberOfLines={1}>{item.nameVi}</Text>
          <Text style={[typo.bodySmall, { color: gallery.textSecondary }]} numberOfLines={1}>
            {speciesLabel} · {item.nameEn}
          </Text>
          <View style={styles.badges}>
            <View style={[styles.badge, { backgroundColor: label === 'Đủ nội dung' ? colors.success + '18' : colors.warning + '18' }]}>
              <Text style={[typo.labelSmall, { color: label === 'Đủ nội dung' ? colors.success : colors.warning }]}>
                {label}
              </Text>
            </View>
            <Text style={[typo.labelSmall, { color: gallery.textSecondary }]}>7 mục</Text>
          </View>
        </View>
        <View style={styles.entryActions}>
          <Pressable
            onPress={(event) => {
              event.stopPropagation();
              openEdit(item);
            }}
            hitSlop={8}
            accessibilityLabel={`Sửa ${item.nameVi}`}
          >
            <MaterialCommunityIcons name="pencil-outline" size={22} color={gallery.textSecondary} />
          </Pressable>
          <Pressable
            onPress={(event) => {
              event.stopPropagation();
              setEntryToDelete(item);
            }}
            hitSlop={8}
            accessibilityLabel={`Xóa ${item.nameVi}`}
          >
            <MaterialCommunityIcons name="trash-can-outline" size={22} color={colors.error} />
          </Pressable>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: gallery.background }]}>
      {!embedded ? (
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm, backgroundColor: gallery.surface, borderBottomColor: gallery.border }]}>
          <View style={styles.headerRow}>
            <Pressable onPress={() => router.back()} hitSlop={8} style={[styles.iconButton, { backgroundColor: gallery.surface }]}>
              <MaterialCommunityIcons name="arrow-left" size={24} color={gallery.text} />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0, marginHorizontal: spacing.sm }}>
              <Text style={[typo.titleLarge, { color: gallery.text }]}>Quản lý Sổ nghiên cứu</Text>
              <Text style={[typo.bodySmall, { color: gallery.textSecondary }]}>Chỉ dành cho Admin</Text>
            </View>
            <View style={[styles.adminBadge, { backgroundColor: gallery.banner }]}>
              <MaterialCommunityIcons name="shield-crown-outline" size={18} color={gallery.bannerText} />
            </View>
          </View>
          <View style={[styles.search, { backgroundColor: gallery.surface, borderColor: gallery.border, borderRadius: radius.md }]}>
            <MaterialCommunityIcons name="magnify" size={20} color={gallery.placeholder} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Tìm tên giống hoặc loài..."
              placeholderTextColor={gallery.placeholder}
              style={[styles.searchInput, { color: gallery.text }]}
            />
          </View>
          <FlatList
            horizontal
            data={speciesFilters}
            keyExtractor={(item) => item.code}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.sm, paddingTop: spacing.smd }}
            renderItem={({ item }) => {
              const selected = speciesFilter === item.code;
              return (
                <Pressable
                  onPress={() => setSpeciesFilter(item.code)}
                  style={[styles.filterChip, { backgroundColor: selected ? gallery.accent : gallery.surface, borderColor: selected ? gallery.accent : gallery.border }]}
                >
                  <Text style={[typo.labelMedium, { color: selected ? gallery.accentText : gallery.text }]}>{item.labelVi}</Text>
                </Pressable>
              );
            }}
          />
        </View>
      ) : null}

      {embedded ? (
        <View style={styles.embeddedControls}>
          <View style={[styles.search, { backgroundColor: gallery.surface, borderColor: gallery.border, borderRadius: radius.md }]}>
            <MaterialCommunityIcons name="magnify" size={20} color={gallery.placeholder} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Tìm tên giống hoặc loài..."
              placeholderTextColor={gallery.placeholder}
              style={[styles.searchInput, { color: gallery.text }]}
            />
          </View>
          <FlatList
            horizontal
            data={speciesFilters}
            keyExtractor={(item) => item.code}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.sm, paddingTop: spacing.smd }}
            renderItem={({ item }) => {
              const selected = speciesFilter === item.code;
              return (
                <Pressable
                  onPress={() => setSpeciesFilter(item.code)}
                  style={[styles.filterChip, { backgroundColor: selected ? gallery.accent : gallery.surface, borderColor: selected ? gallery.accent : gallery.border }]}
                >
                  <Text style={[typo.labelMedium, { color: selected ? gallery.accentText : gallery.text }]}>{item.labelVi}</Text>
                </Pressable>
              );
            }}
          />
        </View>
      ) : null}

      {error ? (
        <Pressable onPress={clearError} style={[styles.errorBanner, { backgroundColor: colors.errorContainer }]}>
          <Text style={[typo.bodySmall, { color: colors.error, flex: 1 }]}>{error}</Text>
          <MaterialCommunityIcons name="close" size={18} color={colors.error} />
        </Pressable>
      ) : null}

      <View style={styles.listHeading}>
        <Text style={[typo.titleMedium, { color: gallery.text }]}>Danh sách giống loài</Text>
        <View style={[styles.countBadge, { backgroundColor: gallery.banner }]}>
          <Text style={[typo.labelMedium, { color: gallery.bannerText }]}>{filteredEntries.length} giống</Text>
        </View>
      </View>

      {isLoading && entries.length === 0 ? (
        <View style={styles.centered}><ActivityIndicator size="large" color={gallery.textSecondary} /></View>
      ) : (
        <FlatList
          data={filteredEntries}
          keyExtractor={(item) => item.id}
          renderItem={renderEntry}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 112, gap: spacing.sm }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void handleRefresh(); }} tintColor={gallery.textSecondary} />}
          ListEmptyComponent={
            <View style={styles.centered}>
              <MaterialCommunityIcons name="book-open-outline" size={64} color={gallery.placeholder} />
              <Text style={[typo.titleLarge, { color: gallery.text, marginTop: spacing.md }]}>Chưa có giống loài</Text>
              <Text style={[typo.bodyMedium, { color: gallery.textSecondary, textAlign: 'center', marginTop: spacing.xs }]}>Thêm quyển sách đầu tiên để bắt đầu.</Text>
            </View>
          }
        />
      )}

      <Pressable onPress={openCreate} accessibilityLabel="Thêm giống loài" style={[styles.fab, { backgroundColor: gallery.accent }]}>
        <MaterialCommunityIcons name="plus" size={28} color={gallery.accentText} />
      </Pressable>

      <Modal visible={isFormVisible} animationType="slide" onRequestClose={closeForm}>
        <View style={[styles.modalContainer, { backgroundColor: gallery.background }]}>
          <View style={[styles.modalHeader, { paddingTop: insets.top + spacing.sm, backgroundColor: gallery.surface, borderBottomColor: gallery.border }]}>
            <Pressable onPress={closeForm} hitSlop={8}>
              <MaterialCommunityIcons name="close" size={24} color={gallery.text} />
            </Pressable>
            <Text style={[typo.titleLarge, { color: gallery.text, flex: 1, minWidth: 0, marginHorizontal: spacing.sm }]}>
              {editingEntry ? 'Chỉnh sửa quyển sách' : 'Thêm quyển sách'}
            </Text>
          </View>

          <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}>
            <View style={[styles.imageSection, { backgroundColor: gallery.surface, borderColor: gallery.border }]}>
              <Text style={[typo.titleMedium, { color: gallery.text }]}>Hình minh họa</Text>
              <Pressable onPress={() => { void handlePickImage(); }} style={[styles.imagePicker, { backgroundColor: gallery.cover, borderColor: gallery.border }]}>
                {form.imagePreviewUrl ? (
                  <Image source={{ uri: form.imagePreviewUrl }} style={styles.imagePreview} resizeMode="cover" />
                ) : (
                  <View style={styles.imagePlaceholder}>
                    <MaterialCommunityIcons name="image-plus-outline" size={38} color={gallery.textSecondary} />
                    <Text style={[typo.labelMedium, { color: gallery.textSecondary, marginTop: 6 }]}>Chọn ảnh 1:1</Text>
                  </View>
                )}
                {isUploading ? <View style={styles.uploadOverlay}><ActivityIndicator color={colors.onPrimary} /></View> : null}
              </Pressable>
              <View style={styles.imageActions}>
                <Pressable onPress={() => { void handlePickImage(); }} style={[styles.smallAction, { backgroundColor: gallery.banner }]}>
                  <Text style={[typo.labelMedium, { color: gallery.bannerText }]}>{form.imagePreviewUrl ? 'Đổi ảnh' : 'Chọn ảnh'}</Text>
                </Pressable>
                {form.imagePreviewUrl ? (
                  <Pressable onPress={handleRemoveImage} style={[styles.smallAction, { backgroundColor: colors.errorContainer }]}>
                    <Text style={[typo.labelMedium, { color: colors.error }]}>Xóa ảnh</Text>
                  </Pressable>
                ) : null}
              </View>
              {errors.imagePath ? <Text style={[typo.bodySmall, { color: colors.error, marginTop: 6 }]}>{errors.imagePath}</Text> : null}
            </View>

            <View style={[styles.formSection, { backgroundColor: gallery.surface, borderColor: gallery.border }]}>
              <Text style={[typo.titleMedium, { color: gallery.text }]}>Thông tin giống</Text>
              <Field label="Tên giống (Tiếng Việt)" value={form.nameVi} maxLength={120} error={errors.nameVi} onChange={(value) => setForm((current) => ({ ...current, nameVi: value }))} />
              <Field label="Tên giống (Tiếng Anh)" value={form.nameEn} maxLength={120} error={errors.nameEn} onChange={(value) => setForm((current) => ({ ...current, nameEn: value }))} />
              <Field label="Tên khoa học (không bắt buộc)" value={form.scientificName} maxLength={160} error={errors.scientificName} onChange={(value) => setForm((current) => ({ ...current, scientificName: value }))} />
              <Field label="Mô tả ngắn" value={form.description} maxLength={500} multiline error={errors.description} onChange={(value) => setForm((current) => ({ ...current, description: value }))} />

              <Text style={[typo.labelLarge, { color: gallery.text, marginTop: spacing.md }]}>Loài</Text>
              <View style={styles.chips}>
                {selectableSpecies.map((item) => {
                  const selected = form.species === item.code;
                  return (
                    <Pressable key={item.id} onPress={() => setForm((current) => ({ ...current, species: item.code }))} style={[styles.chip, { backgroundColor: selected ? gallery.accent : gallery.surface, borderColor: selected ? gallery.accent : gallery.border }]}>
                      <Text style={[typo.labelMedium, { color: selected ? gallery.accentText : gallery.text }]}>{getEncyclopediaSpeciesLabel(item.code, selectableSpecies)}</Text>
                    </Pressable>
                  );
                })}
                <Pressable onPress={() => setIsAddingSpecies(true)} style={[styles.chip, { backgroundColor: gallery.banner, borderColor: gallery.border }]}>
                  <Text style={[typo.labelMedium, { color: gallery.bannerText }]}>+ Loài khác</Text>
                </Pressable>
              </View>

              {isAddingSpecies ? (
                <View style={styles.addSpeciesRow}>
                  <TextInput value={newSpeciesLabel} onChangeText={setNewSpeciesLabel} placeholder="Tên loài mới" placeholderTextColor={gallery.placeholder} style={[styles.inlineInput, { color: gallery.text, borderColor: gallery.border, backgroundColor: gallery.surfaceMuted }]} />
                  <Pressable onPress={() => { void handleAddSpecies(); }} disabled={!newSpeciesLabel.trim()} style={[styles.smallAction, { backgroundColor: gallery.accent, opacity: newSpeciesLabel.trim() ? 1 : 0.5 }]}>
                    <Text style={[typo.labelMedium, { color: gallery.accentText }]}>Thêm</Text>
                  </Pressable>
                </View>
              ) : null}

              <View style={styles.row}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Field label="Cân nặng thấp (kg)" value={form.weightMin} keyboardType="numeric" onChange={(value) => setForm((current) => ({ ...current, weightMin: value }))} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Field label="Cân nặng cao (kg)" value={form.weightMax} keyboardType="numeric" onChange={(value) => setForm((current) => ({ ...current, weightMax: value }))} />
                </View>
              </View>
              <Field label="Vấn đề sức khỏe thường gặp" value={form.healthIssues} onChange={(value) => setForm((current) => ({ ...current, healthIssues: value }))} />
            </View>

            <Text style={[typo.titleMedium, { color: gallery.text, marginTop: spacing.lg }]}>7 mục nội dung</Text>
            {form.sections.map((section, index) => {
              const sectionErrors = errors.sections?.[section.key];
              const expanded = expandedSection === section.key;
              return (
                <View key={section.key} style={[styles.sectionCard, { backgroundColor: gallery.surface, borderColor: expanded ? gallery.accent : gallery.border }]}>
                  <Pressable onPress={() => setExpandedSection(expanded ? 'basic_info' : section.key)} style={styles.sectionHeader}>
                    <View style={[styles.sectionNumber, { backgroundColor: gallery.banner }]}>
                      <Text style={[typo.labelMedium, { color: gallery.bannerText }]}>{index + 1}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0, marginHorizontal: spacing.sm }}>
                      <Text style={[typo.titleSmall, { color: gallery.text }]}>{SECTION_DEFINITIONS[index].title}</Text>
                      <Text style={[typo.bodySmall, { color: gallery.textSecondary }]} numberOfLines={1}>{SECTION_DEFINITIONS[index].hint}</Text>
                    </View>
                    <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'} size={22} color={gallery.textSecondary} />
                  </Pressable>
                  {expanded ? (
                    <View style={styles.sectionBody}>
                      <Field label="Tiêu đề mục" value={section.title} maxLength={120} error={sectionErrors?.title} onChange={(value) => setForm((current) => ({ ...current, sections: current.sections.map((item) => item.key === section.key ? { ...item, title: value } : item) }))} />
                      <Field label="Nội dung" value={section.content} maxLength={5000} multiline error={sectionErrors?.content} onChange={(value) => setForm((current) => ({ ...current, sections: current.sections.map((item) => item.key === section.key ? { ...item, content: value } : item) }))} />
                    </View>
                  ) : null}
                </View>
              );
            })}

            {error ? <Text style={[typo.bodySmall, { color: colors.error, marginTop: spacing.md }]}>{error}</Text> : null}
          </ScrollView>

          <View style={[styles.saveBar, { backgroundColor: gallery.surface, borderTopColor: gallery.border, paddingBottom: insets.bottom + spacing.sm }]}>
            <Pressable onPress={closeForm} style={[styles.secondaryButton, { borderColor: gallery.border }]}>
              <Text style={[typo.labelLarge, { color: gallery.text }]}>Hủy</Text>
            </Pressable>
            <Pressable
              onPress={() => { void handleSave(); }}
              disabled={isLoading || isUploading}
              style={[styles.primaryButton, { backgroundColor: gallery.accent, opacity: isLoading || isUploading ? 0.55 : 1 }]}
            >
              {isLoading || isUploading ? <ActivityIndicator color={gallery.accentText} /> : <Text style={[typo.labelLarge, { color: gallery.accentText }]}>{editingEntry ? 'Lưu thay đổi' : 'Thêm quyển sách'}</Text>}
            </Pressable>
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        visible={Boolean(entryToDelete)}
        title="Xóa quyển sách"
        message={entryToDelete ? `Quyển sách "${entryToDelete.nameVi}" và toàn bộ 7 mục nội dung, cùng ảnh minh họa, sẽ bị xóa.` : ''}
        confirmLabel="Xóa"
        destructive
        onCancel={() => setEntryToDelete(null)}
        onConfirm={() => {
          if (!entryToDelete) return;
          const id = entryToDelete.id;
          setEntryToDelete(null);
          void deleteEntry(id);
        }}
      />

      <ConfirmDialog
        visible={isExitConfirmVisible}
        title="Thoát biểu mẫu?"
        message="Các thay đổi chưa lưu sẽ bị mất."
        confirmLabel="Thoát"
        destructive
        onCancel={() => setIsExitConfirmVisible(false)}
        onConfirm={() => {
          setIsExitConfirmVisible(false);
          setIsFormVisible(false);
        }}
      />
    </View>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  placeholder?: string;
  maxLength?: number;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric';
}

function Field({ label, value, onChange, error, placeholder, maxLength, multiline = false, keyboardType = 'default' }: FieldProps) {
  const { memoryGalleryColors: gallery, typography: typo, spacing, radius } = useAppTheme();
  return (
    <View style={{ marginTop: spacing.md }}>
      <View style={styles.fieldLabelRow}>
        <Text style={[typo.labelLarge, { color: gallery.text, flexShrink: 1 }]}>{label}</Text>
        {maxLength ? <Text style={[typo.labelSmall, { color: gallery.placeholder }]}>{value.length}/{maxLength}</Text> : null}
      </View>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={gallery.placeholder}
        maxLength={maxLength}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'auto'}
        keyboardType={keyboardType}
        style={[
          multiline ? styles.textArea : styles.input,
          {
            backgroundColor: gallery.surfaceMuted,
            borderColor: error ? '#DC2626' : gallery.border,
            color: gallery.text,
            borderRadius: radius.md,
          },
        ]}
      />
      {error ? <Text style={[typo.bodySmall, { color: '#DC2626', marginTop: 4 }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  header: { paddingHorizontal: 24, paddingBottom: 14, borderBottomWidth: 1 },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  embeddedControls: { paddingHorizontal: 24, paddingBottom: 12 },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  adminBadge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  search: { height: 48, marginTop: 14, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
  searchInput: { flex: 1, minWidth: 0, marginHorizontal: 10 },
  filterChip: { minHeight: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  errorBanner: { marginHorizontal: 24, marginTop: 12, borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'center' },
  listHeading: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 24, marginTop: 18, marginBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  countBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  entryCard: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: 12, borderWidth: 1, borderRadius: 16, flexDirection: 'row', alignItems: 'center' },
  entryImage: { width: 72, height: 72, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  entryImageContent: { width: '100%', height: '100%' },
  entryContent: { flex: 1, minWidth: 0, marginHorizontal: 12 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 6 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  entryActions: { gap: 16, alignItems: 'center' },
  fab: { position: 'absolute', right: 24, bottom: 24, width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  modalContainer: { flex: 1 },
  modalHeader: { paddingHorizontal: 24, paddingBottom: 12, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center' },
  imageSection: { padding: 16, borderWidth: 1, borderRadius: 20 },
  imagePicker: { width: '100%', maxWidth: 280, aspectRatio: 1, alignSelf: 'center', marginTop: 12, borderWidth: 1, borderStyle: 'dashed', borderRadius: 16, overflow: 'hidden' },
  imagePreview: { width: '100%', height: '100%' },
  imagePlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  uploadOverlay: { position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  imageActions: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  smallAction: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  formSection: { marginTop: 16, padding: 16, borderWidth: 1, borderRadius: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { minHeight: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  addSpeciesRow: { marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  inlineInput: { flexGrow: 1, flexBasis: 180, minWidth: 0, height: 42, paddingHorizontal: 12, borderWidth: 1, borderRadius: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  fieldLabelRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  input: { height: 52, marginTop: 8, paddingHorizontal: 14, borderWidth: 1 },
  textArea: { minHeight: 112, marginTop: 8, paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1 },
  sectionCard: { marginTop: 12, borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  sectionHeader: { minHeight: 64, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center' },
  sectionNumber: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  sectionBody: { paddingHorizontal: 14, paddingBottom: 14 },
  saveBar: { paddingHorizontal: 24, paddingTop: 10, borderTopWidth: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  secondaryButton: { minHeight: 46, flexGrow: 1, flexBasis: 140, minWidth: 0, borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  primaryButton: { minHeight: 46, flexGrow: 1, flexBasis: 140, minWidth: 0, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
});
