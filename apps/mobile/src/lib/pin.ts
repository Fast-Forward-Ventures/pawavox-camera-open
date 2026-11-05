import * as SecureStore from 'expo-secure-store';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, randomBytes } from '@noble/hashes/utils';

const SK_PIN_HASH = 'pawavox.pin.hash';
const SK_PIN_SALT = 'pawavox.pin.salt';

function hash(pin: string, saltHex: string): string {
  const input = new TextEncoder().encode(`${saltHex}:${pin}`);
  return bytesToHex(sha256(input));
}

export async function isPinSet(): Promise<boolean> {
  const h = await SecureStore.getItemAsync(SK_PIN_HASH);
  return typeof h === 'string' && h.length === 64;
}

export async function setPin(pin: string): Promise<void> {
  if (!/^\d{4,6}$/.test(pin)) {
    throw new Error('PIN must be 4 to 6 digits');
  }
  const saltHex = bytesToHex(randomBytes(16));
  const h = hash(pin, saltHex);
  await SecureStore.setItemAsync(SK_PIN_SALT, saltHex, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  await SecureStore.setItemAsync(SK_PIN_HASH, h, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function verifyPin(pin: string): Promise<boolean> {
  const [h, salt] = await Promise.all([
    SecureStore.getItemAsync(SK_PIN_HASH),
    SecureStore.getItemAsync(SK_PIN_SALT),
  ]);
  if (!h || !salt) return false;
  return hash(pin, salt) === h;
}

export async function clearPin(): Promise<void> {
  await SecureStore.deleteItemAsync(SK_PIN_HASH);
  await SecureStore.deleteItemAsync(SK_PIN_SALT);
}
