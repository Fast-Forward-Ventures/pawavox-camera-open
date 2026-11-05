import { File, Paths } from 'expo-file-system';
import type { StateStorage } from 'zustand/middleware';
import { warn } from './log';

export const fileStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    try {
      const f = new File(Paths.document, name);
      if (!f.exists) return null;
      return await f.text();
    } catch (e) {
      warn('persist', `getItem failed: ${(e as Error).message}`);
      return null;
    }
  },
  setItem: async (name: string, value: string): Promise<void> => {
    try {
      const f = new File(Paths.document, name);
      f.write(value);
    } catch (e) {
      warn('persist', `setItem failed: ${(e as Error).message}`);
    }
  },
  removeItem: async (name: string): Promise<void> => {
    try {
      const f = new File(Paths.document, name);
      if (f.exists) f.delete();
    } catch (e) {
      warn('persist', `removeItem failed: ${(e as Error).message}`);
    }
  },
};
