import * as Linking from 'expo-linking';

export function createPetFoundUrl(token: string, publicAppUrl?: string): string {
  const appUrl = publicAppUrl?.trim().replace(/\/+$/, '');
  if (appUrl) {
    return `${appUrl}/pet-found?token=${encodeURIComponent(token)}`;
  }

  return Linking.createURL('pet-found', { queryParams: { token } });
}
