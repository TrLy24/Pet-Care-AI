import { create } from 'zustand';
import type {
  CreateMemoryAlbumInput,
  CreateMemoryPhotoInput,
  MemoryAlbum,
  MemoryAlbumDetail,
  MemoryPhoto,
  UpdateMemoryAlbumInput,
  UpdateMemoryPhotoInput,
} from '@/domain/entities/MemoryGallery';
import { memoryGalleryRepository } from '@/di/container';
import { useAuthStore } from './useAuthStore';

interface MemoryGalleryState {
  albums: MemoryAlbum[];
  currentAlbum: MemoryAlbumDetail | null;
  isLoading: boolean;
  error: string | null;

  loadAlbums: () => Promise<void>;
  loadAlbumDetail: (albumId: string) => Promise<MemoryAlbumDetail | null>;
  createAlbum: (input: CreateMemoryAlbumInput) => Promise<MemoryAlbum | null>;
  updateAlbum: (albumId: string, input: UpdateMemoryAlbumInput) => Promise<MemoryAlbum | null>;
  deleteAlbum: (albumId: string) => Promise<boolean>;
  createPhoto: (input: Omit<CreateMemoryPhotoInput, 'ownerId'>) => Promise<MemoryPhoto | null>;
  updatePhoto: (photoId: string, input: UpdateMemoryPhotoInput) => Promise<MemoryPhoto | null>;
  deletePhoto: (photoId: string) => Promise<boolean>;
  clearError: () => void;
}

function getOwnerId(): string {
  const ownerId = useAuthStore.getState().user?.id;
  if (!ownerId) throw new Error('Bạn cần đăng nhập để sử dụng phòng trưng bày.');
  return ownerId;
}

export const useMemoryGalleryStore = create<MemoryGalleryState>((set, get) => ({
  albums: [],
  currentAlbum: null,
  isLoading: false,
  error: null,

  clearError: () => set({ error: null }),

  loadAlbums: async () => {
    try {
      set({ isLoading: true, error: null });
      const ownerId = getOwnerId();
      const albums = await memoryGalleryRepository.getAlbums(ownerId);
      set({ albums, isLoading: false });
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Không thể tải phòng trưng bày.',
      });
    }
  },

  loadAlbumDetail: async (albumId) => {
    try {
      set({ isLoading: true, error: null });
      const ownerId = getOwnerId();
      const detail = await memoryGalleryRepository.getAlbumDetail(ownerId, albumId);
      set({ currentAlbum: detail, isLoading: false });
      return detail;
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Không thể tải album.',
      });
      return null;
    }
  },

  createAlbum: async (input) => {
    try {
      set({ isLoading: true, error: null });
      const ownerId = getOwnerId();
      const album = await memoryGalleryRepository.createAlbum(ownerId, input);
      set((state) => ({
        albums: [album, ...state.albums],
        isLoading: false,
      }));
      return album;
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Không thể tạo album.',
      });
      return null;
    }
  },

  updateAlbum: async (albumId, input) => {
    try {
      set({ isLoading: true, error: null });
      const ownerId = getOwnerId();
      const album = await memoryGalleryRepository.updateAlbum(ownerId, albumId, input);
      set((state) => ({
        albums: state.albums.map((item) => item.id === album.id ? album : item),
        currentAlbum: state.currentAlbum?.album.id === album.id
          ? { ...state.currentAlbum, album }
          : state.currentAlbum,
        isLoading: false,
      }));
      return album;
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Không thể cập nhật album.',
      });
      return null;
    }
  },

  deleteAlbum: async (albumId) => {
    try {
      set({ isLoading: true, error: null });
      const ownerId = getOwnerId();
      await memoryGalleryRepository.deleteAlbum(ownerId, albumId);
      set((state) => ({
        albums: state.albums.filter((album) => album.id !== albumId),
        currentAlbum: state.currentAlbum?.album.id === albumId ? null : state.currentAlbum,
        isLoading: false,
      }));
      return true;
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Không thể xóa album.',
      });
      return false;
    }
  },

  createPhoto: async (input) => {
    try {
      set({ isLoading: true, error: null });
      const ownerId = getOwnerId();
      const photo = await memoryGalleryRepository.createPhoto({ ...input, ownerId });
      set((state) => ({
        currentAlbum: state.currentAlbum
          ? { ...state.currentAlbum, photos: [...state.currentAlbum.photos, photo] }
          : state.currentAlbum,
        isLoading: false,
      }));
      return photo;
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Không thể lưu ảnh.',
      });
      return null;
    }
  },

  updatePhoto: async (photoId, input) => {
    try {
      set({ isLoading: true, error: null });
      const ownerId = getOwnerId();
      const photo = await memoryGalleryRepository.updatePhoto(ownerId, photoId, input);
      set((state) => ({
        currentAlbum: state.currentAlbum
          ? {
              ...state.currentAlbum,
              photos: state.currentAlbum.photos.map((item) => item.id === photo.id ? photo : item),
            }
          : state.currentAlbum,
        isLoading: false,
      }));
      return photo;
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Không thể cập nhật ảnh.',
      });
      return null;
    }
  },

  deletePhoto: async (photoId) => {
    try {
      set({ isLoading: true, error: null });
      const ownerId = getOwnerId();
      await memoryGalleryRepository.deletePhoto(ownerId, photoId);
      set((state) => ({
        currentAlbum: state.currentAlbum
          ? {
              ...state.currentAlbum,
              photos: state.currentAlbum.photos.filter((photo) => photo.id !== photoId),
            }
          : state.currentAlbum,
        isLoading: false,
      }));
      return true;
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Không thể xóa ảnh.',
      });
      return false;
    }
  },
}));