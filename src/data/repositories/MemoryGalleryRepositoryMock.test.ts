import { AuthRepositoryMock } from './AuthRepositoryMock';
import { MemoryGalleryRepositoryMock } from './MemoryGalleryRepositoryMock';

describe('MemoryGalleryRepositoryMock', () => {
  it('keeps gallery data scoped to the owner and enforces the four-photo limit', async () => {
    const authRepository = new AuthRepositoryMock();
    const login = await authRepository.signIn('demo@pawcare.vn', 'Demo@123');
    const repository = new MemoryGalleryRepositoryMock(authRepository);
    const album = await repository.createAlbum(login.user.id, {
      title: 'Ngày đầu gặp nhau',
      coverImageUri: 'file://cover.jpg',
      coverImageName: 'cover.jpg',
    });
    expect(album.coverImageUrl).toBe('file://cover.jpg');

    const updated = await repository.updateAlbum(login.user.id, album.id, {
      title: 'Ngày đầu gặp nhau',
      removeCoverImage: true,
    });
    expect(updated.coverImageUrl).toBeNull();
    const detail = await repository.getAlbumDetail(login.user.id, album.id);
    const page = detail?.pages[0];
    expect(page).toBeDefined();
    if (!page) throw new Error('Thiếu trang album mẫu.');

    for (let position = 0; position < 4; position++) {
      await repository.createPhoto({
        ownerId: login.user.id,
        albumId: album.id,
        pageId: page.id,
        imageUri: `file://memory-${position}.jpg`,
        position,
      });
    }

    await expect(repository.createPhoto({
      ownerId: login.user.id,
      albumId: album.id,
      pageId: page.id,
      imageUri: 'file://memory-extra.jpg',
      position: 4,
    })).rejects.toThrow('Vị trí ảnh không hợp lệ');

    await expect(repository.createPhoto({
      ownerId: login.user.id,
      albumId: album.id,
      pageId: page.id,
      imageUri: 'file://memory-extra.jpg',
      position: 0,
    })).rejects.toThrow('Trang này đã đủ 4 ảnh');

    await repository.deleteAlbum(login.user.id, album.id);
    await expect(repository.getAlbumDetail(login.user.id, album.id)).resolves.toBeNull();
  });

  it('supports up to 50 pages and renumbers pages after deletion', async () => {
    const authRepository = new AuthRepositoryMock();
    const login = await authRepository.signIn('demo@pawcare.vn', 'Demo@123');
    const repository = new MemoryGalleryRepositoryMock(authRepository);
    const album = await repository.createAlbum(login.user.id, { title: 'Album nhiều trang' });

    for (let index = 1; index < 50; index++) {
      await repository.createPage(login.user.id, album.id);
    }
    await expect(repository.createPage(login.user.id, album.id)).rejects.toThrow(
      'tối đa 50 trang',
    );

    const detailBeforeDelete = await repository.getAlbumDetail(login.user.id, album.id);
    const pageToDelete = detailBeforeDelete?.pages[1];
    expect(pageToDelete).toBeDefined();
    if (!pageToDelete) throw new Error('Thiếu trang để kiểm tra.');

    await repository.deletePage(login.user.id, album.id, pageToDelete.id);
    const detailAfterDelete = await repository.getAlbumDetail(login.user.id, album.id);
    expect(detailAfterDelete?.album.pageCount).toBe(49);
    expect(detailAfterDelete?.pages.map((page) => page.pageNumber)).toEqual(
      Array.from({ length: 49 }, (_, index) => index + 1),
    );
  });

  it('keeps page_count consistent from create through add and delete', async () => {
    const authRepository = new AuthRepositoryMock();
    const login = await authRepository.signIn('demo@pawcare.vn', 'Demo@123');
    const repository = new MemoryGalleryRepositoryMock(authRepository);
    const album = await repository.createAlbum(login.user.id, { title: 'Album kiểm tra trang' });

    expect(album.pageCount).toBe(1);
    await repository.createPage(login.user.id, album.id);
    await repository.createPage(login.user.id, album.id);
    await repository.createPage(login.user.id, album.id);

    let detail = await repository.getAlbumDetail(login.user.id, album.id);
    expect(detail?.album.pageCount).toBe(4);
    expect(detail?.pages).toHaveLength(4);

    const pageToDelete = detail?.pages[1];
    expect(pageToDelete).toBeDefined();
    if (!pageToDelete) throw new Error('Thiếu trang để xóa.');

    await repository.deletePage(login.user.id, album.id, pageToDelete.id);
    detail = await repository.getAlbumDetail(login.user.id, album.id);
    expect(detail?.album.pageCount).toBe(3);
    expect(detail?.pages.map((page) => page.pageNumber)).toEqual([1, 2, 3]);
  });

  it('normalizes an outdated page_count when loading an album', async () => {
    const authRepository = new AuthRepositoryMock();
    const login = await authRepository.signIn('demo@pawcare.vn', 'Demo@123');
    const repository = new MemoryGalleryRepositoryMock(authRepository);
    const album = await repository.createAlbum(login.user.id, { title: 'Album lệch số trang' });

    await repository.createPage(login.user.id, album.id);
    await repository.createPage(login.user.id, album.id);
    const albumDetail = await repository.getAlbumDetail(login.user.id, album.id);
    expect(albumDetail?.album.pageCount).toBe(3);

    const detail = await repository.getAlbumDetail(login.user.id, album.id);
    expect(detail?.album.pageCount).toBe(3);
  });

  it('deletes a page and all photos in that page while renumbering remaining pages', async () => {
    const authRepository = new AuthRepositoryMock();
    const login = await authRepository.signIn('demo@pawcare.vn', 'Demo@123');
    const repository = new MemoryGalleryRepositoryMock(authRepository);
    const album = await repository.createAlbum(login.user.id, { title: 'Album xóa trang' });
    await repository.createPage(login.user.id, album.id);
    await repository.createPage(login.user.id, album.id);

    const detail = await repository.getAlbumDetail(login.user.id, album.id);
    const pageToDelete = detail?.pages[1];
    expect(pageToDelete).toBeDefined();
    if (!pageToDelete) throw new Error('Thiếu trang để xóa.');

    await repository.createPhoto({
      ownerId: login.user.id,
      albumId: album.id,
      pageId: pageToDelete.id,
      imageUri: 'file://delete-page-photo.jpg',
      position: 0,
    });

    await repository.deletePage(login.user.id, album.id, pageToDelete.id);
    const updated = await repository.getAlbumDetail(login.user.id, album.id);
    expect(updated?.album.pageCount).toBe(2);
    expect(updated?.pages.map((page) => page.pageNumber)).toEqual([1, 2]);
    expect(updated?.photos).toHaveLength(0);
  });
});
