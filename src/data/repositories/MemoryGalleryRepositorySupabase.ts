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
import type { MemoryGalleryRepository } from '@/domain/repositories/MemoryGalleryRepository';
import { createSignedImageUrl, removeStoredImages, uploadImage } from '../services/ImageUploadService';
import { getDatabase } from '../local/database';
import { MemoryGalleryDao } from '../local/MemoryGalleryDao';
import { generateUUID } from '../local/uuid';
import { supabase } from '../remote/supabaseClient';
import { isSupabaseNetworkError, mapSupabaseError } from '../remote/supabaseErrors';

/** Every album has exactly this many pages from the moment it is created. */
const PAGES_PER_ALBUM = 50;

interface DbAlbumRow {
  id: string;
  owner_id: string;
  title: string;
  cover_image_path: string | null;
  page_count: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface DbPageRow {
  id: string;
  album_id: string;
  page_number: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface DbPhotoRow {
  id: string;
  owner_id: string;
  album_id: string;
  page_id: string;
  image_path: string;
  title: string | null;
  note: string | null;
  saved_at: string;
  position: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

function mapAlbum(row: DbAlbumRow): MemoryAlbum {
  return {
    id: row.id,
    ownerId: row.owner_id,
    title: row.title,
    coverImagePath: row.cover_image_path,
    pageCount: row.page_count,
    coverImageUrl: row.cover_image_path && /^file:|^content:|^data:/i.test(row.cover_image_path)
      ? row.cover_image_path
      : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function resolveAlbumCover(album: MemoryAlbum): Promise<MemoryAlbum> {
  if (!album.coverImagePath || album.coverImageUrl) return album;
  return {
    ...album,
    coverImageUrl: await createSignedImageUrl('memory-gallery', album.coverImagePath),
  };
}

function mapPage(row: DbPageRow): MemoryAlbumPage {
  return {
    id: row.id,
    albumId: row.album_id,
    pageNumber: row.page_number,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function mapPhoto(row: DbPhotoRow): Promise<MemoryPhoto> {
  const imageUrl = await createSignedImageUrl('memory-gallery', row.image_path);
  return {
    id: row.id,
    ownerId: row.owner_id,
    albumId: row.album_id,
    pageId: row.page_id,
    imagePath: row.image_path,
    imageUrl,
    title: row.title,
    note: row.note,
    savedAt: row.saved_at,
    position: row.position,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Top up an album (e.g. one created before the fixed 50-page rule) to PAGES_PER_ALBUM pages.
 * Missing page numbers are inserted in one request. A failure is not fatal: the album is
 * still shown with the pages it already has.
 */
async function fillMissingPages(albumId: string, existing: DbPageRow[]): Promise<DbPageRow[]> {
  if (existing.length >= PAGES_PER_ALBUM) return existing;
  const used = new Set(existing.map((page) => page.page_number));
  const missing: { album_id: string; page_number: number }[] = [];
  for (let pageNumber = 1; pageNumber <= PAGES_PER_ALBUM; pageNumber++) {
    if (!used.has(pageNumber)) missing.push({ album_id: albumId, page_number: pageNumber });
  }
  if (missing.length === 0) return existing;

  try {
    const { data, error } = await supabase
      .from('memory_album_pages')
      .insert(missing)
      .select('*');
    if (error) throw new Error(mapSupabaseError(error));
    return [...existing, ...((data ?? []) as DbPageRow[])].sort(
      (a, b) => a.page_number - b.page_number,
    );
  } catch (error) {
    console.warn('[MemoryGalleryRepository] Failed to top up album pages:', error);
    return existing;
  }
}

async function cacheAlbums(albums: MemoryAlbum[]): Promise<void> {
  try {
    const db = await getDatabase();
    await new MemoryGalleryDao(db).saveAlbums(albums);
  } catch (error) {
    console.warn('[MemoryGalleryRepository] Failed to cache albums:', error);
  }
}

async function cacheDetail(detail: MemoryAlbumDetail): Promise<void> {
  try {
    const db = await getDatabase();
    await new MemoryGalleryDao(db).saveAlbumDetail(detail);
  } catch (error) {
    console.warn('[MemoryGalleryRepository] Failed to cache album detail:', error);
  }
}

async function cachePage(page: MemoryAlbumPage, albumId?: string, pageCount?: number): Promise<void> {
  try {
    const db = await getDatabase();
    const dao = new MemoryGalleryDao(db);
    await dao.savePage(page);
    if (albumId && pageCount !== undefined) {
      await dao.setPageCount(albumId, pageCount);
    }
  } catch (error) {
    console.warn('[MemoryGalleryRepository] Failed to cache page:', error);
  }
}

async function deleteCachedAlbum(ownerId: string, albumId: string): Promise<void> {
  try {
    const db = await getDatabase();
    await new MemoryGalleryDao(db).deleteAlbum(ownerId, albumId);
  } catch (error) {
    console.warn('[MemoryGalleryRepository] Failed to delete cached album:', error);
  }
}

async function deleteCachedPage(ownerId: string, albumId: string, pageId: string): Promise<void> {
  try {
    const db = await getDatabase();
    await new MemoryGalleryDao(db).deletePage(ownerId, albumId, pageId);
  } catch (error) {
    console.warn('[MemoryGalleryRepository] Failed to delete cached page:', error);
  }
}

async function deleteCachedPhoto(ownerId: string, photoId: string): Promise<void> {
  try {
    const db = await getDatabase();
    await new MemoryGalleryDao(db).deletePhoto(ownerId, photoId);
  } catch (error) {
    console.warn('[MemoryGalleryRepository] Failed to delete cached photo:', error);
  }
}

async function readCachedAlbums(ownerId: string): Promise<MemoryAlbum[]> {
  try {
    const db = await getDatabase();
    return await new MemoryGalleryDao(db).getAlbums(ownerId);
  } catch (error) {
    console.warn('[MemoryGalleryRepository] Failed to read albums cache:', error);
    return [];
  }
}

async function readCachedAlbumDetail(ownerId: string, albumId: string): Promise<MemoryAlbumDetail | null> {
  try {
    const db = await getDatabase();
    return await new MemoryGalleryDao(db).getAlbumDetail(ownerId, albumId);
  } catch (error) {
    console.warn('[MemoryGalleryRepository] Failed to read album detail cache:', error);
    return null;
  }
}

function toOfflineGalleryError(error: unknown, fallbackMessage: string): Error {
  if (
    error instanceof Error
    && (
      error.message.includes('Không tìm thấy')
      || error.message.includes('tối đa 50 trang')
      || error.message.includes('ít nhất 1 trang')
      || error.message.includes('đã đủ 4 ảnh')
      || error.message.includes('Vị trí ảnh')
    )
  ) {
    return error;
  }
  console.warn('[MemoryGalleryRepository] Offline SQLite mutation failed:', error);
  return new Error(fallbackMessage);
}

export class MemoryGalleryRepositorySupabase implements MemoryGalleryRepository {
  async getAlbums(ownerId: string): Promise<MemoryAlbum[]> {
    try {
      const { data, error } = await supabase
        .from('memory_albums')
        .select('*')
        .eq('owner_id', ownerId)
        .is('deleted_at', null)
        .order('updated_at', { ascending: false });

      if (error) throw new Error(mapSupabaseError(error));
      const albums = await Promise.all(
        ((data ?? []) as DbAlbumRow[]).map(mapAlbum).map(resolveAlbumCover),
      );
      await cacheAlbums(albums);
      return albums;
    } catch (error) {
      if (!isSupabaseNetworkError(error)) throw error;
      return readCachedAlbums(ownerId);
    }
  }

  async getAlbumDetail(ownerId: string, albumId: string): Promise<MemoryAlbumDetail | null> {
    try {
      const [albumResult, pagesResult, photosResult] = await Promise.all([
        supabase
          .from('memory_albums')
          .select('*')
          .eq('id', albumId)
          .eq('owner_id', ownerId)
          .is('deleted_at', null)
          .single(),
        supabase
          .from('memory_album_pages')
          .select('*')
          .eq('album_id', albumId)
          .is('deleted_at', null)
          .order('page_number', { ascending: true }),
        supabase
          .from('memory_photos')
          .select('*')
          .eq('album_id', albumId)
          .eq('owner_id', ownerId)
          .is('deleted_at', null)
          .order('position', { ascending: true }),
      ]);

      if (albumResult.error || !albumResult.data) return null;
      if (pagesResult.error) throw new Error(mapSupabaseError(pagesResult.error));
      if (photosResult.error) throw new Error(mapSupabaseError(photosResult.error));

      const allPages = await fillMissingPages(albumId, (pagesResult.data ?? []) as DbPageRow[]);
      const detail: MemoryAlbumDetail = {
        album: await resolveAlbumCover(mapAlbum(albumResult.data as DbAlbumRow)),
        pages: allPages.map(mapPage),
        photos: await Promise.all(((photosResult.data ?? []) as DbPhotoRow[]).map(mapPhoto)),
      };
      const normalizedPageCount = Math.max(1, detail.pages.length);
      if (detail.album.pageCount !== normalizedPageCount) {
        const { data: normalizedAlbum, error: normalizeError } = await supabase
          .from('memory_albums')
          .update({ page_count: normalizedPageCount })
          .eq('id', albumId)
          .eq('owner_id', ownerId)
          .select('*')
          .single();
        if (normalizeError || !normalizedAlbum) {
          throw new Error(mapSupabaseError(normalizeError));
        }
        detail.album = await resolveAlbumCover(mapAlbum(normalizedAlbum as DbAlbumRow));
      }
      await cacheDetail(detail);
      return detail;
    } catch (error) {
      if (!isSupabaseNetworkError(error)) throw error;
      return readCachedAlbumDetail(ownerId, albumId);
    }
  }

  async createAlbum(ownerId: string, input: CreateMemoryAlbumInput): Promise<MemoryAlbum> {
    const title = input.title.trim();
    if (!title) throw new Error('Tên chủ đề không được để trống.');

    let uploadedCoverPath: string | null = null;
    try {
      const albumId = generateUUID();
      let coverImagePath: string | null = null;
      if (input.coverImageUri) {
        const fileName = input.coverImageName || `cover-${Date.now()}.jpg`;
        coverImagePath = `${ownerId}/${albumId}/cover/${fileName}`;
        uploadedCoverPath = coverImagePath;
        const mimeType = fileName.toLowerCase().endsWith('.png')
          ? 'image/png'
          : fileName.toLowerCase().endsWith('.webp')
            ? 'image/webp'
            : 'image/jpeg';
        await uploadImage('memory-gallery', coverImagePath, {
          uri: input.coverImageUri,
          name: fileName,
          mimeType,
        });
      }

      const { data, error } = await supabase
        .from('memory_albums')
        .insert({
          id: albumId,
          owner_id: ownerId,
          title,
          cover_image_path: coverImagePath,
          page_count: 1,
        })
        .select('*')
        .single();
      if (error || !data) {
        if (coverImagePath) await removeStoredImages('memory-gallery', [coverImagePath]);
        throw new Error(mapSupabaseError(error));
      }

      const album = await resolveAlbumCover(mapAlbum(data as DbAlbumRow));
      const { data: pagesData, error: pagesError } = await supabase
        .from('memory_album_pages')
        .insert(
          Array.from({ length: PAGES_PER_ALBUM }, (_, index) => ({
            album_id: album.id,
            page_number: index + 1,
          })),
        )
        .select('*');
      if (pagesError || !pagesData) {
        if (coverImagePath) await removeStoredImages('memory-gallery', [coverImagePath]);
        await supabase
          .from('memory_albums')
          .update({ deleted_at: new Date().toISOString() })
          .eq('id', album.id);
        throw new Error(mapSupabaseError(pagesError));
      }

      const pages = (pagesData as DbPageRow[])
        .sort((a, b) => a.page_number - b.page_number)
        .map(mapPage);
      const fullAlbum: MemoryAlbum = { ...album, pageCount: pages.length };
      await cacheDetail({ album: fullAlbum, pages, photos: [] });
      return fullAlbum;
    } catch (error) {
      if (uploadedCoverPath && !isSupabaseNetworkError(error)) {
        await removeStoredImages('memory-gallery', [uploadedCoverPath]);
      }
      if (!isSupabaseNetworkError(error)) throw error;
      try {
        const db = await getDatabase();
        return await new MemoryGalleryDao(db).createAlbum(ownerId, {
          title,
          coverImageUri: input.coverImageUri,
          coverImageName: input.coverImageName,
        });
      } catch (cacheError) {
        throw toOfflineGalleryError(
          cacheError,
          'Không thể tạo album ngoại tuyến. Vui lòng thử lại khi có mạng.',
        );
      }
    }
  }

  async updateAlbum(
    ownerId: string,
    albumId: string,
    input: UpdateMemoryAlbumInput,
  ): Promise<MemoryAlbum> {
    const title = input.title.trim();
    if (!title) throw new Error('Tên chủ đề không được để trống.');

    let uploadedCoverPath: string | null = null;
    try {
      const { data: existingAlbum, error: existingError } = await supabase
        .from('memory_albums')
        .select('cover_image_path')
        .eq('id', albumId)
        .eq('owner_id', ownerId)
        .is('deleted_at', null)
        .single();
      if (existingError || !existingAlbum) throw new Error(mapSupabaseError(existingError));

      let coverImagePath = (existingAlbum as { cover_image_path: string | null }).cover_image_path;
      if (input.removeCoverImage) {
        coverImagePath = null;
      } else if (input.coverImageUri) {
        const fileName = input.coverImageName || `cover-${Date.now()}.jpg`;
        coverImagePath = `${ownerId}/${albumId}/cover/${fileName}`;
        uploadedCoverPath = coverImagePath;
        const mimeType = fileName.toLowerCase().endsWith('.png')
          ? 'image/png'
          : fileName.toLowerCase().endsWith('.webp')
            ? 'image/webp'
            : 'image/jpeg';
        await uploadImage('memory-gallery', coverImagePath, {
          uri: input.coverImageUri,
          name: fileName,
          mimeType,
        });
      }

      const { data, error } = await supabase
        .from('memory_albums')
        .update({ title, cover_image_path: coverImagePath })
        .eq('id', albumId)
        .eq('owner_id', ownerId)
        .is('deleted_at', null)
        .select('*')
        .single();
      if (error || !data) throw new Error(mapSupabaseError(error));
      const album = await resolveAlbumCover(mapAlbum(data as DbAlbumRow));
      if (
        input.removeCoverImage
        || input.coverImageUri
      ) {
        const previousPath = (existingAlbum as { cover_image_path: string | null }).cover_image_path;
        if (previousPath && previousPath !== coverImagePath) {
          await removeStoredImages('memory-gallery', [previousPath]);
        }
      }
      await cacheAlbums([album]);
      return album;
    } catch (error) {
      if (uploadedCoverPath && !isSupabaseNetworkError(error)) {
        await removeStoredImages('memory-gallery', [uploadedCoverPath]);
      }
      if (!isSupabaseNetworkError(error)) throw error;
      try {
        const db = await getDatabase();
        return await new MemoryGalleryDao(db).updateAlbum(ownerId, albumId, input);
      } catch (cacheError) {
        throw toOfflineGalleryError(
          cacheError,
          'Không thể cập nhật album ngoại tuyến. Vui lòng thử lại khi có mạng.',
        );
      }
    }
  }

  async deleteAlbum(ownerId: string, albumId: string): Promise<void> {
    try {
      const { data: photos, error: photosError } = await supabase
        .from('memory_photos')
        .select('image_path')
        .eq('album_id', albumId)
        .eq('owner_id', ownerId)
        .is('deleted_at', null);
      if (photosError) throw new Error(mapSupabaseError(photosError));

      const { data: album, error: albumError } = await supabase
        .from('memory_albums')
        .select('cover_image_path')
        .eq('id', albumId)
        .eq('owner_id', ownerId)
        .is('deleted_at', null)
        .single();
      if (albumError || !album) throw new Error(mapSupabaseError(albumError));

      const { error } = await supabase.rpc('delete_memory_album', { album_uuid: albumId });
      if (error) throw new Error(mapSupabaseError(error));

      await removeStoredImages(
        'memory-gallery',
        [
          ...((photos ?? []) as { image_path: string }[]).map((photo) => photo.image_path),
          ...(album.cover_image_path ? [album.cover_image_path] : []),
        ],
      );
      await deleteCachedAlbum(ownerId, albumId);
    } catch (error) {
      if (!isSupabaseNetworkError(error)) throw error;
      try {
        const db = await getDatabase();
        await new MemoryGalleryDao(db).deleteAlbum(ownerId, albumId);
      } catch (cacheError) {
        throw toOfflineGalleryError(
          cacheError,
          'Không thể xóa album ngoại tuyến. Vui lòng thử lại khi có mạng.',
        );
      }
    }
  }

  async createPage(ownerId: string, albumId: string): Promise<MemoryAlbumPage> {
    try {
      const { data: album, error: albumError } = await supabase
        .from('memory_albums')
        .select('page_count')
        .eq('id', albumId)
        .eq('owner_id', ownerId)
        .is('deleted_at', null)
        .single();
      if (albumError || !album) throw new Error(mapSupabaseError(albumError));
      if ((album as { page_count: number }).page_count >= 50) {
        throw new Error('Một album chỉ được có tối đa 50 trang giấy.');
      }

      const { data: pages, error: pagesError } = await supabase
        .from('memory_album_pages')
        .select('page_number')
        .eq('album_id', albumId)
        .is('deleted_at', null)
        .order('page_number', { ascending: false })
        .limit(1);
      if (pagesError) throw new Error(mapSupabaseError(pagesError));

      const nextPageNumber = (((pages ?? []) as { page_number: number }[])[0]?.page_number ?? 0) + 1;
      const { data, error } = await supabase
        .from('memory_album_pages')
        .insert({ album_id: albumId, page_number: nextPageNumber })
        .select('*')
        .single();
      if (error || !data) throw new Error(mapSupabaseError(error));

      const page = mapPage(data as DbPageRow);
      const { data: albumData, error: pageAlbumError } = await supabase
        .from('memory_albums')
        .select('page_count')
        .eq('id', albumId)
        .eq('owner_id', ownerId)
        .is('deleted_at', null)
        .single();
      if (pageAlbumError || !albumData) throw new Error(mapSupabaseError(pageAlbumError));

      await cachePage(page, albumId, (albumData as { page_count: number }).page_count);
      return page;
    } catch (error) {
      if (!isSupabaseNetworkError(error)) throw error;
      try {
        const db = await getDatabase();
        return await new MemoryGalleryDao(db).createPage(ownerId, albumId);
      } catch (cacheError) {
        throw toOfflineGalleryError(
          cacheError,
          'Không thể tạo trang mới ngoại tuyến. Vui lòng thử lại khi có mạng.',
        );
      }
    }
  }

  async deletePage(ownerId: string, albumId: string, pageId: string): Promise<void> {
    try {
      const { data: album, error: albumError } = await supabase
        .from('memory_albums')
        .select('page_count')
        .eq('id', albumId)
        .eq('owner_id', ownerId)
        .is('deleted_at', null)
        .single();
      if (albumError || !album) throw new Error(mapSupabaseError(albumError));
      if ((album as { page_count: number }).page_count <= 1) {
        throw new Error('Album phải có ít nhất 1 trang giấy.');
      }

      const { data: photos, error: photosError } = await supabase
        .from('memory_photos')
        .select('image_path')
        .eq('page_id', pageId)
        .eq('owner_id', ownerId)
        .is('deleted_at', null);
      if (photosError) throw new Error(mapSupabaseError(photosError));

      const { error } = await supabase
        .from('memory_album_pages')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', pageId)
        .eq('album_id', albumId);
      if (error) throw new Error(mapSupabaseError(error));

      await removeStoredImages(
        'memory-gallery',
        ((photos ?? []) as { image_path: string }[]).map((photo) => photo.image_path),
      );
      await deleteCachedPage(ownerId, albumId, pageId);
    } catch (error) {
      if (!isSupabaseNetworkError(error)) throw error;
      try {
        const db = await getDatabase();
        await new MemoryGalleryDao(db).deletePage(ownerId, albumId, pageId);
      } catch (cacheError) {
        throw toOfflineGalleryError(
          cacheError,
          'Không thể xóa trang ngoại tuyến. Vui lòng thử lại khi có mạng.',
        );
      }
    }
  }

  async createPhoto(input: CreateMemoryPhotoInput): Promise<MemoryPhoto> {
    if (!Number.isInteger(input.position) || input.position < 0 || input.position > 3) {
      throw new Error('Vị trí ảnh không hợp lệ.');
    }

    const photoId = generateUUID();
    const fileName = input.imageName || `photo-${photoId}.jpg`;
    const path = `${input.ownerId}/${input.albumId}/${photoId}/${fileName}`;
    const mimeType = fileName.toLowerCase().endsWith('.png')
      ? 'image/png'
      : fileName.toLowerCase().endsWith('.webp')
        ? 'image/webp'
        : 'image/jpeg';

    try {
      const imagePath = await uploadImage('memory-gallery', path, {
        uri: input.imageUri,
        name: fileName,
        mimeType,
      });
      const { data, error } = await supabase
        .from('memory_photos')
        .insert({
          id: photoId,
          owner_id: input.ownerId,
          album_id: input.albumId,
          page_id: input.pageId,
          image_path: imagePath,
          title: input.title?.trim() || null,
          note: input.note?.trim() || null,
          saved_at: new Date().toISOString(),
          position: input.position,
        })
        .select('*')
        .single();
      if (error || !data) {
        await removeStoredImages('memory-gallery', [imagePath]);
        throw new Error(mapSupabaseError(error));
      }

      const photo = await mapPhoto(data as DbPhotoRow);
      await cacheDetail({
        album: {
          id: input.albumId,
          ownerId: input.ownerId,
          title: '',
          coverImagePath: null,
          coverImageUrl: null,
          pageCount: 1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        pages: [],
        photos: [photo],
      });
      return photo;
    } catch (error) {
      if (!isSupabaseNetworkError(error)) throw error;
      try {
        const db = await getDatabase();
        return await new MemoryGalleryDao(db).createPhoto(input);
      } catch (cacheError) {
        throw toOfflineGalleryError(
          cacheError,
          'Không thể lưu ảnh ngoại tuyến. Vui lòng thử lại khi có mạng.',
        );
      }
    }
  }

  async updatePhoto(
    ownerId: string,
    photoId: string,
    input: UpdateMemoryPhotoInput,
  ): Promise<MemoryPhoto> {
    try {
      const { data, error } = await supabase
        .from('memory_photos')
        .update({
          title: input.title !== undefined ? input.title?.trim() || null : undefined,
          note: input.note !== undefined ? input.note?.trim() || null : undefined,
        })
        .eq('id', photoId)
        .eq('owner_id', ownerId)
        .is('deleted_at', null)
        .select('*')
        .single();
      if (error || !data) throw new Error(mapSupabaseError(error));
      return mapPhoto(data as DbPhotoRow);
    } catch (error) {
      if (!isSupabaseNetworkError(error)) throw error;
      try {
        const db = await getDatabase();
        return await new MemoryGalleryDao(db).updatePhoto(ownerId, photoId, input);
      } catch (cacheError) {
        throw toOfflineGalleryError(
          cacheError,
          'Không thể cập nhật ảnh ngoại tuyến. Vui lòng thử lại khi có mạng.',
        );
      }
    }
  }

  async deletePhoto(ownerId: string, photoId: string): Promise<void> {
    try {
      const { data, error: getError } = await supabase
        .from('memory_photos')
        .select('image_path')
        .eq('id', photoId)
        .eq('owner_id', ownerId)
        .is('deleted_at', null)
        .single();
      if (getError || !data) throw new Error(mapSupabaseError(getError));

      const { error } = await supabase
        .from('memory_photos')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', photoId)
        .eq('owner_id', ownerId);
      if (error) throw new Error(mapSupabaseError(error));

      await removeStoredImages('memory-gallery', [(data as { image_path: string }).image_path]);
      await deleteCachedPhoto(ownerId, photoId);
    } catch (error) {
      if (!isSupabaseNetworkError(error)) throw error;
      try {
        const db = await getDatabase();
        await new MemoryGalleryDao(db).deletePhoto(ownerId, photoId);
      } catch (cacheError) {
        throw toOfflineGalleryError(
          cacheError,
          'Không thể xóa ảnh ngoại tuyến. Vui lòng thử lại khi có mạng.',
        );
      }
    }
  }
}