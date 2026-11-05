import * as SecureStore from 'expo-secure-store';
import { schnorr } from '@noble/curves/secp256k1';
import { sha256 } from '@noble/hashes/sha256';
import { hmac } from '@noble/hashes/hmac';
import { bytesToHex, hexToBytes, randomBytes } from '@noble/hashes/utils';
import { bech32 } from '@scure/base';
import { generateMnemonic, mnemonicToSeedSync, validateMnemonic } from '@scure/bip39';
import { wordlist as english } from '@scure/bip39/wordlists/english.js';

const SK_NSEC = 'pawavox.identity.nsec_hex';
const SK_MNEMONIC = 'pawavox.identity.mnemonic';
const SK_RECOVERY_SET_UP = 'pawavox.identity.recovery_setup';

export type Identity = {
  nsecHex: string;
  npubHex: string;
  nsecBech32: string;
  npubBech32: string;
};

function encodeBech32(prefix: 'nsec' | 'npub', bytes: Uint8Array): string {
  const words = bech32.toWords(bytes);
  return bech32.encode(prefix, words, 1023);
}

function decodeBech32(input: string, expectedPrefix: 'nsec' | 'npub'): Uint8Array {
  const { prefix, words } = bech32.decode(input as `${string}1${string}`, 1023);
  if (prefix !== expectedPrefix) {
    throw new Error(`Expected ${expectedPrefix}, got ${prefix}`);
  }
  return bech32.fromWords(words);
}

const SLIP21_DOMAIN = 'Pawavox/Nostr/Device/v1';

function deriveNsecBytesFromSeed(seed: Uint8Array): Uint8Array {
  const tagged = hmac(sha256, SLIP21_DOMAIN, seed);
  let candidate = tagged;
  let counter = 0;
  while (!isValidSchnorrSecret(candidate)) {
    counter += 1;
    candidate = hmac(sha256, `${SLIP21_DOMAIN}#${counter}`, seed);
    if (counter > 8) throw new Error('Failed to derive valid Schnorr secret');
  }
  return candidate;
}

function isValidSchnorrSecret(bytes: Uint8Array): boolean {
  if (bytes.length !== 32) return false;
  let allZero = true;
  for (let i = 0; i < 32; i++) if (bytes[i] !== 0) { allZero = false; break; }
  if (allZero) return false;
  if (bytes[0] === 0xff && bytes[1] === 0xff && bytes[2] === 0xff && bytes[3] === 0xff && bytes[4] >= 0xfe) {
    return false;
  }
  return true;
}

function deriveIdentityFromNsecBytes(nsecBytes: Uint8Array): Identity {
  const nsecHex = bytesToHex(nsecBytes);
  const npubBytes = schnorr.getPublicKey(nsecBytes);
  const npubHex = bytesToHex(npubBytes);
  return {
    nsecHex,
    npubHex,
    nsecBech32: encodeBech32('nsec', nsecBytes),
    npubBech32: encodeBech32('npub', npubBytes),
  };
}

export async function createIdentity(): Promise<{ identity: Identity; mnemonic: string }> {
  const mnemonic = generateMnemonic(english, 128);
  const seed = mnemonicToSeedSync(mnemonic);
  const nsecBytes = deriveNsecBytesFromSeed(seed);
  const identity = deriveIdentityFromNsecBytes(nsecBytes);

  await SecureStore.setItemAsync(SK_NSEC, identity.nsecHex, {
    requireAuthentication: false,
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  await SecureStore.setItemAsync(SK_MNEMONIC, mnemonic, {
    requireAuthentication: false,
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });

  return { identity, mnemonic };
}

export async function loadIdentity(): Promise<Identity | null> {
  const nsecHex = await SecureStore.getItemAsync(SK_NSEC);
  if (!nsecHex) return null;
  if (!/^[0-9a-f]{64}$/.test(nsecHex)) return null;
  return deriveIdentityFromNsecBytes(hexToBytes(nsecHex));
}

export async function ensureIdentity(): Promise<Identity> {
  const existing = await loadIdentity();
  if (existing) return existing;
  const { identity } = await createIdentity();
  return identity;
}

export async function revealMnemonic(): Promise<string | null> {
  return SecureStore.getItemAsync(SK_MNEMONIC);
}

export async function restoreFromMnemonic(mnemonic: string): Promise<Identity> {
  const trimmed = mnemonic.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!validateMnemonic(trimmed, english)) {
    throw new Error('Invalid recovery phrase');
  }
  const seed = mnemonicToSeedSync(trimmed);
  const nsecBytes = deriveNsecBytesFromSeed(seed);
  const identity = deriveIdentityFromNsecBytes(nsecBytes);
  await SecureStore.setItemAsync(SK_NSEC, identity.nsecHex, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  await SecureStore.setItemAsync(SK_MNEMONIC, trimmed, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  return identity;
}

export async function restoreFromNsec(input: string): Promise<Identity> {
  const trimmed = input.trim();
  let nsecBytes: Uint8Array;

  if (trimmed.startsWith('nsec1')) {
    try {
      nsecBytes = decodeBech32(trimmed.toLowerCase(), 'nsec');
    } catch (e) {
      throw new Error('Invalid nsec — bech32 decode failed');
    }
  } else if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    nsecBytes = hexToBytes(trimmed.toLowerCase());
  } else {
    throw new Error('Paste a valid nsec1… or 64-char hex private key');
  }

  if (nsecBytes.length !== 32) {
    throw new Error('Private key must be 32 bytes');
  }
  if (!isValidSchnorrSecret(nsecBytes)) {
    throw new Error('Private key is out of the secp256k1 curve range');
  }

  const identity = deriveIdentityFromNsecBytes(nsecBytes);
  await SecureStore.setItemAsync(SK_NSEC, identity.nsecHex, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  await SecureStore.deleteItemAsync(SK_MNEMONIC);
  await SecureStore.setItemAsync(SK_RECOVERY_SET_UP, '1', {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  return identity;
}

export async function wipeIdentity(): Promise<void> {
  await SecureStore.deleteItemAsync(SK_NSEC);
  await SecureStore.deleteItemAsync(SK_MNEMONIC);
  await SecureStore.deleteItemAsync(SK_RECOVERY_SET_UP);
}

export async function getRecoveryPhraseSetUp(): Promise<boolean> {
  const v = await SecureStore.getItemAsync(SK_RECOVERY_SET_UP);
  return v === '1';
}

export async function setRecoveryPhraseSetUp(value: boolean): Promise<void> {
  if (value) {
    await SecureStore.setItemAsync(SK_RECOVERY_SET_UP, '1', {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  } else {
    await SecureStore.deleteItemAsync(SK_RECOVERY_SET_UP);
  }
}

export async function signDigest(digestHex: string): Promise<string> {
  const nsecHex = await SecureStore.getItemAsync(SK_NSEC);
  if (!nsecHex) throw new Error('No identity on device');
  const sig = schnorr.sign(hexToBytes(digestHex), hexToBytes(nsecHex));
  return bytesToHex(sig);
}

export const bip39EnglishWordlist = english;
export const isValidMnemonic = (m: string) =>
  validateMnemonic(m.trim().toLowerCase().replace(/\s+/g, ' '), english);

export function randomEntropy(byteLength = 16): Uint8Array {
  return randomBytes(byteLength);
}
