/** @jest-environment node */
import worker from '../workers/list-discovery';
import { categoryCodes } from '../src/config/discoveryTopics';

const base = 'https://courtformsonline.org/api/v1/';
const origin = jest.fn(
  async (_request: Request) =>
    new Response(null, {
      headers: { 'Access-Control-Allow-Origin': '*', ETag: 'tag' },
    })
);
const original = global.fetch;
beforeEach(() => {
  global.fetch = origin;
});
afterEach(() => {
  global.fetch = original;
});

test.each([
  ['HO-02-04-00-00', 'HO-00-00-00-00'],
  ['H0-06-06-01-00', 'HO-00-00-00-00'],
  ['FA-99-99-01-01', 'FA-00-00-00-00'],
  ['CO-07-02-01-00', 'CO-07-02-00-00'],
  ['RI-03-02-04-00', 'OT-00-00-00-00'],
  ['ZZ-00-00-00-00', 'OT-00-00-00-00'],
])('rewrites %s internally to %s', async (code, expected) => {
  const request = new Request(base + 'me/' + code + '.json?v=1', {
    method: 'HEAD',
    headers: { 'If-None-Match': 'tag' },
  });
  const response = await worker.fetch(request);
  expect(origin).toHaveBeenCalledTimes(1);
  const [sent] = origin.mock.calls[0];
  expect(sent.url).toBe(base + 'me/' + expected + '.json?v=1');
  expect(sent.method).toBe('HEAD');
  expect(sent.headers.get('If-None-Match')).toBe('tag');
  expect(response.status).toBe(200);
  expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
});

test('passes through canonical files, malformed paths and non-read requests', async () => {
  for (const path of [
    'index.json',
    'ma/all.json',
    'ma/HO-02.json',
    'ma/HO-02-00-00-00.html',
    ...categoryCodes.map((code) => 'ma/' + code + '.json'),
  ]) {
    const request = new Request(base + path);
    await worker.fetch(request);
    expect(origin.mock.calls.at(-1)?.[0]).toBe(request);
  }
  const post = new Request(base + 'ma/HO-02-00-00-00.json', { method: 'POST' });
  await worker.fetch(post);
  expect(origin.mock.calls.at(-1)?.[0]).toBe(post);
});
