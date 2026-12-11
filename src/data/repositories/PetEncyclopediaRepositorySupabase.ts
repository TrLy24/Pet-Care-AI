import type {
  CreatePetEncyclopediaEntryInput,
  EncyclopediaFilterParams,
  EncyclopediaSection,
  EncyclopediaSectionKey,
  EncyclopediaSpecies,
  EncyclopediaSpeciesOption,
  PetEncyclopediaEntry,
  UpdatePetEncyclopediaEntryInput,
} from '@/domain/entities/PetEncyclopedia';
import type { PetEncyclopediaRepository } from '@/domain/repositories/PetEncyclopediaRepository';
import { getDatabase } from '../local/database';
import { PetEncyclopediaDao } from '../local/PetEncyclopediaDao';
import { generateUUID } from '../local/uuid';
import { createSignedImageUrl, removeStoredImages, uploadImage } from '../services/ImageUploadService';
import { supabase } from '../remote/supabaseClient';
import { isSupabaseNetworkError, mapSupabaseError } from '../remote/supabaseErrors';
import {
  DEFAULT_ENCYCLOPEDIA_SPECIES,
  getEncyclopediaSpeciesLabel,
} from '@/domain/services/encyclopediaSpecies';
import { normalizeSearchText } from '@/domain/services/normalizeSearchText';

interface DbBreedRow {
  id: string;
  species: EncyclopediaSpecies;
  name_en: string;
  name_vi: string;
  scientific_name: string | null;
  size_category: 'toy' | 'small' | 'medium' | 'large' | 'giant' | null;
  typical_weight_min_kg: number | null;
  typical_weight_max_kg: number | null;
  description: string | null;
  common_health_issues: unknown;
  image_url: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface DbSectionRow {
  id: string;
  breed_id: string;
  section_key: EncyclopediaSectionKey;
  title: string;
  content: string;
  image_path: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface DbBreedWithSections extends DbBreedRow {
  breed_encyclopedia_sections: DbSectionRow[];
}

const signedImageCache = new Map<string, { url: string; expiresAt: number }>();

async function getSignedImageUrl(path: string): Promise<string | null> {
  const cached = signedImageCache.get(path);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.url;
  }
  const url = await createSignedImageUrl('encyclopedia-images', path);
  if (url) {
    signedImageCache.set(path, {
      url,
      expiresAt: Date.now() + 55 * 60 * 1000,
    });
  }
  return url;
}

const SECTION_KEYS: EncyclopediaSectionKey[] = [
  'basic_info',
  'appearance',
  'temperament',
  'nutrition',
  'care',
  'health',
  'habitat',
];

const SECTION_ORDER: Record<EncyclopediaSectionKey, number> = {
  basic_info: 1,
  appearance: 2,
  temperament: 3,
  nutrition: 4,
  care: 5,
  health: 6,
  habitat: 7,
};

function parseHealthIssues(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function validateSections(
  sections: CreatePetEncyclopediaEntryInput['sections'] | UpdatePetEncyclopediaEntryInput['sections'],
): void {
  if (!sections || sections.length !== SECTION_KEYS.length) {
    throw new Error('Sổ nghiên cứu phải có đủ 7 mục nội dung.');
  }
  const keys = new Set(sections.map((section) => section.key));
  if (keys.size !== SECTION_KEYS.length || SECTION_KEYS.some((key) => !keys.has(key))) {
    throw new Error('Các mục nội dung sổ nghiên cứu không hợp lệ.');
  }
  for (const section of sections) {
    if (!section.title.trim() || !section.content.trim()) {
      throw new Error('Mỗi mục nội dung phải có tiêu đề và nội dung.');
    }
  }
}

async function mapSection(row: DbSectionRow): Promise<EncyclopediaSection> {
  const imageUrl = row.image_path
    ? await getSignedImageUrl(row.image_path)
    : null;
  return {
    id: row.id,
    breedId: row.breed_id,
    key: row.section_key,
    title: row.title,
    content: row.content,
    imagePath: row.image_path,
    imageUrl,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function mapEntry(row: DbBreedWithSections): Promise<PetEncyclopediaEntry> {
  const imageUrl = row.image_url
    ? await getSignedImageUrl(row.image_url)
    : null;
  const sections = await Promise.all(
    row.breed_encyclopedia_sections
      .filter((section) => section.deleted_at === null)
      .map(mapSection),
  );
  return {
    id: row.id,
    species: row.species,
    nameEn: row.name_en,
    nameVi: row.name_vi,
    scientificName: row.scientific_name,
    description: row.description,
    imagePath: row.image_url,
    imageUrl,
    sizeCategory: row.size_category,
    typicalWeightMinKg: row.typical_weight_min_kg,
    typicalWeightMaxKg: row.typical_weight_max_kg,
    commonHealthIssues: parseHealthIssues(row.common_health_issues),
    sections: sections.sort((a, b) => a.sortOrder - b.sortOrder),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function cacheEntries(entries: PetEncyclopediaEntry[]): Promise<void> {
  try {
    const db = await getDatabase();
    await new PetEncyclopediaDao(db).saveEntries(entries);
  } catch (error) {
    console.warn('[PetEncyclopediaRepository] Failed to cache entries:', error);
  }
}

async function cacheSpecies(species: EncyclopediaSpeciesOption[]): Promise<void> {
  try {
    const db = await getDatabase();
    await new PetEncyclopediaDao(db).saveSpecies(species);
  } catch (error) {
    console.warn('[PetEncyclopediaRepository] Failed to cache species:', error);
  }
}

async function deleteCachedEntry(id: string): Promise<void> {
  try {
    const db = await getDatabase();
    await new PetEncyclopediaDao(db).deleteEntry(id);
  } catch (error) {
    console.warn('[PetEncyclopediaRepository] Failed to delete cached entry:', error);
  }
}

async function readCachedSpecies(): Promise<EncyclopediaSpeciesOption[]> {
  try {
    const db = await getDatabase();
    const cached = await new PetEncyclopediaDao(db).getSpecies();
    return cached.length > 0 ? cached : DEFAULT_ENCYCLOPEDIA_SPECIES;
  } catch (error) {
    console.warn('[PetEncyclopediaRepository] Failed to read species cache:', error);
    return DEFAULT_ENCYCLOPEDIA_SPECIES;
  }
}

async function readCachedEntries(): Promise<PetEncyclopediaEntry[]> {
  try {
    const db = await getDatabase();
    return await new PetEncyclopediaDao(db).getEntries();
  } catch (error) {
    console.warn('[PetEncyclopediaRepository] Failed to read entries cache:', error);
    return [];
  }
}

async function readCachedEntryById(id: string): Promise<PetEncyclopediaEntry | null> {
  try {
    const db = await getDatabase();
    return await new PetEncyclopediaDao(db).getById(id);
  } catch (error) {
    console.warn('[PetEncyclopediaRepository] Failed to read entry cache:', error);
    return null;
  }
}

function toOfflineMutationError(error: unknown, fallbackMessage: string): Error {
  if (error instanceof Error && error.message.includes('Không tìm thấy')) {
    return error;
  }
  console.warn('[PetEncyclopediaRepository] Offline SQLite mutation failed:', error);
  return new Error(fallbackMessage);
}

async function hydrateCachedEntries(entries: PetEncyclopediaEntry[]): Promise<PetEncyclopediaEntry[]> {
  return Promise.all(entries.map(async (entry) => ({
    ...entry,
    imageUrl: entry.imagePath
      ? await getSignedImageUrl(entry.imagePath)
      : null,
    sections: await Promise.all(entry.sections.map(async (section) => ({
      ...section,
      imageUrl: section.imagePath
        ? await getSignedImageUrl(section.imagePath)
        : null,
    }))),
  })));
}

export class PetEncyclopediaRepositorySupabase implements PetEncyclopediaRepository {
  async getSpecies(): Promise<EncyclopediaSpeciesOption[]> {
    try {
      const { data, error } = await supabase
        .from('encyclopedia_species')
        .select('id, code, label_vi, sort_order')
        .is('deleted_at', null)
        .order('sort_order', { ascending: true });
      if (error) throw new Error(mapSupabaseError(error));
      const species = ((data ?? []) as {
        id: string;
        code: string;
        label_vi: string;
        sort_order: number;
      }[]).map((item) => ({
        id: item.id,
        code: item.code,
        labelVi: item.label_vi,
        sortOrder: item.sort_order,
      }));
      await cacheSpecies(species);
      return species;
    } catch (error) {
      if (!isSupabaseNetworkError(error)) throw error;
      return readCachedSpecies();
    }
  }

  async createSpecies(labelVi: string): Promise<EncyclopediaSpeciesOption> {
    const normalized = labelVi.trim();
    if (!normalized) throw new Error('Tên loài không được để trống.');
    const code = normalized
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 30);
    if (!code) throw new Error('Tên loài không hợp lệ.');

    try {
      const { data: lastSpecies, error: lastSpeciesError } = await supabase
        .from('encyclopedia_species')
        .select('sort_order')
        .is('deleted_at', null)
        .order('sort_order', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (lastSpeciesError) throw new Error(mapSupabaseError(lastSpeciesError));

      const { data, error } = await supabase
        .from('encyclopedia_species')
        .insert({
          code,
          label_vi: normalized,
          sort_order: (lastSpecies?.sort_order ?? 0) + 1,
        })
        .select('id, code, label_vi, sort_order')
        .single();
      if (error) {
        if (error.code === '23505') {
          throw new Error('Loài này đã tồn tại.');
        }
        throw new Error(mapSupabaseError(error));
      }
      const item = {
        id: data.id,
        code: data.code,
        labelVi: data.label_vi,
        sortOrder: data.sort_order,
      };
      await cacheSpecies([item]);
      return item;
    } catch (error) {
      if (!isSupabaseNetworkError(error)) throw error;
      const local = await readCachedSpecies();
      const existing = local.find((item) => item.labelVi.toLowerCase() === normalized.toLowerCase());
      if (existing) return existing;
      throw new Error('Không thể tạo loài mới khi đang ngoại tuyến.');
    }
  }

  async getEntries(params?: EncyclopediaFilterParams): Promise<PetEncyclopediaEntry[]> {
    try {
      let query = supabase
        .from('breeds')
        .select('*, breed_encyclopedia_sections(*)')
        .is('deleted_at', null)
        .order('updated_at', { ascending: false });

      if (params?.species && params.species !== 'all') {
        query = query.eq('species', params.species);
      }
      const { data, error } = await query;
      if (error) throw new Error(mapSupabaseError(error));
      const entries = await Promise.all(
        ((data ?? []) as DbBreedWithSections[]).map(mapEntry),
      );
      const normalizedQuery = normalizeSearchText(params?.search ?? '');
      const filteredEntries = normalizedQuery
        ? entries.filter((entry) =>
            normalizeSearchText([
              entry.nameVi,
              entry.nameEn,
              entry.description ?? '',
              entry.species,
              getEncyclopediaSpeciesLabel(entry.species),
              ...entry.sections.flatMap((section) => [section.title, section.content]),
            ].join(' ')).includes(normalizedQuery),
          )
        : entries;
      await cacheEntries(entries);
      return filteredEntries;
    } catch (error) {
      if (!isSupabaseNetworkError(error)) throw error;
      const entries = await readCachedEntries();
      const query = normalizeSearchText(params?.search ?? '');
      const filtered = entries.filter((entry) => {
        if (params?.species && params.species !== 'all' && entry.species !== params.species) {
          return false;
        }
        if (!query) return true;
        return (
          normalizeSearchText([
            entry.nameVi,
            entry.nameEn,
            entry.description ?? '',
            entry.species,
            getEncyclopediaSpeciesLabel(entry.species),
            ...entry.sections.flatMap((section) => [section.title, section.content]),
          ].join(' ')).includes(query)
        );
      });
      return hydrateCachedEntries(filtered);
    }
  }

  async getEntryById(id: string): Promise<PetEncyclopediaEntry | null> {
    try {
      const { data, error } = await supabase
        .from('breeds')
        .select('*, breed_encyclopedia_sections(*)')
        .eq('id', id)
        .is('deleted_at', null)
        .single();
      if (error || !data) return null;
      const entry = await mapEntry(data as DbBreedWithSections);
      await cacheEntries([entry]);
      return entry;
    } catch (error) {
      if (!isSupabaseNetworkError(error)) throw error;
      const entry = await readCachedEntryById(id);
      return entry ? (await hydrateCachedEntries([entry]))[0] : null;
    }
  }

  async createEntry(input: CreatePetEncyclopediaEntryInput): Promise<PetEncyclopediaEntry> {
    validateSections(input.sections);
    const breedId = generateUUID();
    const now = new Date().toISOString();
    let uploadedImagePath: string | null = null;

    try {
      if (input.imageUri) {
        const fileName = input.imageName || `encyclopedia-${breedId}.jpg`;
        uploadedImagePath = `encyclopedia/${breedId}/${fileName}`;
        const mimeType = fileName.toLowerCase().endsWith('.png')
          ? 'image/png'
          : fileName.toLowerCase().endsWith('.webp')
            ? 'image/webp'
            : 'image/jpeg';
        await uploadImage('encyclopedia-images', uploadedImagePath, {
          uri: input.imageUri,
          name: fileName,
          mimeType,
        });
      }

      const { data, error } = await supabase
        .from('breeds')
        .insert({
          id: breedId,
          species: input.species,
          name_en: input.nameEn.trim(),
          name_vi: input.nameVi.trim(),
          scientific_name: input.scientificName?.trim() || null,
          size_category: input.sizeCategory ?? null,
          typical_weight_min_kg: input.typicalWeightMinKg ?? null,
          typical_weight_max_kg: input.typicalWeightMaxKg ?? null,
          description: input.description?.trim() || null,
          common_health_issues: input.commonHealthIssues ?? [],
          image_url: uploadedImagePath ?? input.imagePath ?? null,
          created_at: now,
          updated_at: now,
        })
        .select('*')
        .single();
      if (error) {
        if (error.code === '23505') {
          throw new Error('Tên giống này đã tồn tại trong loài đã chọn.');
        }
        throw new Error(mapSupabaseError(error));
      }
      if (!data) throw new Error('Không thể tạo nội dung sổ nghiên cứu.');

      const sectionRows = input.sections.map((section) => ({
        id: generateUUID(),
        breed_id: breedId,
        section_key: section.key,
        title: section.title.trim(),
        content: section.content.trim(),
        image_path: section.imagePath ?? null,
        sort_order: SECTION_ORDER[section.key],
        created_at: now,
        updated_at: now,
        deleted_at: null,
      }));
      const { error: sectionError } = await supabase
        .from('breed_encyclopedia_sections')
        .insert(sectionRows);
      if (sectionError) {
        await supabase
          .from('breeds')
          .update({ deleted_at: now, updated_at: now })
          .eq('id', breedId);
        throw new Error(mapSupabaseError(sectionError));
      }

      const entry = await mapEntry({
        ...(data as DbBreedRow),
        breed_encyclopedia_sections: sectionRows,
      });
      await cacheEntries([entry]);
      return entry;
    } catch (error) {
      if (uploadedImagePath && !isSupabaseNetworkError(error)) {
        await removeStoredImages('encyclopedia-images', [uploadedImagePath]);
      }
      if (!isSupabaseNetworkError(error)) throw error;
      try {
        const db = await getDatabase();
        return await new PetEncyclopediaDao(db).createEntry(input);
      } catch (cacheError) {
        throw toOfflineMutationError(
          cacheError,
          'Không thể lưu nội dung sổ nghiên cứu ngoại tuyến. Vui lòng thử lại khi có mạng.',
        );
      }
    }
  }

  async updateEntry(
    id: string,
    input: UpdatePetEncyclopediaEntryInput,
  ): Promise<PetEncyclopediaEntry> {
    if (input.sections) validateSections(input.sections);
    let uploadedImagePath: string | null = null;

    try {
      const updatePayload: Partial<DbBreedRow> = {};
      const { data: existingBreed, error: existingBreedError } = await supabase
        .from('breeds')
        .select('image_url')
        .eq('id', id)
        .is('deleted_at', null)
        .single();
      if (existingBreedError || !existingBreed) {
        throw new Error(mapSupabaseError(existingBreedError));
      }

      if (input.removeImage) {
        updatePayload.image_url = null;
      } else if (input.imageUri) {
        const fileName = input.imageName || `encyclopedia-${id}.jpg`;
        uploadedImagePath = `encyclopedia/${id}/${fileName}`;
        const mimeType = fileName.toLowerCase().endsWith('.png')
          ? 'image/png'
          : fileName.toLowerCase().endsWith('.webp')
            ? 'image/webp'
            : 'image/jpeg';
        await uploadImage('encyclopedia-images', uploadedImagePath, {
          uri: input.imageUri,
          name: fileName,
          mimeType,
        });
        updatePayload.image_url = uploadedImagePath;
      }

      if (input.species !== undefined) updatePayload.species = input.species;
      if (input.nameEn !== undefined) updatePayload.name_en = input.nameEn.trim();
      if (input.nameVi !== undefined) updatePayload.name_vi = input.nameVi.trim();
      if (input.scientificName !== undefined) {
        updatePayload.scientific_name = input.scientificName?.trim() || null;
      }
      if (input.description !== undefined) {
        updatePayload.description = input.description?.trim() || null;
      }
      if (
        input.imagePath !== undefined
        && !input.removeImage
        && !input.imageUri
      ) {
        updatePayload.image_url = input.imagePath;
      }
      if (input.sizeCategory !== undefined) updatePayload.size_category = input.sizeCategory;
      if (input.typicalWeightMinKg !== undefined) {
        updatePayload.typical_weight_min_kg = input.typicalWeightMinKg;
      }
      if (input.typicalWeightMaxKg !== undefined) {
        updatePayload.typical_weight_max_kg = input.typicalWeightMaxKg;
      }
      if (input.commonHealthIssues !== undefined) {
        updatePayload.common_health_issues = input.commonHealthIssues;
      }

      const { data, error } = await supabase
        .from('breeds')
        .update(updatePayload)
        .eq('id', id)
        .is('deleted_at', null)
        .select('*')
        .single();
      if (error) {
        if (error.code === '23505') {
          throw new Error('Tên giống này đã tồn tại trong loài đã chọn.');
        }
        throw new Error(mapSupabaseError(error));
      }
      if (!data) throw new Error('Không thể cập nhật nội dung sổ nghiên cứu.');

      let sectionRows: DbSectionRow[] = [];
      if (input.sections) {
        const { data: existingSections, error: existingError } = await supabase
          .from('breed_encyclopedia_sections')
          .select('id, section_key')
          .eq('breed_id', id)
          .is('deleted_at', null);
        if (existingError) throw new Error(mapSupabaseError(existingError));
        const idByKey = new Map(
          ((existingSections ?? []) as { id: string; section_key: EncyclopediaSectionKey }[])
            .map((section) => [section.section_key, section.id]),
        );
        const now = new Date().toISOString();
        sectionRows = input.sections.map((section) => ({
          id: idByKey.get(section.key) ?? generateUUID(),
          breed_id: id,
          section_key: section.key,
          title: section.title.trim(),
          content: section.content.trim(),
          image_path: section.imagePath ?? null,
          sort_order: SECTION_ORDER[section.key],
          created_at: now,
          updated_at: now,
          deleted_at: null,
        }));
        const { error: sectionError } = await supabase
          .from('breed_encyclopedia_sections')
          .upsert(sectionRows, { onConflict: 'breed_id,section_key' });
        if (sectionError) throw new Error(mapSupabaseError(sectionError));
      } else {
        const { data: sections, error: sectionError } = await supabase
          .from('breed_encyclopedia_sections')
          .select('*')
          .eq('breed_id', id)
          .is('deleted_at', null);
        if (sectionError) throw new Error(mapSupabaseError(sectionError));
        sectionRows = (sections ?? []) as DbSectionRow[];
      }

      const entry = await mapEntry({
        ...(data as DbBreedRow),
        breed_encyclopedia_sections: sectionRows,
      });
      const previousImagePath = (existingBreed as { image_url: string | null }).image_url;
      if (
        previousImagePath
        && previousImagePath !== updatePayload.image_url
        && (input.removeImage || input.imageUri)
      ) {
        await removeStoredImages('encyclopedia-images', [previousImagePath]);
      }
      await cacheEntries([entry]);
      return entry;
    } catch (error) {
      if (uploadedImagePath && !isSupabaseNetworkError(error)) {
        await removeStoredImages('encyclopedia-images', [uploadedImagePath]);
      }
      if (!isSupabaseNetworkError(error)) throw error;
      try {
        const db = await getDatabase();
        return await new PetEncyclopediaDao(db).updateEntry(id, input);
      } catch (cacheError) {
        throw toOfflineMutationError(
          cacheError,
          'Không thể cập nhật nội dung sổ nghiên cứu ngoại tuyến. Vui lòng thử lại khi có mạng.',
        );
      }
    }
  }

  async deleteEntry(id: string): Promise<void> {
    try {
      const { data: breed, error: breedError } = await supabase
        .from('breeds')
        .select('image_url')
        .eq('id', id)
        .is('deleted_at', null)
        .single();
      if (breedError || !breed) throw new Error(mapSupabaseError(breedError));

      const { data: sections, error: sectionError } = await supabase
        .from('breed_encyclopedia_sections')
        .select('image_path')
        .eq('breed_id', id)
        .is('deleted_at', null);
      if (sectionError) throw new Error(mapSupabaseError(sectionError));

      const now = new Date().toISOString();
      const { error } = await supabase
        .from('breeds')
        .update({ deleted_at: now, updated_at: now })
        .eq('id', id);
      if (error) throw new Error(mapSupabaseError(error));

      const { error: sectionDeleteError } = await supabase
        .from('breed_encyclopedia_sections')
        .update({ deleted_at: now, updated_at: now })
        .eq('breed_id', id);
      if (sectionDeleteError) throw new Error(mapSupabaseError(sectionDeleteError));

      const imagePaths = [
        ...(breed.image_url ? [(breed as { image_url: string }).image_url] : []),
        ...((sections ?? []) as { image_path: string | null }[])
          .map((section) => section.image_path)
          .filter((path): path is string => Boolean(path)),
      ];
      await removeStoredImages('encyclopedia-images', imagePaths);
      await deleteCachedEntry(id);
    } catch (error) {
      if (!isSupabaseNetworkError(error)) throw error;
      try {
        const db = await getDatabase();
        await new PetEncyclopediaDao(db).deleteEntry(id);
      } catch (cacheError) {
        throw toOfflineMutationError(
          cacheError,
          'Không thể xóa nội dung sổ nghiên cứu ngoại tuyến. Vui lòng thử lại khi có mạng.',
        );
      }
    }
  }
}
