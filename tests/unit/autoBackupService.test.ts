import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { TaksaDB } from '../../src/data/db';
import {
  AUTO_BACKUP_LATEST_FILE,
  buildDailyAutoBackupFileName,
  clampKeepDays,
  readAutoBackupConfig,
  sanitizeAutoBackupConfig,
  selectStaleDailyBackupFiles,
  writeAutoBackupConfig,
} from '../../src/data/autoBackupService';

describe('autoBackupService retention, sanitization, and persistence', () => {
  it('builds consistent daily snapshot filenames', () => {
    expect(buildDailyAutoBackupFileName('2026-12-21')).toBe('taksa-autobackup-2026-12-21.json');
    expect(AUTO_BACKUP_LATEST_FILE).toBe('taksa-autobackup-latest.json');
  });

  it('prunes only stale Taksa daily snapshots while leaving unrelated user files untouched', () => {
    const folderFiles = [
      'taksa-autobackup-latest.json',
      'taksa-autobackup-2026-12-21.json',
      'taksa-autobackup-2026-12-20.json',
      'taksa-autobackup-2026-12-19.json',
      'taksa-autobackup-2026-12-18.json',
      'taksa-autobackup-2026-12-17.json',
      'notes-pribadi.txt',
      'laporan-2026.pdf',
      'other-app-backup-2025-01-01.json',
    ];

    const stale3 = selectStaleDailyBackupFiles(folderFiles, 3);
    expect(stale3).toEqual([
      'taksa-autobackup-2026-12-18.json',
      'taksa-autobackup-2026-12-17.json',
    ]);
    expect(stale3).not.toContain('taksa-autobackup-latest.json');
    expect(stale3).not.toContain('notes-pribadi.txt');
    expect(stale3).not.toContain('other-app-backup-2025-01-01.json');

    expect(selectStaleDailyBackupFiles(folderFiles, 7)).toEqual([]);
  });

  it('clamps keepDays safely and persists AutoBackupConfig to IndexedDB', async () => {
    expect(clampKeepDays(0)).toBe(1);
    expect(clampKeepDays(99)).toBe(30);
    expect(clampKeepDays(Number.NaN)).toBe(7);

    const db = new TaksaDB(`TaksaAutoBackupTest_${Date.now()}`);
    const saved = await writeAutoBackupConfig(
      sanitizeAutoBackupConfig({
        enabled: true,
        keepDays: 14,
        folderLabel: 'Documents/Taksa Backup',
        hasFolderAccess: true,
        lastAutoBackupAt: '2026-12-21T15:30:00Z',
        lastDailyDate: '2026-12-21',
        lastStatus: 'ok',
        lastError: null,
        snapshotCount: 5,
      }),
      db,
    );
    expect(saved.enabled).toBe(true);
    expect(saved.keepDays).toBe(14);

    const loaded = await readAutoBackupConfig(db);
    expect(loaded.folderLabel).toBe('Documents/Taksa Backup');
    expect(loaded.snapshotCount).toBe(5);
    expect(loaded.lastStatus).toBe('ok');

    await db.delete();
  });
});
