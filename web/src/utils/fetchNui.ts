import { isEnvBrowser } from './misc';

const nativeFetch = window.fetch;

export async function fetchNui<T = unknown>(eventName: string, data?: unknown): Promise<T> {
  if (isEnvBrowser()) {
    // Browser dev mode — log instead of POSTing to a non-existent CFX endpoint.
    // eslint-disable-next-line no-console
    console.log('[nui:dev]', eventName, data);
    return {} as T;
  }
  const resourceName = (window as any).GetParentResourceName
    ? (window as any).GetParentResourceName()
    : 'nexdev_hotels';

  const resp = await nativeFetch(`https://${resourceName}/${eventName}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify(data ?? {}),
  });
  return resp.json();
}
