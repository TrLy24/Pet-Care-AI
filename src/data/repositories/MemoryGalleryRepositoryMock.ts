import type {
  CreateMemoryAlbumInput,
  CreateMemoryPhotoInput,
  MemoryAlbum,
  MemoryAlbumDetail,
  MemoryAlbumPage,
  MemoryPhoto,
  UpdateMemoryAlbumInput,
  UpdateMemoryPhotoInput,
} from '@/domain/entities/MemoryGallery';
import type { AuthRepository } from '@/domain/repositories/AuthRepository';
import type { MemoryGalleryRepository } from '@/domain/repositories/MemoryGalleryRepository';

const sharedAlbums: MemoryAlbum[] = [];
const sharedPages: MemoryAlbumPage[] = [];
const sharedPhotos: MemoryPhoto[] = [];

function seedGallery(): void {
  if (sharedAlbums.length > 0) return;
  const now = new Date().toISOString();
  const albumId = 'mock-gallery-album-1';
  sharedAlbums.push({
    id: albumId,
    ownerId: 'mock-user-001',
    title: 'Sinh nhật của Bông',
    coverImagePath: null,
    coverImageUrl: null,
    pageCount: 6,
    createdAt: now,
    updatedAt: now,
  });
  for (let pageNumber = 1; pageNumber <= 6; pageNumber++) {
    sharedPages.push({
      id: `mock-gallery-page-${pageNumber}`,
      albumId,
      pageNumber,
      createdAt: now,
      updatedAt: now,
    });
  }
}

seedGallery();

export class MemoryGalleryRepositoryMock implements MemoryGalleryRepository {
  constructor(private readonly authRepository: AuthRepository) {}

  private async requireOwner(ownerId: string): Promise<void> {
    const user = await this.authRepository.getCurrentUser();
    if (!user || user.id !== ownerId) {
      throw new Error('Bạn chỉ có thể truy cập album của chính mình.');
    }
  }

  async getAlbums(ownerId: string): Promise<MemoryAlbum[]> {
    await this.requireOwner(ownerId);
    return sharedAlbums
      .filter((album) => album.ownerId === ownerId)
      .map((album) => ({ ...album }));
  }

  async getAlbumDetail(ownerId: string, albumId: string): Promise<MemoryAlbumDetail | null> {
    await this.requireOwner(ownerId);
    const album = sharedAlbums.find((item) => item.id === albumId && item.ownerId === ownerId);
    if (!album) return null;
    const pages = sharedPages
      .filter((page) => page.albumId === albumId)
      .sort((a, b) => a.pageNumber - b.pageNumber)
      .map((page) => ({ ...page }));
    album.pageCount = Math.max(1, pages.length);
    return {
      album: { ...album },
      pages,
      photos: sharedPhotos
        .filter((photo) => photo.albumId === albumId && photo.ownerId === ownerId)
        .map((photo) => ({ ...photo })),
    };
  }

  async createAlbum(ownerId: string, input: CreateMemoryAlbumInput): Promise<MemoryAlbum> {
    await this.requireOwner(ownerId);
    const title = input.title.trim();
    if (!title) throw new Error('Tên chủ đề không được để trống.');
    const now = new Date().toISOString();
    const albumId = `mock-gallery-${Date.now()}`;
    const pageId = `mock-page-${Date.now()}`;
    const album: MemoryAlbum = {
      id: albumId,
      ownerId,
      title,
      coverImagePath: input.coverImageUri
        ? `mock/${albumId}/cover/${input.coverImageName ?? 'cover.jpg'}`
        : null,
      coverImageUrl: input.coverImageUri ?? null,
      pageCount: 1,
      createdAt: now,
      updatedAt: now,
    };
    sharedAlbums.push(album);
    sharedPages.push({
      id: pageId,
      albumId,
      pageNumber: 1,
      createdAt: now,
      updatedAt: now,
    });
    return { ...album };
  }

  async updateAlbum(
    ownerId: string,
    albumId: string,
    input: UpdateMemoryAlbumInput,
  ): Promise<MemoryAlbum> {
    await this.requireOwner(ownerId);
    const album = sharedAlbums.find((item) => item.id === albumId && item.ownerId === ownerId);
    if (!album) throw new Error('Không tìm thấy album.');
    const title = input.title.trim();
    if (!title) throw new Error('Tên chủ đề không được để trống.');
    album.title = title;
    if (input.removeCoverImage) {
      album.coverImagePath = null;
      album.coverImageUrl = null;
    } else if (input.coverImageUri) {
      album.coverImagePath = `mock/${albumId}/cover/${input.coverImageName ?? 'cover.jpg'}`;
      album.coverImageUrl = input.coverImageUri;
    }
    album.updatedAt = new Date().toISOString();
    return { ...album };
  }

  async deleteAlbum(ownerId: string, albumId: string): Promise<void> {
    await this.requireOwner(ownerId);
    const albumIndex = sharedAlbums.findIndex(
      (album) => album.id === albumId && album.ownerId === ownerId,
    );
    if (albumIndex < 0) throw new Error('Không tìm thấy album.');
    const pageIds = new Set(
      sharedPages.filter((page) => page.albumId === albumId).map((page) => page.id),
    );
    sharedAlbums.splice(albumIndex, 1);
    for (let index = sharedPages.length - 1; index >= 0; index--) {
      if (sharedPages[index].albumId === albumId) sharedPages.splice(index, 1);
    }
    for (let index = sharedPhotos.length - 1; index >= 0; index--) {
      if (sharedPhotos[index].albumId === albumId || pageIds.has(sharedPhotos[index].pageId)) {
        sharedPhotos.splice(index, 1);
      }
    }
  }

  async createPage(ownerId: string, albumId: string): Promise<MemoryAlbumPage> {
    await this.requireOwner(ownerId);
    const album = sharedAlbums.find((item) => item.id === albumId && item.ownerId === ownerId);
    if (!album) throw new Error('Không tìm thấy album.');
    if (album.pageCount >= 50) throw new Error('Một album chỉ được có tối đa 50 trang giấy.');
    const now = new Date().toISOString();
    const nextNumber = sharedPages
      .filter((page) => page.albumId === albumId)
      .reduce((max, page) => Math.max(max, page.pageNumber), 0) + 1;
    const page: MemoryAlbumPage = {
      id: `mock-page-${Date.now()}`,
      albumId,
      pageNumber: nextNumber,
      createdAt: now,
      updatedAt: now,
    };
    sharedPages.push(page);
    album.pageCount = nextNumber;
    album.updatedAt = now;
    return { ...page };
  }

  async deletePage(ownerId: string, albumId: string, pageId: string): Promise<void> {
    await this.requireOwner(ownerId);
    const album = sharedAlbums.find((item) => item.id === albumId && item.ownerId === ownerId);
    if (!album) throw new Error('Không tìm thấy album.');
    if (album.pageCount <= 1) throw new Error('Album phải có ít nhất 1 trang giấy.');
    const pageIndex = sharedPages.findIndex(
      (page) => page.id === pageId && page.albumId === albumId,
    );
    if (pageIndex < 0) throw new Error('Không tìm thấy trang giấy.');
    sharedPages.splice(pageIndex, 1);
    for (let index = sharedPhotos.length - 1; index >= 0; index--) {
      if (sharedPhotos[index].pageId === pageId) sharedPhotos.splice(index, 1);
    }
    const remaining = sharedPages
      .filter((page) => page.albumId === albumId)
      .sort((a, b) => a.pageNumber - b.pageNumber);
    remaining.forEach((page, index) => {
      page.pageNumber = index + 1;
      page.updatedAt = new Date().toISOString();
    });
    album.pageCount = remaining.length;
    album.updatedAt = new Date().toISOString();
  }

  async createPhoto(input: CreateMemoryPhotoInput): Promise<MemoryPhoto> {
    await this.requireOwner(input.ownerId);
    if (!Number.isInteger(input.position) || input.position < 0 || input.position > 3) {
      throw new Error('Vị trí ảnh không hợp lệ.');
    }
    const pagePhotos = sharedPhotos.filter((photo) => photo.pageId === input.pageId);
    if (pagePhotos.length >= 4) {
      throw new Error('Trang này đã đủ 4 ảnh. Hãy tạo trang mới hoặc chuyển sang trang khác.');
    }
    if (pagePhotos.some((photo) => photo.position === input.position)) {
      throw new Error('Vị trí ảnh này đã được sử dụng.');
    }
    const now = new Date().toISOString();
    const photo: MemoryPhoto = {
      id: `mock-photo-${Date.now()}`,
      ownerId: input.ownerId,
      albumId: input.albumId,
      pageId: input.pageId,
      imagePath: input.imageUri,
      imageUrl: input.imageUri,
      title: input.title?.trim() || null,
      note: input.note?.trim() || null,
      savedAt: now,
      position: input.position,
      createdAt: now,
      updatedAt: now,
    };
    sharedPhotos.push(photo);
    return { ...photo };
  }

  async updatePhoto(
    ownerId: string,
    photoId: string,
    input: UpdateMemoryPhotoInput,
  ): Promise<MemoryPhoto> {
    await this.requireOwner(ownerId);
    const photo = sharedPhotos.find((item) => item.id === photoId && item.ownerId === ownerId);
    if (!photo) throw new Error('Không tìm thấy ảnh.');
    photo.title = input.title !== undefined ? input.title?.trim() || null : photo.title;
    photo.note = input.note !== undefined ? input.note?.trim() || null : photo.note;
    photo.updatedAt = new Date().toISOString();
    return { ...photo };
  }

  async deletePhoto(ownerId: string, photoId: string): Promise<void> {
    await this.requireOwner(ownerId);
    const index = sharedPhotos.findIndex(
      (photo) => photo.id === photoId && photo.ownerId === ownerId,
    );
    if (index < 0) throw new Error('Không tìm thấy ảnh.');
    sharedPhotos.splice(index, 1);
  }
}
