import { fetch } from '@tauri-apps/plugin-http';

const BASE = 'https://api.trello.com/1';

export interface TrelloCreds {
  apiKey: string;
  token: string;
}

export interface TrelloBoard {
  id: string;
  name: string;
  closed: boolean;
}

export interface TrelloList {
  id: string;
  name: string;
  idBoard: string;
  closed: boolean;
}

export interface TrelloCard {
  id: string;
  name: string;
  desc: string;
  idList: string;
  idBoard: string;
  closed: boolean;
  dateLastActivity: string;
}

export class TrelloError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function buildUrl(path: string, creds: TrelloCreds, params: Record<string, string | number | undefined> = {}): string {
  const url = new URL(BASE + path);
  url.searchParams.set('key', creds.apiKey);
  url.searchParams.set('token', creds.token);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  return url.toString();
}

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function request<T>(
  method: string,
  url: string,
  init: RequestInit = {}
): Promise<T> {
  let delay = 1000;
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(url, { method, ...init });
    if (res.status === 429) {
      const retryAfter = res.headers.get('Retry-After');
      const wait = retryAfter ? Number(retryAfter) * 1000 : Math.min(delay, 60_000);
      await sleep(wait);
      delay = Math.min(delay * 2, 60_000);
      continue;
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new TrelloError(res.status, `Trello ${method} ${url}: ${res.status} ${body.slice(0, 200)}`);
    }
    if (res.status === 204) return undefined as unknown as T;
    const ctype = res.headers.get('content-type') ?? '';
    if (ctype.includes('application/json')) {
      return (await res.json()) as T;
    }
    return (await res.text()) as unknown as T;
  }
  throw new TrelloError(429, 'Trello: rate limit excedido após múltiplas tentativas');
}

export async function getMyBoards(creds: TrelloCreds): Promise<TrelloBoard[]> {
  return await request<TrelloBoard[]>(
    'GET',
    buildUrl('/members/me/boards', creds, { fields: 'name,id,closed', filter: 'open' })
  );
}

export async function getBoardLists(creds: TrelloCreds, boardId: string): Promise<TrelloList[]> {
  return await request<TrelloList[]>(
    'GET',
    buildUrl(`/boards/${boardId}/lists`, creds, { fields: 'name,id,idBoard,closed' })
  );
}

export async function getBoardCards(
  creds: TrelloCreds,
  boardId: string,
  opts: { incluirArquivados?: boolean } = {}
): Promise<TrelloCard[]> {
  return await request<TrelloCard[]>(
    'GET',
    buildUrl(`/boards/${boardId}/cards`, creds, {
      fields: 'name,desc,idList,idBoard,closed,dateLastActivity',
      filter: opts.incluirArquivados ? 'all' : 'open',
    })
  );
}

export async function getCard(creds: TrelloCreds, cardId: string): Promise<TrelloCard> {
  return await request<TrelloCard>(
    'GET',
    buildUrl(`/cards/${cardId}`, creds, { fields: 'name,desc,idList,idBoard,closed,dateLastActivity' })
  );
}

export async function createCard(
  creds: TrelloCreds,
  input: { idList: string; name: string; desc: string }
): Promise<TrelloCard> {
  return await request<TrelloCard>(
    'POST',
    buildUrl('/cards', creds, {
      idList: input.idList,
      name: input.name,
      desc: input.desc,
    })
  );
}

export async function updateCard(
  creds: TrelloCreds,
  cardId: string,
  patch: { name?: string; desc?: string; idList?: string; closed?: boolean }
): Promise<TrelloCard> {
  return await request<TrelloCard>(
    'PUT',
    buildUrl(`/cards/${cardId}`, creds, {
      name: patch.name,
      desc: patch.desc,
      idList: patch.idList,
      closed: patch.closed === undefined ? undefined : String(patch.closed),
    })
  );
}

export async function uploadAttachment(
  creds: TrelloCreds,
  cardId: string,
  filename: string,
  bytes: Uint8Array,
  mimeType = 'application/pdf'
): Promise<unknown> {
  const form = new FormData();
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([buf], { type: mimeType });
  form.append('file', blob, filename);

  const url = buildUrl(`/cards/${cardId}/attachments`, creds);
  const res = await fetch(url, { method: 'POST', body: form });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new TrelloError(res.status, `Trello attachment: ${res.status} ${body.slice(0, 200)}`);
  }
  return await res.json();
}

export async function pingCreds(creds: TrelloCreds): Promise<{ ok: boolean; message?: string }> {
  if (!creds.apiKey || !creds.token) return { ok: false, message: 'API key e token obrigatórios' };
  try {
    await request<unknown>(
      'GET',
      buildUrl('/members/me', creds, { fields: 'username' })
    );
    return { ok: true };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}
