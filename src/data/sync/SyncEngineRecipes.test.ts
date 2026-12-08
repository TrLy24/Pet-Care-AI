/**
 * PawCare AI — SyncEngine pet_recipes Payload Sanitization Tests
 */
import { sanitizeServerPayload } from './SyncEngine';

describe('SyncEngine pet_recipes sanitizeServerPayload', () => {
  it('chuyển đổi ingredients và steps từ JSON string sang JSONB array và loại bỏ cột nội bộ SQLite', async () => {
    const rawPayload = {
      id: 'e1111111-1111-1111-1111-111111111111',
      title: 'Pate Ức Gà',
      slug: 'pate-uc-ga',
      species: 'dog',
      life_stage: 'adult',
      prep_time_minutes: '25',
      servings_base_weight_kg: '5.5',
      calories_per_serving: '220',
      ingredients: JSON.stringify([
        { name: 'Ức gà', amount: '120', unit: 'g', isOptional: 0 },
      ]),
      steps: JSON.stringify([{ order: '1', instruction: 'Hấp chín' }]),
      status: 'published',
      sync_status: 'pending_create',
      last_synced_at: null,
      local_updated_at: '2026-11-16T00:00:00.000Z',
    };

    const sanitized = await sanitizeServerPayload('pet_recipes', rawPayload);

    expect(sanitized.sync_status).toBeUndefined();
    expect(sanitized.last_synced_at).toBeUndefined();
    expect(sanitized.local_updated_at).toBeUndefined();
    expect(sanitized.prep_time_minutes).toBe(25);
    expect(sanitized.servings_base_weight_kg).toBe(5.5);
    expect(sanitized.calories_per_serving).toBe(220);
    expect(sanitized.ingredients).toEqual([
      { name: 'Ức gà', amount: 120, unit: 'g', isOptional: false },
    ]);
    expect(sanitized.steps).toEqual([{ order: 1, instruction: 'Hấp chín' }]);
  });

  it('chuẩn hóa enum không hợp lệ và fallback mảng rỗng khi JSON bị lỗi', async () => {
    const sanitized = await sanitizeServerPayload('pet_recipes', {
      species: 'hamster',
      life_stage: 'unknown_stage',
      status: 'archived',
      ingredients: '{bad-json',
      steps: null,
    });

    expect(sanitized.species).toBe('all');
    expect(sanitized.life_stage).toBe('all');
    expect(sanitized.status).toBe('draft');
    expect(sanitized.ingredients).toEqual([]);
    expect(sanitized.steps).toEqual([]);
  });
});
