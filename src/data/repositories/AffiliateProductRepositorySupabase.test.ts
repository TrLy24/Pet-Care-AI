import { AffiliateProductRepositorySupabase } from './AffiliateProductRepositorySupabase';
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

describe('AffiliateProductRepositorySupabase', () => {
  const repository = new AffiliateProductRepositorySupabase();
  const mockFrom = supabase.from as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('filters active products for the selected pet type and maps prices', async () => {
    const row = {
      id: 'product-1',
      name: 'Cat food',
      slug: 'cat-food',
      description: 'Food',
      image_url: null,
      price: '125000',
      category_id: 'food',
      pet_type: 'cat',
      merchant_name: 'Store',
      affiliate_url: 'https://example.test/product',
      status: 'active',
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      created_by: 'admin-1',
      product_categories: { name: 'Food', icon: 'tag' },
    };
    const query = {
      select: jest.fn(),
      eq: jest.fn(),
      is: jest.fn(),
      order: jest.fn(),
      or: jest.fn(),
      limit: jest.fn(),
    };
    for (const method of [query.select, query.eq, query.is, query.order]) {
      method.mockReturnValue(query);
    }
    query.or.mockReturnValue(query);
    query.limit.mockResolvedValue({ data: [row], error: null });
    mockFrom.mockReturnValue(query);

    const products = await repository.getActiveProducts({
      petType: 'cat',
      search: '  food  ',
      limit: 3,
    });

    expect(products).toEqual([
      expect.objectContaining({
        id: 'product-1',
        name: 'Cat food',
        price: 125000,
        categoryName: 'Food',
        petType: 'cat',
      }),
    ]);
    expect(query.eq).toHaveBeenCalledWith('status', 'active');
    expect(query.or).toHaveBeenCalledWith('pet_type.eq.cat,pet_type.eq.all');
    expect(query.or).toHaveBeenCalledWith('name.ilike.%food%,description.ilike.%food%,merchant_name.ilike.%food%');
  });

  it('creates a product and associates requested articles', async () => {
    const productRow = {
      id: 'product-2',
      name: 'Dog food',
      slug: 'dog-food-1234',
      description: 'Food',
      image_url: null,
      price: 99000,
      category_id: null,
      pet_type: 'dog',
      merchant_name: 'Store',
      affiliate_url: 'https://example.test/dog-food',
      status: 'active',
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      created_by: 'admin-1',
      product_categories: null,
    };
    const productQuery = {
      insert: jest.fn(),
      select: jest.fn(),
      single: jest.fn().mockResolvedValue({ data: productRow, error: null }),
    };
    productQuery.insert.mockReturnValue(productQuery);
    productQuery.select.mockReturnValue(productQuery);
    const linksUpsert = jest.fn().mockResolvedValue({ error: null });
    mockFrom.mockImplementation((table: string) => (
      table === 'affiliate_products'
        ? productQuery
        : { upsert: linksUpsert }
    ));
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({
      data: { session: { user: { id: 'admin-1' } } },
    });

    const result = await repository.createProduct({
      name: '  Dog food  ',
      description: '  Food  ',
      price: 99000,
      petType: 'dog',
      merchantName: '  Store  ',
      affiliateUrl: '  https://example.test/dog-food  ',
      articleIds: ['article-1', 'article-2'],
    });

    expect(productQuery.insert).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Dog food',
      description: 'Food',
      slug: expect.stringMatching(/^dog-food-\d{4}$/),
      affiliate_url: 'https://example.test/dog-food',
      created_by: 'admin-1',
    }));
    expect(linksUpsert).toHaveBeenCalledWith([
      { article_id: 'article-1', product_id: 'product-2' },
      { article_id: 'article-2', product_id: 'product-2' },
    ]);
    expect(result.articleIds).toEqual(['article-1', 'article-2']);
  });

  it('updates product details and status', async () => {
    const row = {
      id: 'product-1',
      name: 'Updated food',
      slug: 'updated-food',
      description: 'Updated description',
      image_url: null,
      price: 135000,
      category_id: null,
      pet_type: 'cat',
      merchant_name: 'Store',
      affiliate_url: 'https://example.test/updated-food',
      status: 'draft',
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-11T00:00:00Z',
      created_by: 'admin-1',
      product_categories: null,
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

    await expect(repository.updateProduct('product-1', {
      name: '  Updated food  ',
      description: '  Updated description  ',
      status: 'draft',
    })).resolves.toEqual(expect.objectContaining({ name: 'Updated food', status: 'draft' }));

    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Updated food',
      description: 'Updated description',
      status: 'draft',
      updated_at: expect.any(String),
    }));
    expect(query.eq).toHaveBeenCalledWith('id', 'product-1');
  });
});
