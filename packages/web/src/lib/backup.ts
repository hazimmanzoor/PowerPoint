import { asNumber, plural } from './utils';

type Raw = Record<string, unknown>;
const isRecord = (value: unknown): value is Raw => !!value && typeof value === 'object' && !Array.isArray(value);

/** A backup file, opened to show what is in it before it replaces anything. */
export interface BackupFile {
  fileName: string;
  shopName: string;
  exportedAt?: string;
  contents: string[];
  backup: Raw;
}

const LARGEST_FILE = 50 * 1024 * 1024;
const PARTS: Array<[key: string, one: string, many?: string]> = [
  ['items', 'item'],
  ['customers', 'customer'],
  ['suppliers', 'supplier'],
  ['sales', 'sale'],
  ['purchases', 'purchase'],
  ['payments', 'payment'],
  ['expenses', 'expense'],
  ['salesOrders', 'sales order'],
  ['purchaseOrders', 'purchase order'],
];

export async function openBackup(file: File): Promise<BackupFile> {
  if (file.size > LARGEST_FILE) throw new Error('This file is larger than 50 MB, the most that can be restored here.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error('This file is not a backup, or it was not downloaded completely.');
  }
  // A download holds the API's whole reply, with the backup inside it.
  const reply = isRecord(parsed) ? parsed : {};
  const data = isRecord(reply.data) ? reply.data : reply;
  const backup = isRecord(data.backup) ? data.backup : data;
  if (!['items', 'sales', 'purchases'].every((key) => Array.isArray(backup[key]))) throw new Error('This file is not a backup made by this app.');
  const shop = isRecord(backup.shop) ? backup.shop : {};
  return {
    fileName: file.name,
    shopName: String(shop.name || 'Unnamed shop'),
    exportedAt: typeof backup.exportedAt === 'string' ? backup.exportedAt : undefined,
    contents: PARTS.map(([key, one, many]) => [asNumber((backup[key] as unknown[] | undefined)?.length), one, many] as const)
      .filter(([count]) => count > 0)
      .map(([count, one, many]) => plural(count, one, many)),
    backup,
  };
}
