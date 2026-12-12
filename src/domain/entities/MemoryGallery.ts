export interface MemoryAlbum {
  id: string;
  ownerId: string;
  title: string;
  coverImagePath: string | null;
  coverImageUrl: string | null;
  pageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MemoryAlbumPage {
  id: string;
  albumId: string;
  pageNumber: number;
  createdAt: string;
  updatedAt: string;
}

export interface MemoryPhoto {
  id: string;
  ownerId: string;
  albumId: string;
  pageId: string;
  imagePath: string;
  imageUrl: string | null;
  title: string | null;
  note: string | null;
  savedAt: string;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface MemoryAlbumDetail {
  album: MemoryAlbum;
  pages: MemoryAlbumPage[];
  photos: MemoryPhoto[];
}

export interface CreateMemoryAlbumInput {
  title: string;
  coverImageUri?: string;
  coverImageName?: string;
}

export interface UpdateMemoryAlbumInput {
  title: string;
  coverImageUri?: string;
  coverImageName?: string;
  removeCoverImage?: boolean;
}

export interface CreateMemoryPhotoInput {
  ownerId: string;
  albumId: string;
  pageId: string;
  imageUri: string;
  imageName?: string;
  title?: string | null;
  note?: string | null;
  position: number;
}

export interface UpdateMemoryPhotoInput {
  title?: string | null;
  note?: string | null;
}
