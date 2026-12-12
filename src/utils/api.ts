export async function safeJson<T = Record<string, unknown>>(resp: Response): Promise<T> {
  const contentType = resp.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Le serveur API est momentanément indisponible ou l’application fonctionne en mode statique.'
    );
  }
  return resp.json() as Promise<T>;
}
