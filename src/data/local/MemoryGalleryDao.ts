import type { SQLiteDatabase } from 'expo-sqlite';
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
import { OutboxDao } from './OutboxDao';
import { generateUUID } from './uuid';

/**
 * Build a storage-safe file name (ASCII only, no spaces/special characters).
 * Original device file names (accents, spaces, symbols) can make Supabase Storage
 * reject the object key, so only the extension of the original name is reused.
 */
function safeFileName(name?: string | null): string {
  const raw = (name ?? '').trim();
  const dot = raw.lastIndexOf('.');
  const ext = dot > -1 ? raw.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  const safeExt = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'gif'].includes(ext) ? ext : 'jpg';
  return `${generateUUID()}.${safeExt}`;
}

/** Every album is created with this many pages up front (pages are never added/removed by the user). */
export const PAGES_PER_ALBUM = 50;

interface LocalMemoryAlbum {
  id: string;
  owner_id: string;
  title: string;
  cover_image_path: string | null;
  cover_image_local_uri: string | null;
  page_count: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  sync_status: 'synced' | 'pending_create' | 'pending_update' | 'pending_delete' | 'conflict';
  last_synced_at: string | null;
  local_updated_at: string;
}

interface LocalMemoryAlbumPage {
  id: string;
  album_id: string;
  page_number: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  sync_status: 'synced' | 'pending_create' | 'pending_update' | 'pending_delete' | 'conflict';
  last_synced_at: string | null;
  local_updated_at: string;
}

interface LocalMemoryPhoto {
  id: string;
  owner_id: string;
  album_id: string;
  page_id: string;
  image_path: string;
  image_local_uri: string | null;
  title: string | null;
  note: string | null;
  saved_at: string;
  position: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  sync_status: 'synced' | 'pending_create' | 'pending_update' | 'pending_delete' | 'conflict';
  last_synced_at: string | null;
  local_updated_at: string;
}

export interface MemoryAlbumRow {
  id: string;
  owner_id: string;
  title: string;
  cover_image_path: string | null;
  page_count: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface MemoryAlbumPageRow {
  id: string;
  album_id: string;
  page_number: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface MemoryPhotoRow {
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

function mapAlbum(row: LocalMemoryAlbum | MemoryAlbumRow): MemoryAlbum {
  const localRow = 'cover_image_local_uri' in row ? row : null;
  const localUri = localRow?.cover_image_local_uri;
  const isLocalUri = /^file:|^content:|^data:/i.test(row.cover_image_path ?? '');
  return {
    id: row.id,
    ownerId: row.owner_id,
    title: row.title,
    coverImagePath: row.cover_image_path,
    coverImageUrl: localUri || (isLocalUri ? row.cover_image_path : null),
    pageCount: row.page_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPage(row: LocalMemoryAlbumPage | MemoryAlbumPageRow): MemoryAlbumPage {
  return {
    id: row.id,
    albumId: row.album_id,
    pageNumber: row.page_number,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPhoto(row: LocalMemoryPhoto | MemoryPhotoRow): MemoryPhoto {
  const localRow = 'image_local_uri' in row ? row : null;
  const localUri = localRow?.image_local_uri;
  const isLocalUri = /^file:|^content:|^data:/i.test(row.image_path);
  return {
    id: row.id,
    ownerId: row.owner_id,
    albumId: row.album_id,
    pageId: row.page_id,
    imagePath: row.image_path,
    imageUrl: localUri || (isLocalUri ? row.image_path : null),
    title: row.title,
    note: row.note,
    savedAt: row.saved_at,
    position: row.position,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class MemoryGalleryDao {
  private readonly outboxDao: OutboxDao;

  constructor(private readonly db: SQLiteDatabase) {
    this.outboxDao = new OutboxDao(db);
  }

  /**
   * Keep active page numbers contiguous (1..n). Gaps (e.g. 1, 3 after deleting page 2)
   * would otherwise leak into the UI and make the next new page become "last + 1".
   * Numbers only ever move down into free slots, so the UNIQUE (album_id, page_number)
   * constraint is never violated.
   */
  private async normalizePageNumbers(albumId: string): Promise<void> {
    const pages = await this.db.getAllAsync<LocalMemoryAlbumPage>(
      `SELECT * FROM memory_album_pages
       WHERE album_id = ? AND deleted_at IS NULL
       ORDER BY page_number ASC, created_at ASC;`,
      albumId,
    );
    const now = new Date().toISOString();
    for (let index = 0; index < pages.length; index++) {
      const expected = index + 1;
      if (pages[index].page_number === expected) continue;
      await this.db.runAsync(
        `UPDATE memory_album_pages SET page_number = ?, updated_at = ?,
          sync_status = CASE WHEN sync_status = 'pending_create' THEN 'pending_create' ELSE 'pending_update' END,
          local_updated_at = ? WHERE id = ?;`,
        expected,
        now,
        now,
        pages[index].id,
      );
      await this.outboxDao.add('memory_album_pages', pages[index].id, 'UPDATE', {
        id: pages[index].id,
        album_id: albumId,
        page_number: expected,
        updated_at: now,
      });
    }
  }

  async getAlbums(ownerId: string): Promise<MemoryAlbum[]> {
    const rows = await this.db.getAllAsync<LocalMemoryAlbum>(
      `SELECT * FROM memory_albums
       WHERE owner_id = ? AND deleted_at IS NULL
       ORDER BY updated_at DESC;`,
      ownerId,
    );
    return rows.map(mapAlbum);
  }

  async getAlbumDetail(ownerId: string, albumId: string): Promise<MemoryAlbumDetail | null> {
    const album = await this.db.getFirstAsync<LocalMemoryAlbum>(
      `SELECT * FROM memory_albums
       WHERE id = ? AND owner_id = ? AND deleted_at IS NULL;`,
      albumId,
      ownerId,
    );
    if (!album) return null;

    await this.normalizePageNumbers(albumId);
    await this.ensureAlbumPages(albumId);
    const pages = await this.db.getAllAsync<LocalMemoryAlbumPage>(
      `SELECT * FROM memory_album_pages
       WHERE album_id = ? AND deleted_at IS NULL
       ORDER BY page_number ASC;`,
      albumId,
    );
    const photos = await this.db.getAllAsync<LocalMemoryPhoto>(
      `SELECT * FROM memory_photos
       WHERE album_id = ? AND owner_id = ? AND deleted_at IS NULL
       ORDER BY page_id ASC, position ASC;`,
      albumId,
      ownerId,
    );
    const normalizedPageCount = Math.max(1, pages.length);
    if (album.page_count !== normalizedPageCount) {
      const now = new Date().toISOString();
      await this.db.runAsync(
        `UPDATE memory_albums SET page_count = ?, updated_at = ?, sync_status = 'pending_update',
          local_updated_at = ? WHERE id = ?;`,
        normalizedPageCount,
        now,
        now,
        albumId,
      );
      await this.outboxDao.add('memory_albums', albumId, 'UPDATE', {
        id: albumId,
        owner_id: ownerId,
        page_count: normalizedPageCount,
        updated_at: now,
      });
      album.page_count = normalizedPageCount;
    }

    return {
      album: mapAlbum(album),
      pages: pages.map(mapPage),
      photos: photos.map(mapPhoto),
    };
  }

  async saveAlbums(albums: MemoryAlbum[]): Promise<void> {
    const now = new Date().toISOString();
    for (const album of albums) {
      await this.db.runAsync(
        `INSERT INTO memory_albums (
          id, owner_id, title, cover_image_path, cover_image_local_uri, page_count,
          created_at, updated_at, deleted_at,
          sync_status, last_synced_at, local_updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 'synced', ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          owner_id = excluded.owner_id,
          title = excluded.title,
          cover_image_path = excluded.cover_image_path,
          cover_image_local_uri = excluded.cover_image_local_uri,
          page_count = excluded.page_count,
          updated_at = excluded.updated_at,
          deleted_at = NULL,
          sync_status = 'synced',
          last_synced_at = excluded.last_synced_at,
          local_updated_at = excluded.local_updated_at
        WHERE memory_albums.sync_status = 'synced';`,
        album.id,
        album.ownerId,
        album.title,
        album.coverImagePath,
        album.coverImageUrl?.startsWith('file:')
          || album.coverImageUrl?.startsWith('content:')
          || album.coverImageUrl?.startsWith('data:')
          ? album.coverImageUrl
          : null,
        album.pageCount,
        album.createdAt,
        album.updatedAt,
        now,
        now,
      );
    }
  }

  async saveAlbumDetail(detail: MemoryAlbumDetail): Promise<void> {
    if (detail.album.title.trim()) {
      await this.saveAlbums([detail.album]);
    }
    const now = new Date().toISOString();

    for (const page of detail.pages) {
      await this.db.runAsync(
        `INSERT INTO memory_album_pages (
          id, album_id, page_number, created_at, updated_at, deleted_at,
          sync_status, last_synced_at, local_updated_at
        ) VALUES (?, ?, ?, ?, ?, NULL, 'synced', ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          album_id = excluded.album_id,
          page_number = excluded.page_number,
          updated_at = excluded.updated_at,
          deleted_at = NULL,
          sync_status = 'synced',
          last_synced_at = excluded.last_synced_at,
          local_updated_at = excluded.local_updated_at
        WHERE memory_album_pages.sync_status = 'synced';`,
        page.id,
        page.albumId,
        page.pageNumber,
        page.createdAt,
        page.updatedAt,
        now,
        now,
      );
    }

    for (const photo of detail.photos) {
      await this.db.runAsync(
        `INSERT INTO memory_photos (
          id, owner_id, album_id, page_id, image_path, image_local_uri,
          title, note, saved_at, position, created_at, updated_at, deleted_at,
          sync_status, last_synced_at, local_updated_at
        ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, NULL, 'synced', ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          owner_id = excluded.owner_id,
          album_id = excluded.album_id,
          page_id = excluded.page_id,
          image_path = excluded.image_path,
          title = excluded.title,
          note = excluded.note,
          saved_at = excluded.saved_at,
          position = excluded.position,
          updated_at = excluded.updated_at,
          deleted_at = NULL,
          sync_status = 'synced',
          last_synced_at = excluded.last_synced_at,
          local_updated_at = excluded.local_updated_at
        WHERE memory_photos.sync_status = 'synced';`,
        photo.id,
        photo.ownerId,
        photo.albumId,
        photo.pageId,
        photo.imagePath,
        photo.title,
        photo.note,
        photo.savedAt,
        photo.position,
        photo.createdAt,
        photo.updatedAt,
        now,
        now,
      );
    }
  }

  async savePage(page: MemoryAlbumPage): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync(
      `INSERT INTO memory_album_pages (
        id, album_id, page_number, created_at, updated_at, deleted_at,
        sync_status, last_synced_at, local_updated_at
      ) VALUES (?, ?, ?, ?, ?, NULL, 'synced', ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        album_id = excluded.album_id,
        page_number = excluded.page_number,
        updated_at = excluded.updated_at,
        deleted_at = NULL,
        sync_status = 'synced',
        last_synced_at = excluded.last_synced_at,
        local_updated_at = excluded.local_updated_at
        WHERE memory_album_pages.sync_status = 'synced';`,
      page.id,
      page.albumId,
      page.pageNumber,
      page.createdAt,
      page.updatedAt,
      now,
      now,
    );
  }

  async setPageCount(albumId: string, pageCount: number): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync(
      `UPDATE memory_albums SET page_count = ?, updated_at = ?, sync_status = 'synced',
        last_synced_at = ?, local_updated_at = ? WHERE id = ?;`,
      pageCount,
      now,
      now,
      now,
      albumId,
    );
  }

  /** Insert pages [fromNumber..toNumber] locally and queue them for sync. Call inside a transaction. */
  private async insertPages(
    albumId: string,
    fromNumber: number,
    toNumber: number,
    now: string,
  ): Promise<void> {
    for (let pageNumber = fromNumber; pageNumber <= toNumber; pageNumber++) {
      const page: MemoryAlbumPage = {
        id: generateUUID(),
        albumId,
        pageNumber,
        createdAt: now,
        updatedAt: now,
      };
      await this.db.runAsync(
        `INSERT INTO memory_album_pages (
          id, album_id, page_number, created_at, updated_at, deleted_at,
          sync_status, last_synced_at, local_updated_at
        ) VALUES (?, ?, ?, ?, ?, NULL, 'pending_create', NULL, ?);`,
        page.id,
        page.albumId,
        page.pageNumber,
        page.createdAt,
        page.updatedAt,
        now,
      );
      await this.outboxDao.add('memory_album_pages', page.id, 'INSERT', {
        id: page.id,
        album_id: page.albumId,
        page_number: page.pageNumber,
        created_at: page.createdAt,
        updated_at: page.updatedAt,
      });
    }
  }

  /** Top up older albums (created before the fixed 50-page rule) to PAGES_PER_ALBUM pages. */
  private async ensureAlbumPages(albumId: string): Promise<void> {
    const row = await this.db.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) AS count FROM memory_album_pages
       WHERE album_id = ? AND deleted_at IS NULL;`,
      albumId,
    );
    const count = row?.count ?? 0;
    if (count >= PAGES_PER_ALBUM) return;

    const now = new Date().toISOString();
    await this.db.withTransactionAsync(async () => {
      await this.insertPages(albumId, count + 1, PAGES_PER_ALBUM, now);
    });
  }

  async createAlbum(ownerId: string, input: CreateMemoryAlbumInput): Promise<MemoryAlbum> {
    const now = new Date().toISOString();
    const albumId = generateUUID();
    const album: MemoryAlbum = {
      id: albumId,
      ownerId,
      title: input.title.trim(),
      coverImagePath: input.coverImageUri
        ? `${ownerId}/${albumId}/cover/${safeFileName(input.coverImageName)}`
        : null,
      coverImageUrl: input.coverImageUri ?? null,
      pageCount: PAGES_PER_ALBUM,
      createdAt: now,
      updatedAt: now,
    };

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `INSERT INTO memory_albums (
          id, owner_id, title, cover_image_path, cover_image_local_uri, page_count,
          created_at, updated_at, deleted_at,
          sync_status, last_synced_at, local_updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 'pending_create', NULL, ?);`,
        album.id,
        album.ownerId,
        album.title,
        album.coverImagePath,
        input.coverImageUri ?? null,
        album.pageCount,
        album.createdAt,
        album.updatedAt,
        now,
      );
      await this.outboxDao.add('memory_albums', album.id, 'INSERT', {
        id: album.id,
        owner_id: album.ownerId,
        title: album.title,
        cover_image_path: album.coverImagePath,
        cover_image_local_uri: input.coverImageUri ?? null,
        page_count: album.pageCount,
        created_at: album.createdAt,
        updated_at: album.updatedAt,
      });
      await this.insertPages(albumId, 1, PAGES_PER_ALBUM, now);
    });

    return album;
  }

  async updateAlbum(ownerId: string, albumId: string, input: UpdateMemoryAlbumInput): Promise<MemoryAlbum> {
    const existing = await this.db.getFirstAsync<LocalMemoryAlbum>(
      `SELECT * FROM memory_albums
       WHERE id = ? AND owner_id = ? AND deleted_at IS NULL;`,
      albumId,
      ownerId,
    );
    if (!existing) throw new Error('Không tìm thấy album.');

    const now = new Date().toISOString();
    const updated: MemoryAlbum = {
      ...mapAlbum(existing),
      title: input.title.trim(),
      coverImagePath: input.removeCoverImage
        ? null
        : input.coverImageUri
          ? `${ownerId}/${albumId}/cover/${safeFileName(input.coverImageName)}`
          : existing.cover_image_path,
      coverImageUrl: input.removeCoverImage
        ? null
        : input.coverImageUri ?? (existing.cover_image_local_uri || existing.cover_image_path),
      pageCount: existing.page_count,
      updatedAt: now,
    };

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE memory_albums SET
          title = ?, cover_image_path = ?, cover_image_local_uri = ?, updated_at = ?,
          sync_status = 'pending_update', local_updated_at = ?
         WHERE id = ?;`,
        updated.title,
        updated.coverImagePath,
        input.coverImageUri ?? null,
        updated.updatedAt,
        now,
        albumId,
      );
      await this.outboxDao.add('memory_albums', albumId, 'UPDATE', {
        id: albumId,
        owner_id: ownerId,
        title: updated.title,
        cover_image_path: updated.coverImagePath,
        cover_image_local_uri: input.coverImageUri ?? null,
        page_count: updated.pageCount,
        remove_cover_image: input.removeCoverImage ?? false,
        updated_at: updated.updatedAt,
      });
    });
    return updated;
  }

  async deleteAlbum(ownerId: string, albumId: string): Promise<void> {
    const now = new Date().toISOString();
    const album = await this.db.getFirstAsync<LocalMemoryAlbum>(
      `SELECT * FROM memory_albums
       WHERE id = ? AND owner_id = ? AND deleted_at IS NULL;`,
      albumId,
      ownerId,
    );
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE memory_photos SET deleted_at = ?, updated_at = ?, sync_status = 'pending_delete',
          local_updated_at = ? WHERE album_id = ? AND owner_id = ?;`,
        now,
        now,
        now,
        albumId,
        ownerId,
      );
      await this.db.runAsync(
        `UPDATE memory_album_pages SET deleted_at = ?, updated_at = ?, sync_status = 'pending_delete',
          local_updated_at = ? WHERE album_id = ?;`,
        now,
        now,
        now,
        albumId,
      );
      await this.db.runAsync(
        `UPDATE memory_albums SET deleted_at = ?, updated_at = ?, sync_status = 'pending_delete',
          local_updated_at = ? WHERE id = ? AND owner_id = ?;`,
        now,
        now,
        now,
        albumId,
        ownerId,
      );
      await this.outboxDao.add('memory_albums', albumId, 'DELETE', {
        id: albumId,
        owner_id: ownerId,
        cover_image_path: album?.cover_image_path ?? null,
        deleted_at: now,
        updated_at: now,
      });
    });
  }

  async createPage(ownerId: string, albumId: string): Promise<MemoryAlbumPage> {
    const album = await this.db.getFirstAsync<LocalMemoryAlbum>(
      `SELECT * FROM memory_albums
       WHERE id = ? AND owner_id = ? AND deleted_at IS NULL;`,
      albumId,
      ownerId,
    );
    if (!album) throw new Error('Không tìm thấy album.');
    if (album.page_count >= 50) {
      throw new Error('Một album chỉ được có tối đa 50 trang giấy.');
    }

    await this.normalizePageNumbers(albumId);
    const lastPage = await this.db.getFirstAsync<{ page_number: number }>(
      `SELECT page_number FROM memory_album_pages
       WHERE album_id = ? AND deleted_at IS NULL
       ORDER BY page_number DESC LIMIT 1;`,
      albumId,
    );
    const now = new Date().toISOString();
    const page: MemoryAlbumPage = {
      id: generateUUID(),
      albumId,
      pageNumber: (lastPage?.page_number ?? 0) + 1,
      createdAt: now,
      updatedAt: now,
    };

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `INSERT INTO memory_album_pages (
          id, album_id, page_number, created_at, updated_at, deleted_at,
          sync_status, last_synced_at, local_updated_at
        ) VALUES (?, ?, ?, ?, ?, NULL, 'pending_create', NULL, ?);`,
        page.id,
        page.albumId,
        page.pageNumber,
        page.createdAt,
        page.updatedAt,
        now,
      );
      await this.outboxDao.add('memory_album_pages', page.id, 'INSERT', {
        id: page.id,
        album_id: page.albumId,
        page_number: page.pageNumber,
        created_at: page.createdAt,
        updated_at: page.updatedAt,
      });
      await this.db.runAsync(
        `UPDATE memory_albums SET page_count = ?, updated_at = ?, sync_status = 'pending_update',
          local_updated_at = ? WHERE id = ?;`,
        Math.max(1, album.page_count + 1),
        now,
        now,
        albumId,
      );
      await this.outboxDao.add('memory_albums', albumId, 'UPDATE', {
        id: albumId,
        owner_id: ownerId,
        page_count: Math.max(1, album.page_count + 1),
        updated_at: now,
      });
    });
    return page;
  }

  async deletePage(ownerId: string, albumId: string, pageId: string): Promise<void> {
    const album = await this.db.getFirstAsync<LocalMemoryAlbum>(
      `SELECT * FROM memory_albums
       WHERE id = ? AND owner_id = ? AND deleted_at IS NULL;`,
      albumId,
      ownerId,
    );
    if (!album) throw new Error('Không tìm thấy album.');
    if (album.page_count <= 1) {
      throw new Error('Album phải có ít nhất 1 trang giấy.');
    }

    const now = new Date().toISOString();
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE memory_photos SET deleted_at = ?, updated_at = ?, sync_status = 'pending_delete',
          local_updated_at = ? WHERE page_id = ? AND owner_id = ?;`,
        now,
        now,
        now,
        pageId,
        ownerId,
      );
      // Move the soft-deleted page to a unique negative page_number so it can never
      // collide with UNIQUE (album_id, page_number) when remaining pages are renumbered
      // or when a new page is created later.
      await this.db.runAsync(
        `UPDATE memory_album_pages SET deleted_at = ?, updated_at = ?, sync_status = 'pending_delete',
          local_updated_at = ?,
          page_number = -1 * (
            SELECT COALESCE(MAX(ABS(page_number)), 0) + 1
            FROM memory_album_pages WHERE album_id = ?
          )
         WHERE id = ? AND album_id = ?;`,
        now,
        now,
        now,
        albumId,
        pageId,
        albumId,
      );
      // Queue the page DELETE before the renumbering UPDATEs so the server frees the
      // page number before the following pages take it.
      await this.outboxDao.add('memory_album_pages', pageId, 'DELETE', {
        id: pageId,
        album_id: albumId,
        deleted_at: now,
        updated_at: now,
      });

      const remainingPages = await this.db.getAllAsync<MemoryAlbumPageRow>(
        `SELECT * FROM memory_album_pages
         WHERE album_id = ? AND deleted_at IS NULL
         ORDER BY page_number ASC;`,
        albumId,
      );
      for (let index = 0; index < remainingPages.length; index++) {
        await this.db.runAsync(
          `UPDATE memory_album_pages SET page_number = ?, updated_at = ?, sync_status = 'pending_update',
            local_updated_at = ? WHERE id = ?;`,
          index + 1,
          now,
          now,
          remainingPages[index].id,
        );
        await this.outboxDao.add('memory_album_pages', remainingPages[index].id, 'UPDATE', {
          id: remainingPages[index].id,
          album_id: albumId,
          page_number: index + 1,
          updated_at: now,
        });
      }

      await this.db.runAsync(
        `UPDATE memory_albums SET page_count = ?, updated_at = ?, sync_status = 'pending_update',
          local_updated_at = ? WHERE id = ?;`,
        remainingPages.length,
        now,
        now,
        albumId,
      );
      await this.outboxDao.add('memory_albums', albumId, 'UPDATE', {
        id: albumId,
        owner_id: ownerId,
        page_count: remainingPages.length,
        updated_at: now,
      });
    });
  }

  async createPhoto(input: CreateMemoryPhotoInput): Promise<MemoryPhoto> {
    const activeCount = await this.db.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) AS count FROM memory_photos
       WHERE page_id = ? AND deleted_at IS NULL;`,
      input.pageId,
    );
    if ((activeCount?.count ?? 0) >= 4) {
      throw new Error('Trang này đã đủ 4 ảnh. Hãy tạo trang mới hoặc chuyển sang trang khác.');
    }

    const occupied = await this.db.getFirstAsync<{ id: string }>(
      `SELECT id FROM memory_photos
       WHERE page_id = ? AND position = ? AND deleted_at IS NULL;`,
      input.pageId,
      input.position,
    );
    if (occupied) throw new Error('Vị trí ảnh này đã được sử dụng.');

    const now = new Date().toISOString();
    const fileName = safeFileName(input.imageName);
    const remotePath = `${input.ownerId}/${input.albumId}/${generateUUID()}/${fileName}`;
    const photoId = remotePath.split('/')[2];
    const photo: MemoryPhoto = {
      id: photoId,
      ownerId: input.ownerId,
      albumId: input.albumId,
      pageId: input.pageId,
      imagePath: remotePath,
      imageUrl: input.imageUri,
      title: input.title?.trim() || null,
      note: input.note?.trim() || null,
      savedAt: now,
      position: input.position,
      createdAt: now,
      updatedAt: now,
    };

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `INSERT INTO memory_photos (
          id, owner_id, album_id, page_id, image_path, image_local_uri,
          title, note, saved_at, position, created_at, updated_at, deleted_at,
          sync_status, last_synced_at, local_updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'pending_create', NULL, ?);`,
        photo.id,
        photo.ownerId,
        photo.albumId,
        photo.pageId,
        photo.imagePath,
        input.imageUri,
        photo.title,
        photo.note,
        photo.savedAt,
        photo.position,
        photo.createdAt,
        photo.updatedAt,
        now,
      );
      await this.outboxDao.add('memory_photos', photo.id, 'INSERT', {
        id: photo.id,
        owner_id: photo.ownerId,
        album_id: photo.albumId,
        page_id: photo.pageId,
        image_path: photo.imagePath,
        image_local_uri: input.imageUri,
        title: photo.title,
        note: photo.note,
        saved_at: photo.savedAt,
        position: photo.position,
        created_at: photo.createdAt,
        updated_at: photo.updatedAt,
      });
    });
    return photo;
  }

  async updatePhoto(
    ownerId: string,
    photoId: string,
    input: UpdateMemoryPhotoInput,
  ): Promise<MemoryPhoto> {
    const existing = await this.db.getFirstAsync<LocalMemoryPhoto>(
      `SELECT * FROM memory_photos
       WHERE id = ? AND owner_id = ? AND deleted_at IS NULL;`,
      photoId,
      ownerId,
    );
    if (!existing) throw new Error('Không tìm thấy ảnh.');

    const now = new Date().toISOString();
    const updated: MemoryPhoto = {
      ...mapPhoto(existing),
      title: input.title !== undefined ? input.title?.trim() || null : existing.title,
      note: input.note !== undefined ? input.note?.trim() || null : existing.note,
      updatedAt: now,
    };

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE memory_photos SET
          title = ?, note = ?, updated_at = ?, sync_status = 'pending_update',
          local_updated_at = ? WHERE id = ?;`,
        updated.title,
        updated.note,
        updated.updatedAt,
        now,
        photoId,
      );
      await this.outboxDao.add('memory_photos', photoId, 'UPDATE', {
        id: photoId,
        owner_id: ownerId,
        title: updated.title,
        note: updated.note,
        updated_at: updated.updatedAt,
      });
    });
    return updated;
  }

  async deletePhoto(ownerId: string, photoId: string): Promise<void> {
    const now = new Date().toISOString();
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE memory_photos SET deleted_at = ?, updated_at = ?, sync_status = 'pending_delete',
          local_updated_at = ? WHERE id = ? AND owner_id = ?;`,
        now,
        now,
        now,
        photoId,
        ownerId,
      );
      await this.outboxDao.add('memory_photos', photoId, 'DELETE', {
        id: photoId,
        owner_id: ownerId,
        deleted_at: now,
        updated_at: now,
      });
    });
  }

  async upsertAlbumFromRemote(row: MemoryAlbumRow): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync(
      `INSERT INTO memory_albums (
        id, owner_id, title, cover_image_path, cover_image_local_uri, page_count,
        created_at, updated_at, deleted_at,
        sync_status, last_synced_at, local_updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        owner_id = excluded.owner_id,
        title = excluded.title,
        cover_image_path = excluded.cover_image_path,
        cover_image_local_uri = NULL,
        page_count = excluded.page_count,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at,
        sync_status = 'synced',
        last_synced_at = excluded.last_synced_at,
        local_updated_at = excluded.local_updated_at
        WHERE memory_albums.sync_status = 'synced';`,
      row.id,
      row.owner_id,
      row.title,
      row.cover_image_path,
      null,
      row.page_count,
      row.created_at,
      row.updated_at,
      row.deleted_at,
      now,
      now,
    );
  }

  async upsertPageFromRemote(row: MemoryAlbumPageRow): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync(
      `INSERT INTO memory_album_pages (
        id, album_id, page_number, created_at, updated_at, deleted_at,
        sync_status, last_synced_at, local_updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'synced', ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        album_id = excluded.album_id,
        page_number = excluded.page_number,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at,
        sync_status = 'synced',
        last_synced_at = excluded.last_synced_at,
        local_updated_at = excluded.local_updated_at
        WHERE memory_album_pages.sync_status = 'synced';`,
      row.id,
      row.album_id,
      row.page_number,
      row.created_at,
      row.updated_at,
      row.deleted_at,
      now,
      now,
    );
  }

  async upsertPhotoFromRemote(row: MemoryPhotoRow): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync(
      `INSERT INTO memory_photos (
        id, owner_id, album_id, page_id, image_path, image_local_uri,
        title, note, saved_at, position, created_at, updated_at, deleted_at,
        sync_status, last_synced_at, local_updated_at
      ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 'synced', ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        owner_id = excluded.owner_id,
        album_id = excluded.album_id,
        page_id = excluded.page_id,
        image_path = excluded.image_path,
        title = excluded.title,
        note = excluded.note,
        saved_at = excluded.saved_at,
        position = excluded.position,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at,
        sync_status = 'synced',
        last_synced_at = excluded.last_synced_at,
        local_updated_at = excluded.local_updated_at
        WHERE memory_photos.sync_status = 'synced';`,
      row.id,
      row.owner_id,
      row.album_id,
      row.page_id,
      row.image_path,
      row.title,
      row.note,
      row.saved_at,
      row.position,
      row.created_at,
      row.updated_at,
      row.deleted_at,
      now,
      now,
    );
  }

  async markSynced(table: 'memory_albums' | 'memory_album_pages' | 'memory_photos', id: string): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync(
      `UPDATE ${table} SET sync_status = 'synced', last_synced_at = ? WHERE id = ?;`,
      now,
      id,
    );
  }
}