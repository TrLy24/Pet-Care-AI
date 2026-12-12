export interface EncyclopediaSpeciesOption {
  id: string;
  code: string;
  labelVi: string;
  sortOrder: number;
}

export type EncyclopediaSpecies = 'dog' | 'cat' | 'bird' | 'other' | (string & {});

export type EncyclopediaSectionKey =
  | 'basic_info'
  | 'appearance'
  | 'temperament'
  | 'nutrition'
  | 'care'
  | 'health'
  | 'habitat';

export interface EncyclopediaSection {
  id: string;
  breedId: string;
  key: EncyclopediaSectionKey;
  title: string;
  content: string;
  imagePath: string | null;
  imageUrl: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface EncyclopediaValidationErrors {
  nameVi?: string;
  nameEn?: string;
  scientificName?: string;
  description?: string;
  imagePath?: string;
  sections?: Partial<Record<EncyclopediaSectionKey, { title?: string; content?: string }>>;
}

export interface PetEncyclopediaEntry {
  id: string;
  species: EncyclopediaSpecies;
  nameEn: string;
  nameVi: string;
  scientificName: string | null;
  description: string | null;
  imagePath: string | null;
  imageUrl: string | null;
  sizeCategory: 'toy' | 'small' | 'medium' | 'large' | 'giant' | null;
  typicalWeightMinKg: number | null;
  typicalWeightMaxKg: number | null;
  commonHealthIssues: string[];
  sections: EncyclopediaSection[];
  createdAt: string;
  updatedAt: string;
}

export interface EncyclopediaSectionInput {
  key: EncyclopediaSectionKey;
  title: string;
  content: string;
  imagePath?: string | null;
}

export interface CreatePetEncyclopediaEntryInput {
  species: EncyclopediaSpecies;
  nameEn: string;
  nameVi: string;
  scientificName?: string | null;
  description?: string | null;
  imagePath?: string | null;
  sizeCategory?: 'toy' | 'small' | 'medium' | 'large' | 'giant' | null;
  typicalWeightMinKg?: number | null;
  typicalWeightMaxKg?: number | null;
  commonHealthIssues?: string[];
  sections: EncyclopediaSectionInput[];
  imageUri?: string;
  imageName?: string;
}

export interface UpdatePetEncyclopediaEntryInput {
  species?: EncyclopediaSpecies;
  nameEn?: string;
  nameVi?: string;
  scientificName?: string | null;
  description?: string | null;
  imagePath?: string | null;
  sizeCategory?: 'toy' | 'small' | 'medium' | 'large' | 'giant' | null;
  typicalWeightMinKg?: number | null;
  typicalWeightMaxKg?: number | null;
  commonHealthIssues?: string[];
  sections?: EncyclopediaSectionInput[];
  imageUri?: string;
  imageName?: string;
  removeImage?: boolean;
}

export interface EncyclopediaFilterParams {
  species?: EncyclopediaSpecies | 'all';
  search?: string;
}
