/** @jest-environment node */
import worker from '../workers/list-discovery';
import { discoveryIndex } from '../src/data/discovery';
import { pathToServerConfig } from '../src/config/formSources.config';

const base = 'https://courtformsonline.org/api/v1/';
const original = global.fetch;
const index = {
  ...discoveryIndex([]),
  jurisdictions: { ...pathToServerConfig, 'us-fed': 'Federal' },
};
const origin = jest.fn(async (input: Request | URL) =>
  input instanceof URL
    ? Response.json(index)
    : new Response(null, {
        headers: { 'Access-Control-Allow-Origin': '*', ETag: 'tag' },
      })
);
beforeEach(() => {
  global.fetch = origin;
});
afterEach(() => {
  global.fetch = original;
});

test.each([
  ['HO-02-04-00-00', 'HO-00-00-00-00'],
  ['H0-06-06-01-00', 'HO-00-00-00-00'],
  ['ho-02', 'HO-00-00-00-00'],
  ['HO', 'HO-00-00-00-00'],
  ['FA-99-99-01-01', 'FA-00-00-00-00'],
  ['CO-07-02-01-00', 'CO-07-02-00-00'],
  ['ES-03-02-00-00', 'FA-00-00-00-00'],
  ['RI-03-02-04-00', 'OT-00-00-00-00'],
  ['ZZ-00-00-00-00', 'OT-00-00-00-00'],
])('rewrites %s internally to %s', async (code, expected) => {
  const request = new Request(base + 'me/' + code + '.json?v=1', {
    method: 'HEAD',
    headers: { 'If-None-Match': 'tag' },
  });
  const response = await worker.fetch(request);
  expect(origin).toHaveBeenCalledTimes(2);
  expect(String(origin.mock.calls[0][0])).toBe(base + 'index.json');
  const sent = origin.mock.calls[1][0] as Request;
  expect(sent.url).toBe(base + 'me/' + expected + '.json?v=1');
  expect(sent.method).toBe('HEAD');
  expect(sent.headers.get('If-None-Match')).toBe('tag');
  expect(response.status).toBe(200);
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
});

test('routes every configured jurisdiction and future multi-part keys', async () => {
  for (const key of Object.keys(index.jurisdictions)) {
    await worker.fetch(new Request(base + key + '/HO-02.json'));
    expect(origin.mock.calls.at(-1)?.[0]).toMatchObject({
      url: base + key + '/HO-00-00-00-00.json',
    });
  }
});

test('follows changed Pages categories and secondary aliases without redeployment', async () => {
  const added = 'HO-02-00-00-00';
  const next = {
    ...index,
    topics: { ...index.topics, [added]: {} },
    aliases: { 'AD-00-00-00-00': added },
  };
  for (const code of ['HO-02-04-00-00', 'AD-01-00-00-00']) {
    origin.mockResolvedValueOnce(Response.json(next));
    await worker.fetch(new Request(base + 'ma/' + code + '.json'));
    expect(origin.mock.calls.at(-1)?.[0]).toMatchObject({
      url: base + 'ma/' + added + '.json',
    });
  }
});

test('canonical URLs still work during an index outage', async () => {
  const request = new Request(base + 'ma/HO-00-00-00-00.json');
  for (const failure of [
    new Response(null, { status: 503 }),
    new Response('invalid'),
  ]) {
    origin.mockResolvedValueOnce(failure);
    await worker.fetch(request);
    expect(origin.mock.calls.at(-1)?.[0]).toBe(request);
  }
});

test('passes through canonical files, unknown jurisdictions, malformed paths and non-read requests', async () => {
  for (const path of [
    'index.json',
    'ma/all.json',
    'ma/HO-2.json',
    'unknown/HO-02.json',
    'ma/HO-02-00-00-00.html',
    ...Object.keys(index.topics).map((code) => 'ma/' + code + '.json'),
  ]) {
    const request = new Request(base + path);
    await worker.fetch(request);
    expect(origin.mock.calls.at(-1)?.[0]).toBe(request);
  }
  const post = new Request(base + 'ma/HO-02-00-00-00.json', { method: 'POST' });
  await worker.fetch(post);
  expect(origin.mock.calls.at(-1)?.[0]).toBe(post);
});
