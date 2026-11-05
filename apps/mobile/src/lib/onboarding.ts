import * as SecureStore from 'expo-secure-store';

const SK_ONBOARDED = 'pawavox.onboarding.seen';

export async function hasSeenOnboarding(): Promise<boolean> {
  const v = await SecureStore.getItemAsync(SK_ONBOARDED);
  return v === '1';
}

export async function markOnboardingSeen(): Promise<void> {
  await SecureStore.setItemAsync(SK_ONBOARDED, '1', {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}
