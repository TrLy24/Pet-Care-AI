import type {
  CreateMemoryAlbumInput,
  CreateMemoryPhotoInput,
  MemoryAlbum,
  MemoryAlbumDetail,
  MemoryAlbumPage,
  MemoryPhoto,
  UpdateMemoryAlbumInput,
  UpdateMemoryPhotoInput,
} from '../entities/MemoryGallery';

export interface MemoryGalleryRepository {
  getAlbums(ownerId: string): Promise<MemoryAlbum[]>;
  getAlbumDetail(ownerId: string, albumId: string): Promise<MemoryAlbumDetail | null>;
  createAlbum(ownerId: string, input: CreateMemoryAlbumInput): Promise<MemoryAlbum>;
  updateAlbum(ownerId: string, albumId: string, input: UpdateMemoryAlbumInput): Promise<MemoryAlbum>;
  deleteAlbum(ownerId: string, albumId: string): Promise<void>;
  createPage(ownerId: string, albumId: string): Promise<MemoryAlbumPage>;
  deletePage(ownerId: string, albumId: string, pageId: string): Promise<void>;
  createPhoto(input: CreateMemoryPhotoInput): Promise<MemoryPhoto>;
  updatePhoto(ownerId: string, photoId: string, input: UpdateMemoryPhotoInput): Promise<MemoryPhoto>;
  deletePhoto(ownerId: string, photoId: string): Promise<void>;
}
