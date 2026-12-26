import { db, sha256Hex } from './db';
import type { ServerAuditEntry, VisitRecord } from './types';

export interface SyncBatchSummary {
  attempted: number;
  acked: number;
  rejected: number;
  failed: number;
  message: string;
}

const REGISTRY_KEY = 'phc_mock_server_registry_v1';
const AUDIT_KEY = 'phc_mock_server_audit_v1';

export function loadServerRegistry(): Record<string, VisitRecord> {
  try {
    return JSON.parse(localStorage.getItem(REGISTRY_KEY) || '{}');
  } catch {
    return {};
  }
}

export function loadAuditLog(): ServerAuditEntry[] {
  try {
    return JSON.parse(localStorage.getItem(AUDIT_KEY) || '[]');
  } catch {
    return [];
  }
}

export function clearMockServer(): void {
  localStorage.removeItem(REGISTRY_KEY);
  localStorage.removeItem(AUDIT_KEY);
}

/**
 * Flushes up to 50 QUEUED/FAILED records from the device-local outbox in seq order.
 * ACKED records are removed from the pending outbox; the mock registry retains upserts
 * and a SHA-256 hash-chained audit trail.
 */
export async function flushOutbox(
  isOnline: boolean,
  simulateSchemaReject: boolean
): Promise<SyncBatchSummary> {
  const pending = await db.outbox
    .where('state')
    .anyOf(['QUEUED', 'FAILED'])
    .sortBy('seq');

  const batch = pending.slice(0, 50);
  if (batch.length === 0) {
    return { attempted: 0, acked: 0, rejected: 0, failed: 0, message: 'Outbox is empty. No records pending upload.' };
  }

  if (!isOnline) {
    for (const rec of batch) {
      if (rec.seq !== undefined) {
        await db.outbox.update(rec.seq, { state: 'FAILED' });
      }
    }
    return {
      attempted: batch.length,
      acked: 0,
      rejected: 0,
      failed: batch.length,
      message: 'Network Offline: records marked FAILED and retained in local outbox for automatic retry.',
    };
  }

  const registry = loadServerRegistry();
  const audit = loadAuditLog();
  let acked = 0;
  let rejected = 0;

  for (const rec of batch) {
    if (rec.seq === undefined) continue;
    await db.outbox.update(rec.seq, { state: 'SENDING' });

    if (!rec.consent) {
      rejected++;
      await db.outbox.update(rec.seq, {
        state: 'REJECTED',
        reject_reason: 'Consent flag is false; central registry refused record.',
      });
      continue;
    }

    if (simulateSchemaReject && rec.schema_version !== '2.1') {
      rejected++;
      await db.outbox.update(rec.seq, {
        state: 'REJECTED',
        reject_reason: `Unsupported schema_version ${rec.schema_version} (expected 2.1).`,
      });
      continue;
    }

    const existed = Boolean(registry[rec.record_id]);
    registry[rec.record_id] = { ...rec, state: 'ACKED' };

    const prevHash = audit.length > 0 ? audit[audit.length - 1].entry_hash : '0'.repeat(64);
    const ts = new Date().toISOString();
    const event = existed ? 'DUPLICATE_SKIPPED' : 'UPSERT';
    const entryHash = await sha256Hex(`${prevHash}|${rec.record_id}|${event}|${ts}`);

    audit.push({
      seq: audit.length + 1,
      record_id: rec.record_id,
      event,
      triage: rec.triage,
      timestamp: ts,
      prev_hash: prevHash,
      entry_hash: entryHash,
    });

    await db.outbox.delete(rec.seq);
    acked++;
  }

  localStorage.setItem(REGISTRY_KEY, JSON.stringify(registry));
  localStorage.setItem(AUDIT_KEY, JSON.stringify(audit));

  return {
    attempted: batch.length,
    acked,
    rejected,
    failed: 0,
    message: `Batch sync completed (${batch.length} attempted): ${acked} ACKED, ${rejected} REJECTED.`,
  };
}
