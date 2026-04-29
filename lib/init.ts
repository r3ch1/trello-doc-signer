'use client';

import { ensureDefaultTemplates } from './templates';
import { loadConfig } from './config';
import { getDb } from './db';

let initPromise: Promise<void> | null = null;

export function appInit(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      await getDb();
      await loadConfig();
      await ensureDefaultTemplates();
    })();
  }
  return initPromise;
}
