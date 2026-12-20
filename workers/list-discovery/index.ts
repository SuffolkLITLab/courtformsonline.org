import {
  normalizeListCode,
  resolveListCode,
  type RoutingIndex,
} from '../../src/utils/listCodes';

const worker = {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return fetch(request);
    const url = new URL(request.url);
    const match = /^\/api\/v1\/([^/]+)\/([^/]+)\.json$/.exec(url.pathname);
    if (!match) return fetch(request);
    const [, state, raw] = match;
    const code = normalizeListCode(raw);
    if (!code) return fetch(request);

    // Same-zone fetches on this Worker Route reach Pages. Use the deployed
    // index so new categories and jurisdiction keys need no Worker release.
    let canonical: string;
    try {
      const response = await fetch(new URL('/api/v1/index.json', url));
      if (!response.ok) return fetch(request);
      const index = (await response.json()) as RoutingIndex & {
        jurisdictions: Record<string, string>;
      };
      if (!Object.hasOwn(index.jurisdictions, state)) return fetch(request);
      canonical = resolveListCode(code, index);
      if (
        !Object.hasOwn(index.topics, canonical) ||
        normalizeListCode(canonical) !== canonical
      )
        return fetch(request);
    } catch {
      // Preserve direct access to canonical files during index outages.
      return fetch(request);
    }
    if (raw === canonical) return fetch(request);
    url.pathname = '/api/v1/' + state + '/' + canonical + '.json';
    return fetch(new Request(url, request));
  },
};

export default worker;
