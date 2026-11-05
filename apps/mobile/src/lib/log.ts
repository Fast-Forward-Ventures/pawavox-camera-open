export function log(tag: string, message: string, data?: unknown) {
  if (data !== undefined) {
    console.log(`[${tag}] ${message}`, data);
  } else {
    console.log(`[${tag}] ${message}`);
  }
}

export function warn(tag: string, message: string, data?: unknown) {
  if (data !== undefined) {
    console.warn(`[${tag}] ${message}`, data);
  } else {
    console.warn(`[${tag}] ${message}`);
  }
}

export function err(tag: string, message: string, data?: unknown) {
  if (data !== undefined) {
    console.error(`[${tag}] ${message}`, data);
  } else {
    console.error(`[${tag}] ${message}`);
  }
}
