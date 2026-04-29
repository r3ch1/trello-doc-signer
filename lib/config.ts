import { invoke } from '@tauri-apps/api/core';
import type { AppConfig } from './types';

let cache: AppConfig | null = null;

export async function loadConfig(): Promise<AppConfig> {
  if (cache) return cache;
  cache = await invoke<AppConfig>('read_config');
  return cache!;
}

export async function saveConfig(cfg: AppConfig): Promise<void> {
  await invoke('write_config', { value: cfg });
  cache = cfg;
}

export function clearConfigCache() {
  cache = null;
}
