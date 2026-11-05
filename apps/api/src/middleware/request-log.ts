import type { Request, Response, NextFunction } from 'express';

const RESET = '\x1b[0m';
const DIM = '\x1b[2m';
const BOLD = '\x1b[1m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RED = '\x1b[31m';
const CYAN = '\x1b[36m';
const MAGENTA = '\x1b[35m';

function statusColor(status: number): string {
  if (status >= 500) return RED;
  if (status >= 400) return YELLOW;
  if (status >= 300) return CYAN;
  return GREEN;
}

function shortNpub(npub: string | undefined): string {
  if (!npub) return '';
  return `${DIM}npub:${npub.slice(0, 8)}…${npub.slice(-4)}${RESET}`;
}

export function requestLog() {
  return function (req: Request, res: Response, next: NextFunction) {
    const start = Date.now();
    const { method, originalUrl } = req;

    res.on('finish', () => {
      const ms = Date.now() - start;
      const status = res.statusCode;
      const colour = statusColor(status);
      const npubTag = shortNpub((req as Request & { authNpubHex?: string }).authNpubHex);
      const line = `${BOLD}${MAGENTA}→${RESET} ${BOLD}${method.padEnd(6)}${RESET} ${originalUrl} ${colour}${status}${RESET} ${DIM}${ms}ms${RESET} ${npubTag}`;
      console.log(line);
    });

    next();
  };
}
