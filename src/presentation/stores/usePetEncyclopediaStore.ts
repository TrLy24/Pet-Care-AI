import { create } from 'zustand';
import type {
  CreatePetEncyclopediaEntryInput,
  EncyclopediaFilterParams,
  EncyclopediaSpeciesOption,
  PetEncyclopediaEntry,
  UpdatePetEncyclopediaEntryInput,
} from '@/domain/entities/PetEncyclopedia';
import { petEncyclopediaRepository } from '@/di/container';
import { useAuthStore } from './useAuthStore';

interface PetEncyclopediaState {
  entries: PetEncyclopediaEntry[];
  species: EncyclopediaSpeciesOption[];
  currentEntry: PetEncyclopediaEntry | null;
  isLoading: boolean;
  error: string | null;

  loadEntries: (params?: EncyclopediaFilterParams) => Promise<void>;
  loadSpecies: () => Promise<void>;
  createSpecies: (labelVi: string) => Promise<EncyclopediaSpeciesOption | null>;
  loadEntry: (id: string) => Promise<PetEncyclopediaEntry | null>;
  createEntry: (input: CreatePetEncyclopediaEntryInput) => Promise<PetEncyclopediaEntry | null>;
  updateEntry: (
    id: string,
    input: UpdatePetEncyclopediaEntryInput,
  ) => Promise<PetEncyclopediaEntry | null>;
  deleteEntry: (id: string) => Promise<boolean>;
  clearError: () => void;
}

function requireAdmin(): void {
  if (useAuthStore.getState().user?.role !== 'admin') {
    throw new Error('Chỉ quản trị viên mới được thay đổi nội dung sổ nghiên cứu.');
  }
}

export const usePetEncyclopediaStore = create<PetEncyclopediaState>((set) => ({
  entries: [],
  species: [],
  currentEntry: null,
  isLoading: false,
  error: null,

  clearError: () => set({ error: null }),

  loadSpecies: async () => {
    try {
      const species = await petEncyclopediaRepository.getSpecies();
      set({ species });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Không thể tải danh sách loài.',
      });
    }
  },

  createSpecies: async (labelVi) => {
    try {
      requireAdmin();
      const item = await petEncyclopediaRepository.createSpecies(labelVi);
      set((state) => ({
        species: state.species.some((entry) => entry.code === item.code)
          ? state.species
          : [...state.species, item].sort((a, b) => a.sortOrder - b.sortOrder),
      }));
      return item;
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Không thể thêm loài mới.',
      });
      return null;
    }
  },

  loadEntries: async (params) => {
    try {
      set({ isLoading: true, error: null });
      const entries = await petEncyclopediaRepository.getEntries(params);
      set({ entries, isLoading: false });
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Không thể tải sổ nghiên cứu.',
      });
    }
  },

  loadEntry: async (id) => {
    try {
      set({ isLoading: true, error: null });
      const entry = await petEncyclopediaRepository.getEntryById(id);
      set({ currentEntry: entry, isLoading: false });
      return entry;
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Không thể tải chi tiết giống.',
      });
      return null;
    }
  },

  createEntry: async (input) => {
    try {
      requireAdmin();
      set({ isLoading: true, error: null });
      const entry = await petEncyclopediaRepository.createEntry(input);
      set((state) => ({ entries: [entry, ...state.entries], isLoading: false }));
      return entry;
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Không thể tạo nội dung sổ nghiên cứu.',
      });
      return null;
    }
  },

  updateEntry: async (id, input) => {
    try {
      requireAdmin();
      set({ isLoading: true, error: null });
      const entry = await petEncyclopediaRepository.updateEntry(id, input);
      set((state) => ({
        entries: state.entries
          .map((item) => item.id === id ? entry : item)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
        currentEntry: state.currentEntry?.id === id ? entry : state.currentEntry,
        isLoading: false,
      }));
      return entry;
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Không thể cập nhật nội dung sổ nghiên cứu.',
      });
      return null;
    }
  },

  deleteEntry: async (id) => {
    try {
      requireAdmin();
      set({ isLoading: true, error: null });
      await petEncyclopediaRepository.deleteEntry(id);
      set((state) => ({
        entries: state.entries.filter((entry) => entry.id !== id),
        currentEntry: state.currentEntry?.id === id ? null : state.currentEntry,
        isLoading: false,
      }));
      return true;
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Không thể xóa nội dung sổ nghiên cứu.',
      });
      return false;
    }
  },
}));
