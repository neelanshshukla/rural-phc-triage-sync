import Dexie, { type Table } from 'dexie';
import type { VisitRecord } from './types';

class PhcDatabase extends Dexie {
  outbox!: Table<VisitRecord, number>;

  constructor() {
    super('phc_triage_outbox_v1');
    this.version(1).stores({
      outbox: '++seq, record_id, state, created_at',
    });
  }
}

export const db = new PhcDatabase();

export async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function makeQrToken(recordId: string): { token: string; expiresAt: string } {
  const shortId = recordId.slice(0, 8).toUpperCase();
  const nonce = Math.random().toString(36).slice(2, 6).toUpperCase();
  const expires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  return { token: `JH-PHC-${shortId}-${nonce}`, expiresAt: expires };
}

export function makeRecordId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'rec-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
