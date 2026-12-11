import { ArticleRepositorySupabase } from './ArticleRepositorySupabase';
import { supabase } from '../remote/supabaseClient';

jest.mock('../remote/supabaseClient', () => ({
  supabase: {
    from: jest.fn(),
    auth: { getSession: jest.fn() },
  },
}));

jest.mock('../local/database', () => ({
  getDatabase: jest.fn().mockRejectedValue(new Error('SQLite unavailable in repository unit test')),
}));

describe('ArticleRepositorySupabase', () => {
  const repository = new ArticleRepositorySupabase();
  const mockFrom = supabase.from as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('filters published articles by category, species, and search text', async () => {
    const row = {
      id: 'article-1',
      author_id: 'admin-1',
      category_id: 'care',
      title: 'Dog care',
      slug: 'dog-care',
      cover_image_url: null,
      excerpt: 'Care guide',
      content: 'Article content',
      target_species: 'dog',
      source_url: null,
      source_name: null,
      status: 'published',
      views_count: 2,
      published_at: '2026-12-01T00:00:00Z',
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      blog_categories: { name: 'Care', icon: 'book' },
      profiles: { full_name: 'Editor' },
    };
    const query = {
      select: jest.fn(),
      eq: jest.fn(),
      is: jest.fn(),
      order: jest.fn(),
      or: jest.fn(),
      limit: jest.fn(),
    };
    for (const method of [query.select, query.eq, query.is, query.order, query.or]) {
      method.mockReturnValue(query);
    }
    query.limit.mockResolvedValue({ data: [row], error: null });
    mockFrom.mockReturnValue(query);

    const result = await repository.getPublishedArticles({
      categoryId: 'care',
      species: 'dog',
      search: '  guide  ',
      limit: 5,
    });

    expect(result).toEqual([
      expect.objectContaining({
        id: 'article-1',
        authorName: 'Editor',
        categoryName: 'Care',
        targetSpecies: 'dog',
        viewsCount: 2,
      }),
    ]);
    expect(query.eq).toHaveBeenCalledWith('status', 'published');
    expect(query.eq).toHaveBeenCalledWith('category_id', 'care');
    expect(query.or).toHaveBeenCalledWith('target_species.eq.dog,target_species.eq.all');
    expect(query.or).toHaveBeenCalledWith('title.ilike.%guide%,excerpt.ilike.%guide%');
    expect(query.limit).toHaveBeenCalledWith(5);
  });

  it('creates a trimmed article with an accent-free unique slug', async () => {
    const row = {
      id: 'article-2',
      author_id: 'admin-1',
      category_id: null,
      title: 'Chăm sóc chó',
      slug: 'cham-soc-cho-1234',
      cover_image_url: null,
      excerpt: 'Short',
      content: 'Details',
      target_species: 'all',
      source_url: null,
      source_name: null,
      status: 'draft',
      views_count: 0,
      published_at: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      blog_categories: null,
      profiles: null,
    };
    const query = {
      insert: jest.fn(),
      select: jest.fn(),
      single: jest.fn().mockResolvedValue({ data: row, error: null }),
    };
    query.insert.mockReturnValue(query);
    query.select.mockReturnValue(query);
    mockFrom.mockReturnValue(query);
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({
      data: { session: { user: { id: 'admin-1' } } },
    });

    const result = await repository.createArticle({
      title: '  Chăm sóc chó!  ',
      excerpt: '  Short  ',
      content: '  Details  ',
      status: 'draft',
      targetSpecies: 'all',
    });

    expect(query.insert).toHaveBeenCalledWith(expect.objectContaining({
      author_id: 'admin-1',
      title: 'Chăm sóc chó!',
      slug: expect.stringMatching(/^cham-soc-cho-\d{4}$/),
      excerpt: 'Short',
      content: 'Details',
      status: 'draft',
      published_at: null,
    }));
    expect(result.id).toBe('article-2');
  });

  it('updates article content and sets a publication timestamp when publishing a draft', async () => {
    const row = {
      id: 'article-2',
      author_id: 'admin-1',
      category_id: null,
      title: 'Updated guide',
      slug: 'updated-guide',
      cover_image_url: null,
      excerpt: 'Updated',
      content: 'New content',
      target_species: 'all',
      source_url: null,
      source_name: null,
      status: 'published',
      views_count: 0,
      published_at: '2026-12-11T00:00:00Z',
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-11T00:00:00Z',
      blog_categories: null,
      profiles: null,
    };
    const query = {
      update: jest.fn(),
      eq: jest.fn(),
      select: jest.fn(),
      single: jest.fn().mockResolvedValue({ data: row, error: null }),
    };
    query.update.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.select.mockReturnValue(query);
    mockFrom.mockReturnValue(query);

    await expect(repository.updateArticle('article-2', {
      title: '  Updated guide  ',
      content: '  New content  ',
      status: 'published',
    })).resolves.toEqual(expect.objectContaining({ status: 'published', title: 'Updated guide' }));

    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Updated guide',
      content: 'New content',
      status: 'published',
      published_at: expect.any(String),
      updated_at: expect.any(String),
    }));
    expect(query.eq).toHaveBeenCalledWith('id', 'article-2');
  });
});
