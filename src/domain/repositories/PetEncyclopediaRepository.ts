import type {
  CreatePetEncyclopediaEntryInput,
  EncyclopediaFilterParams,
  EncyclopediaSpeciesOption,
  PetEncyclopediaEntry,
  UpdatePetEncyclopediaEntryInput,
} from '../entities/PetEncyclopedia';

export interface PetEncyclopediaRepository {
  getEntries(params?: EncyclopediaFilterParams): Promise<PetEncyclopediaEntry[]>;
  getSpecies(): Promise<EncyclopediaSpeciesOption[]>;
  createSpecies(labelVi: string): Promise<EncyclopediaSpeciesOption>;
  getEntryById(id: string): Promise<PetEncyclopediaEntry | null>;
  createEntry(input: CreatePetEncyclopediaEntryInput): Promise<PetEncyclopediaEntry>;
  updateEntry(id: string, input: UpdatePetEncyclopediaEntryInput): Promise<PetEncyclopediaEntry>;
  deleteEntry(id: string): Promise<void>;
}
