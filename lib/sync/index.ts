'use client';

import { loadConfig } from '../config';
import { appendSyncLog, getSyncStateValue, setSyncStateValue } from '../db';
import { pullChanges, type PullResult } from './pull';
import { pushChanges, type PushResult } from './push';
import { processarTransicoes } from './transitions';

const MIN_INTERVAL_MS = 30_000;

export type SyncState =
  | { kind: 'idle'; lastSyncAt: number | null; pendentes: number }
  | { kind: 'syncing'; lastSyncAt: number | null }
  | { kind: 'offline'; lastSyncAt: number | null; pendentes: number }
  | { kind: 'error'; lastSyncAt: number | null; mensagem: string; pendentes: number };

let currentState: SyncState = { kind: 'idle', lastSyncAt: null, pendentes: 0 };
const listeners = new Set<(s: SyncState) => void>();
let lastRunAt = 0;
let inFlight: Promise<void> | null = null;
let intervalHandle: ReturnType<typeof setInterval> | null = null;
let networkListenersInstalled = false;

export function getSyncState(): SyncState {
  return currentState;
}

export function subscribeSyncState(fn: (s: SyncState) => void): () => void {
  listeners.add(fn);
  fn(currentState);
  return () => {
    listeners.delete(fn);
  };
}

function setState(s: SyncState) {
  currentState = s;
  listeners.forEach((fn) => fn(s));
}

function isOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine;
}

async function countPendentes(): Promise<number> {
  const { listPendingPush } = await import('../db');
  const list = await listPendingPush();
  return list.length;
}

export interface SyncSummary {
  pull: PullResult;
  push: PushResult;
  transicoes: { criados: number };
}

function trelloConfigured(cfg: Awaited<ReturnType<typeof loadConfig>>): boolean {
  return Boolean(cfg.trello.apiKey && cfg.trello.token && cfg.trello.boards.funil.id && cfg.trello.boards.casos.id);
}

export async function syncNow(opts: { forçar?: boolean } = {}): Promise<SyncSummary | null> {
  if (inFlight) {
    await inFlight;
    return null;
  }

  const since = Date.now() - lastRunAt;
  if (!opts.forçar && since < MIN_INTERVAL_MS) {
    return null;
  }

  if (!isOnline()) {
    setState({ kind: 'offline', lastSyncAt: currentState.lastSyncAt, pendentes: await countPendentes() });
    return null;
  }

  const cfg = await loadConfig();
  if (!trelloConfigured(cfg)) {
    setState({ kind: 'idle', lastSyncAt: currentState.lastSyncAt, pendentes: await countPendentes() });
    return null;
  }

  let resolveFn!: () => void;
  inFlight = new Promise<void>((res) => { resolveFn = res; });

  setState({ kind: 'syncing', lastSyncAt: currentState.lastSyncAt });
  lastRunAt = Date.now();

  try {
    const pull = await pullChanges(cfg);
    const push = await pushChanges(cfg);
    const transicoes = await processarTransicoes(cfg);
    const lastSyncAt = Date.now();
    await setSyncStateValue('last_sync_at_ms', String(lastSyncAt));
    const pendentes = await countPendentes();
    setState({ kind: 'idle', lastSyncAt, pendentes });
    return { pull, push, transicoes };
  } catch (err) {
    const mensagem = err instanceof Error ? err.message : String(err);
    await appendSyncLog({ acao: 'error', detalhes: { etapa: 'sync_orchestrator', mensagem } });
    setState({
      kind: 'error',
      lastSyncAt: currentState.lastSyncAt,
      mensagem,
      pendentes: await countPendentes(),
    });
    return null;
  } finally {
    inFlight = null;
    resolveFn();
  }
}

export async function startAutoSync(): Promise<void> {
  installNetworkListeners();

  // Restaura último sync conhecido
  const lastStr = await getSyncStateValue('last_sync_at_ms');
  if (lastStr) {
    setState({ kind: 'idle', lastSyncAt: Number(lastStr), pendentes: await countPendentes() });
  } else {
    setState({ kind: 'idle', lastSyncAt: null, pendentes: await countPendentes() });
  }

  if (intervalHandle) clearInterval(intervalHandle);
  const cfg = await loadConfig();
  const intervalMs = Math.max(MIN_INTERVAL_MS, (cfg.app.sync_interval_seconds || 300) * 1000);
  intervalHandle = setInterval(() => {
    if (cfg.app.auto_sync) {
      syncNow().catch((e) => console.warn('auto-sync falhou', e));
    }
  }, intervalMs);

  // Tenta um sync inicial (sem forçar — respeita throttle)
  syncNow().catch((e) => console.warn('sync inicial falhou', e));
}

function installNetworkListeners() {
  if (networkListenersInstalled || typeof window === 'undefined') return;
  networkListenersInstalled = true;

  window.addEventListener('online', () => {
    syncNow({ forçar: true }).catch(() => undefined);
  });
  window.addEventListener('offline', async () => {
    setState({ kind: 'offline', lastSyncAt: currentState.lastSyncAt, pendentes: await countPendentes() });
  });
}

export async function refreshPendentes(): Promise<void> {
  const pendentes = await countPendentes();
  if (currentState.kind === 'idle' || currentState.kind === 'offline' || currentState.kind === 'error') {
    setState({ ...currentState, pendentes });
  }
}
