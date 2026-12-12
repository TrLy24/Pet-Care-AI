import * as Linking from 'expo-linking';

import { createPetFoundUrl } from './petIdentityLink';

jest.mock('expo-linking', () => ({
  createURL: jest.fn(),
}));

describe('createPetFoundUrl', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates a public web URL when the deployed app URL is configured', () => {
    expect(createPetFoundUrl('token /?', ' https://pets.example/ ')).toBe(
      'https://pets.example/pet-found?token=token%20%2F%3F',
    );
    expect(Linking.createURL).not.toHaveBeenCalled();
  });

  it('uses Expo Linking to create the current platform deep link when no web URL is configured', () => {
    (Linking.createURL as jest.Mock).mockReturnValue('exp://localhost:8081/--/pet-found?token=token-1');

    expect(createPetFoundUrl('token-1')).toBe('exp://localhost:8081/--/pet-found?token=token-1');
    expect(Linking.createURL).toHaveBeenCalledWith('pet-found', { queryParams: { token: 'token-1' } });
  });
});
