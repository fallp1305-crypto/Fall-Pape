import { handleLocalApi } from './localBackend';

let detectedStaticMode = false;

export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  if (!detectedStaticMode) {
    try {
      const resp = await window.fetch(input, init);
      const contentType = resp.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        return resp;
      }
      detectedStaticMode = true;
    } catch {
      detectedStaticMode = true;
    }
  }
  return handleLocalApi(input, init);
}

export async function safeJson<T = Record<string, unknown>>(resp: Response): Promise<T> {
  const contentType = resp.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Réponse serveur invalide.');
  }
  return resp.json() as Promise<T>;
}
