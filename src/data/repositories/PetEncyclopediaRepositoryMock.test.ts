import type {
  CreatePetEncyclopediaEntryInput,
  EncyclopediaSectionKey,
} from '@/domain/entities/PetEncyclopedia';
import { AuthRepositoryMock } from './AuthRepositoryMock';
import { PetEncyclopediaRepositoryMock } from './PetEncyclopediaRepositoryMock';

const SECTION_KEYS: EncyclopediaSectionKey[] = [
  'basic_info',
  'appearance',
  'temperament',
  'nutrition',
  'care',
  'health',
  'habitat',
];

function createInput(): CreatePetEncyclopediaEntryInput {
  return {
    species: 'bird',
    nameEn: 'Budgerigar',
    nameVi: 'Vẹt Budgie',
    description: 'Giống chim nhỏ, thông minh và thân thiện.',
    sections: SECTION_KEYS.map((key) => ({
      key,
      title: key,
      content: `Nội dung ${key}`,
    })),
  };
}

describe('PetEncyclopediaRepositoryMock', () => {
  jest.setTimeout(15000);
  it('allows admin CRUD and rejects owner mutations', async () => {
    const authRepository = new AuthRepositoryMock();
    const repository = new PetEncyclopediaRepositoryMock(authRepository);

    await authRepository.signIn('demo@pawcare.vn', 'Demo@123');
    await expect(repository.createEntry(createInput())).rejects.toThrow('Chỉ quản trị viên');

    await authRepository.signIn('admin@pawcare.vn', 'Admin@123');
    const created = await repository.createEntry(createInput());
    expect(created.sections).toHaveLength(7);

    const updated = await repository.updateEntry(created.id, {
      nameVi: 'Vẹt Budgie cập nhật',
      imageUri: 'file://encyclopedia-cover.jpg',
    });
    expect(updated.nameVi).toBe('Vẹt Budgie cập nhật');
    expect(updated.imageUrl).toBe('file://encyclopedia-cover.jpg');

    const withoutImage = await repository.updateEntry(created.id, {
      removeImage: true,
    });
    expect(withoutImage.imageUrl).toBeNull();

    await repository.deleteEntry(created.id);
    await expect(repository.getEntryById(created.id)).resolves.toBeNull();
  });

  it('rejects duplicate breed names within the same species', async () => {
    const authRepository = new AuthRepositoryMock();
    const repository = new PetEncyclopediaRepositoryMock(authRepository);
    await authRepository.signIn('admin@pawcare.vn', 'Admin@123');

    await repository.createEntry(createInput());
    await expect(repository.createEntry(createInput())).rejects.toThrow(
      'Tên giống này đã tồn tại',
    );
  });

  it('allows admin to create a custom species and rejects owner creation', async () => {
    const authRepository = new AuthRepositoryMock();
    const repository = new PetEncyclopediaRepositoryMock(authRepository);

    await authRepository.signIn('demo@pawcare.vn', 'Demo@123');
    await expect(repository.createSpecies('Thỏ')).rejects.toThrow('Chỉ quản trị viên');

    await authRepository.signIn('admin@pawcare.vn', 'Admin@123');
    const species = await repository.createSpecies('Thỏ');
    expect(species.labelVi).toBe('Thỏ');
    expect((await repository.getSpecies()).some((item) => item.code === species.code)).toBe(true);
  });

  it('shares Admin changes with a Client repository instance in the same app session', async () => {
    const authRepository = new AuthRepositoryMock();
    const adminRepository = new PetEncyclopediaRepositoryMock(authRepository);
    const clientRepository = new PetEncyclopediaRepositoryMock(authRepository);

    await authRepository.signIn('admin@pawcare.vn', 'Admin@123');
    const created = await adminRepository.createEntry({
      ...createInput(),
      nameVi: 'Vẹt đồng bộ',
      nameEn: 'Shared Parrot',
    });

    await authRepository.signIn('demo@pawcare.vn', 'Demo@123');
    await expect(clientRepository.getEntryById(created.id)).resolves.toMatchObject({
      nameVi: 'Vẹt đồng bộ',
    });

    await authRepository.signIn('admin@pawcare.vn', 'Admin@123');
    await adminRepository.updateEntry(created.id, { nameVi: 'Vẹt đã sửa' });
    await authRepository.signIn('demo@pawcare.vn', 'Demo@123');
    await expect(clientRepository.getEntryById(created.id)).resolves.toMatchObject({
      nameVi: 'Vẹt đã sửa',
    });

    await authRepository.signIn('admin@pawcare.vn', 'Admin@123');
    await adminRepository.deleteEntry(created.id);
    await authRepository.signIn('demo@pawcare.vn', 'Demo@123');
    await expect(clientRepository.getEntryById(created.id)).resolves.toBeNull();
  });
});
