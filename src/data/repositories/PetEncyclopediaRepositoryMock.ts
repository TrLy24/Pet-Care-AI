import type {
  CreatePetEncyclopediaEntryInput,
  EncyclopediaFilterParams,
  EncyclopediaSectionKey,
  EncyclopediaSpecies,
  EncyclopediaSpeciesOption,
  PetEncyclopediaEntry,
  UpdatePetEncyclopediaEntryInput,
} from '@/domain/entities/PetEncyclopedia';
import type { AuthRepository } from '@/domain/repositories/AuthRepository';
import type { PetEncyclopediaRepository } from '@/domain/repositories/PetEncyclopediaRepository';
import { normalizeSearchText } from '@/domain/services/normalizeSearchText';

const SECTION_KEYS: EncyclopediaSectionKey[] = [
  'basic_info',
  'appearance',
  'temperament',
  'nutrition',
  'care',
  'health',
  'habitat',
];

const SECTION_TITLES: Record<EncyclopediaSectionKey, string> = {
  basic_info: 'Thông tin cơ bản',
  appearance: 'Ngoại hình',
  temperament: 'Tính cách',
  nutrition: 'Dinh dưỡng',
  care: 'Chăm sóc',
  health: 'Sức khỏe',
  habitat: 'Môi trường sống',
};

const sharedSpecies: EncyclopediaSpeciesOption[] = [
  { id: 'species-dog', code: 'dog', labelVi: 'Chó', sortOrder: 1 },
  { id: 'species-cat', code: 'cat', labelVi: 'Mèo', sortOrder: 2 },
  { id: 'species-bird', code: 'bird', labelVi: 'Chim', sortOrder: 3 },
  { id: 'species-other', code: 'other', labelVi: 'Khác', sortOrder: 4 },
];

function createSeedEntries(): PetEncyclopediaEntry[] {
  const dogContent: Record<EncyclopediaSectionKey, string> = {
    basic_info: 'Nguồn gốc Scotland; thân thiện, thông minh và trung thành.',
    appearance: 'Cân nặng 25–34 kg; lông kép dày và màu vàng.',
    temperament: 'Kiên nhẫn với trẻ nhỏ và hòa đồng với vật nuôi khác.',
    nutrition: 'Thức ăn giàu protein chất lượng cao, chia 2 bữa mỗi ngày.',
    care: 'Chải lông 3–4 lần/tuần và vận động 45–60 phút mỗi ngày.',
    health: 'Theo dõi dysplasia khớp hông, bệnh tim và ung thư.',
    habitat: 'Cần không gian vận động và tránh nhiệt độ cực đoan.',
  };
  const catContent: Record<EncyclopediaSectionKey, string> = {
    basic_info: 'Giống mèo nhà phổ biến với tính cách điềm tĩnh.',
    appearance: 'Kích thước trung bình, thân chắc và bộ lông dày.',
    temperament: 'Trung thành, ít gây rối và thích thói quen ổn định.',
    nutrition: 'Thức ăn giàu protein, kiểm soát calo để tránh thừa cân.',
    care: 'Chải lông, vệ sinh răng, tai và móng định kỳ.',
    health: 'Theo dõi bệnh tim, thừa cân và viêm nha chu.',
    habitat: 'Phù hợp nhà trong nhà với khu vực nghỉ và chơi.',
  };
  return [
    makeEntry('mock-breed-golden', 'dog', 'Golden Retriever', 'Golden Retriever', 'Giống chó thân thiện, thông minh và trung thành.', dogContent),
    makeEntry('mock-breed-poodle', 'dog', 'Poodle', 'Poodle', 'Thông minh, nhanh nhẹn và dễ huấn luyện.', dogContent),
    makeEntry('mock-breed-persian', 'cat', 'Persian', 'Mèo Ba Tư', 'Dịu dàng, điềm tĩnh và có bộ lông dài bồng bềnh.', catContent),
    makeEntry('mock-breed-british', 'cat', 'British Shorthair', 'Mèo Anh lông ngắn', 'Điềm tĩnh, trung thành và thích môi trường ổn định.', catContent),
  ];
}

const sharedEntries: PetEncyclopediaEntry[] = createSeedEntries();

function validateSections(sections: CreatePetEncyclopediaEntryInput['sections']): void {
  if (sections.length !== SECTION_KEYS.length) {
    throw new Error('Sổ nghiên cứu phải có đủ 7 mục nội dung.');
  }
  const keys = new Set(sections.map((section) => section.key));
  if (SECTION_KEYS.some((key) => !keys.has(key))) {
    throw new Error('Các mục nội dung sổ nghiên cứu không hợp lệ.');
  }
  if (sections.some((section) => !section.title.trim() || !section.content.trim())) {
    throw new Error('Mỗi mục nội dung phải có tiêu đề và nội dung.');
  }
}

function makeSections(
  breedId: string,
  now: string,
  content: Record<EncyclopediaSectionKey, string>,
): PetEncyclopediaEntry['sections'] {
  return SECTION_KEYS.map((key, index) => ({
    id: `mock-section-${breedId}-${key}`,
    breedId,
    key,
    title: SECTION_TITLES[key],
    content: content[key],
    imagePath: null,
    imageUrl: null,
    sortOrder: index + 1,
    createdAt: now,
    updatedAt: now,
  }));
}

function makeEntry(
  id: string,
  species: EncyclopediaSpecies,
  nameEn: string,
  nameVi: string,
  description: string,
  content: Record<EncyclopediaSectionKey, string>,
): PetEncyclopediaEntry {
  const now = new Date().toISOString();
  return {
    id,
    species,
    nameEn,
    nameVi,
    scientificName: species === 'dog' ? 'Canis lupus familiaris' : 'Felis catus',
    description,
    imagePath: null,
    imageUrl: null,
    sizeCategory: 'medium',
    typicalWeightMinKg: species === 'dog' ? 25 : 4,
    typicalWeightMaxKg: species === 'dog' ? 34 : 7,
    commonHealthIssues: species === 'dog' ? ['Dysplasia khớp', 'Bệnh tim'] : ['Thừa cân', 'Viêm nha chu'],
    sections: makeSections(id, now, content),
    createdAt: now,
    updatedAt: now,
  };
}

export class PetEncyclopediaRepositoryMock implements PetEncyclopediaRepository {
  constructor(private readonly authRepository: AuthRepository) {
    // Shared module-level state keeps Admin and Client data in one in-memory session.
  }

  private async requireAdmin(): Promise<void> {
    const user = await this.authRepository.getCurrentUser();
    if (!user || user.role !== 'admin') {
      throw new Error('Chỉ quản trị viên mới được thay đổi nội dung sổ nghiên cứu.');
    }
  }

  async getEntries(params?: EncyclopediaFilterParams): Promise<PetEncyclopediaEntry[]> {
    const query = normalizeSearchText(params?.search ?? '');
    return sharedEntries.filter((entry) => {
      if (params?.species && params.species !== 'all' && entry.species !== params.species) {
        return false;
      }
      if (!query) return true;
      return (
        normalizeSearchText(entry.nameVi).includes(query)
        || normalizeSearchText(entry.nameEn).includes(query)
        || normalizeSearchText(entry.description ?? '').includes(query)
        || normalizeSearchText(
          sharedSpecies.find((item) => item.code === entry.species)?.labelVi ?? '',
        ).includes(query)
        || entry.sections.some((section) =>
          normalizeSearchText(`${section.title} ${section.content}`).includes(query),
        )
      );
    }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getSpecies(): Promise<EncyclopediaSpeciesOption[]> {
    return [...sharedSpecies];
  }

  async createSpecies(labelVi: string): Promise<EncyclopediaSpeciesOption> {
    await this.requireAdmin();
    const normalized = labelVi.trim();
    if (!normalized) throw new Error('Tên loài không được để trống.');
    const existing = sharedSpecies.find(
      (item) => item.labelVi.toLowerCase() === normalized.toLowerCase(),
    );
    if (existing) return existing;
    const code = normalized
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 30) || `species_${Date.now()}`;
    const item: EncyclopediaSpeciesOption = {
      id: `species-${Date.now()}`,
      code,
      labelVi: normalized,
      sortOrder: sharedSpecies.length + 1,
    };
    sharedSpecies.push(item);
    return item;
  }

  async getEntryById(id: string): Promise<PetEncyclopediaEntry | null> {
    return sharedEntries.find((entry) => entry.id === id) ?? null;
  }

  async createEntry(input: CreatePetEncyclopediaEntryInput): Promise<PetEncyclopediaEntry> {
    await this.requireAdmin();
    validateSections(input.sections);
    const duplicate = sharedEntries.find(
      (entry) =>
        entry.species === input.species
        && entry.nameVi.trim().toLowerCase() === input.nameVi.trim().toLowerCase(),
    );
    if (duplicate) {
      throw new Error('Tên giống này đã tồn tại trong loài đã chọn.');
    }
    const now = new Date().toISOString();
    const id = `mock-breed-${Date.now()}`;
    const entry: PetEncyclopediaEntry = {
      id,
      species: input.species,
      nameEn: input.nameEn.trim(),
      nameVi: input.nameVi.trim(),
      scientificName: input.scientificName?.trim() || null,
      description: input.description?.trim() || null,
      imagePath: input.imageUri ?? input.imagePath ?? null,
      imageUrl: input.imageUri ?? input.imagePath ?? null,
      sizeCategory: input.sizeCategory ?? null,
      typicalWeightMinKg: input.typicalWeightMinKg ?? null,
      typicalWeightMaxKg: input.typicalWeightMaxKg ?? null,
      commonHealthIssues: input.commonHealthIssues ?? [],
      sections: input.sections.map((section, index) => ({
        id: `mock-section-${id}-${section.key}`,
        breedId: id,
        key: section.key,
        title: section.title.trim(),
        content: section.content.trim(),
        imagePath: section.imagePath ?? null,
        imageUrl: section.imagePath ?? null,
        sortOrder: index + 1,
        createdAt: now,
        updatedAt: now,
      })),
      createdAt: now,
      updatedAt: now,
    };
    sharedEntries.push(entry);
    return entry;
  }

  async updateEntry(
    id: string,
    input: UpdatePetEncyclopediaEntryInput,
  ): Promise<PetEncyclopediaEntry> {
    await this.requireAdmin();
    if (input.sections) validateSections(input.sections);
    const entry = sharedEntries.find((item) => item.id === id);
    if (!entry) throw new Error('Không tìm thấy nội dung sổ nghiên cứu.');
    const nextNameVi = input.nameVi?.trim() ?? entry.nameVi;
    const nextSpecies = input.species ?? entry.species;
    const duplicate = sharedEntries.find(
      (item) =>
        item.id !== id
        && item.species === nextSpecies
        && item.nameVi.trim().toLowerCase() === nextNameVi.toLowerCase(),
    );
    if (duplicate) {
      throw new Error('Tên giống này đã tồn tại trong loài đã chọn.');
    }
    const now = new Date().toISOString();
    Object.assign(entry, {
      species: input.species ?? entry.species,
      nameEn: input.nameEn?.trim() ?? entry.nameEn,
      nameVi: input.nameVi?.trim() ?? entry.nameVi,
      scientificName: input.scientificName !== undefined
        ? input.scientificName?.trim() || null
        : entry.scientificName,
      description: input.description !== undefined
        ? input.description?.trim() || null
        : entry.description,
      imagePath: input.removeImage
        ? null
        : input.imageUri ?? (input.imagePath !== undefined ? input.imagePath : entry.imagePath),
      imageUrl: input.removeImage
        ? null
        : input.imageUri ?? (input.imagePath !== undefined ? input.imagePath : entry.imageUrl),
      sizeCategory: input.sizeCategory !== undefined ? input.sizeCategory : entry.sizeCategory,
      typicalWeightMinKg: input.typicalWeightMinKg !== undefined
        ? input.typicalWeightMinKg
        : entry.typicalWeightMinKg,
      typicalWeightMaxKg: input.typicalWeightMaxKg !== undefined
        ? input.typicalWeightMaxKg
        : entry.typicalWeightMaxKg,
      commonHealthIssues: input.commonHealthIssues ?? entry.commonHealthIssues,
      updatedAt: now,
    });
    if (input.sections) {
      entry.sections = input.sections.map((section, index) => ({
        id: `mock-section-${id}-${section.key}`,
        breedId: id,
        key: section.key,
        title: section.title.trim(),
        content: section.content.trim(),
        imagePath: section.imagePath ?? null,
        imageUrl: section.imagePath ?? null,
        sortOrder: index + 1,
        createdAt: entry.createdAt,
        updatedAt: now,
      }));
    }
    return entry;
  }

  async deleteEntry(id: string): Promise<void> {
    await this.requireAdmin();
    const index = sharedEntries.findIndex((entry) => entry.id === id);
    if (index < 0) throw new Error('Không tìm thấy nội dung sổ nghiên cứu.');
    sharedEntries.splice(index, 1);
  }
}
