import { categoryFor } from '../../src/config/discoveryTopics';

const worker = {
  fetch(request: Request): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return fetch(request);
    const url = new URL(request.url);
    const match =
      /^\/api\/v1\/([a-z]{2})\/([A-Z][A-Z0](?:-\d{2}){4})\.json$/.exec(
        url.pathname
      );
    if (!match) return fetch(request);
    const [, state, code] = match;
    const canonical = categoryFor(code).code;
    if (code === canonical) return fetch(request);

    // A same-zone fetch on a Worker Route goes to the Pages origin.
    url.pathname = '/api/v1/' + state + '/' + canonical + '.json';
    return fetch(new Request(url, request));
  },
};

export default worker;
