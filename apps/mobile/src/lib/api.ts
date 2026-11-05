import Constants from 'expo-constants';
import { buildNip98Header } from './nip98';

function resolveDefaultBase(): string {
  const explicit = process.env.EXPO_PUBLIC_API_URL;
  if (explicit) return explicit;

  const extra = (Constants.expoConfig?.extra ?? {}) as { apiUrl?: string };
  if (extra.apiUrl) return extra.apiUrl;

  const hostUri = Constants.expoConfig?.hostUri ?? Constants.expoGoConfig?.debuggerHost ?? null;

  if (hostUri) {
    const hostname = hostUri.split(':')[0];
    if (hostname && hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return `http://${hostname}:4000`;
    }
  }
  return 'http://localhost:4000';
}

let API_BASE = resolveDefaultBase();

export function setApiBase(url: string) {
  API_BASE = url.replace(/\/+$/, '');
}

export function getApiBase() {
  return API_BASE;
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';

type RequestInit = {
  method?: Method;
  body?: unknown;
  auth?: boolean;
};

class ApiError extends Error {
  status: number;
  detail: unknown;
  constructor(status: number, message: string, detail?: unknown) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const method = init.method ?? 'GET';
  const url = `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;

  const bodyString =
    init.body !== undefined && init.body !== null ? JSON.stringify(init.body) : undefined;

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (bodyString) headers['Content-Type'] = 'application/json';

  if (init.auth !== false) {
    headers.Authorization = await buildNip98Header({
      url,
      method,
      body: bodyString,
    });
  }

  let res: Response;
  try {
    res = await fetch(url, { method, headers, body: bodyString });
  } catch (err) {
    throw new ApiError(0, `Network unreachable: ${(err as Error).message} (${url})`);
  }

  const text = await res.text();
  const parsed = text ? safeJsonParse(text) : null;

  if (!res.ok) {
    const message =
      parsed && typeof parsed === 'object' && 'error' in parsed
        ? String((parsed as { error: unknown }).error)
        : `Request failed: ${res.status}`;
    throw new ApiError(res.status, message, parsed);
  }

  return parsed as T;
}

function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export { ApiError };
