/** @jest-environment node */
import {
  discoveryIndex,
  loadState,
  matchingResources,
} from '../src/data/discovery';

import { categoryFor } from '../src/config/discoveryTopics';
import { legalTopics } from '../src/config/topics.config';
import { GET as indexRoute } from '../src/app/api/v1/index.json/route';
import { GET as bulkRoute } from '../src/app/forms.json/route';
import {
  GET as topicRoute,
  generateStaticParams,
} from '../src/app/api/v1/[state]/[file]/route';

const eviction = 'HO-02-00-00-00';
const defense = 'HO-02-04-00-00';
const sealing = 'HO-02-06-00-00';
const housing = 'HO-00-00-00-00';

function interview(title: string, codes: string[], tags: string[] = []) {
  return {
    title,
    tags,
    filename: title + '.yml',
    metadata: {
      title,
      LIST_topics: codes,
      jurisdiction: 'NAM-US-US+MA',
      internal: 'private',
    },
  };
}

const originalFetch = global.fetch;
beforeAll(() => {
  global.fetch = jest.fn(async (url) =>
    Response.json({
      interviews: String(url).includes('suffolklitlab.org')
        ? [
            interview('General housing', [housing]),
            interview(
              'Eviction help',
              [eviction, eviction],
              ['housing', 'CO-00-00-00-00']
            ),
            interview('Answer', [], [defense]),
            interview('Seal', [sealing]),
            interview('Other', []),
            interview('Accessibility', ['RI-03-02-04-00']),
            interview('Guardianship', ['ES-03-03-00-00']),
            {
              ...interview('Hidden', [eviction]),
              metadata: { unlisted: true },
            },
          ]
        : [],
    })
  );
});
afterAll(() => {
  global.fetch = originalFetch;
});

test('exports one public record per page and keeps unclassified resources', async () => {
  const state = await loadState('ma');
  const resources = matchingResources(state, 'all');
  expect(resources).toHaveLength(7);
  expect(resources.find((r) => r.title === 'Other')?.list_codes).toEqual([]);
  expect(resources.find((r) => r.title === 'Eviction help')).toMatchObject({
    list_codes: ['CO-00-00-00-00', eviction],
    url: expect.stringMatching(/\/ma\/forms\/eviction-help$/),
    provider: 'Suffolk LIT Lab',
  });
  expect(JSON.stringify(resources)).not.toMatch(/Hidden|private/);
});

test('resolves detailed codes to complete site categories', async () => {
  const state = await loadState('ma');
  const titles = (code: string) =>
    matchingResources(state, code)
      .map((r) => r.title)
      .sort();
  expect(titles(housing)).toEqual([
    'Answer',
    'Eviction help',
    'General housing',
    'Seal',
  ]);
  expect(titles(defense)).toEqual(titles(housing));
  expect(titles(eviction)).toEqual(titles(housing));
  expect(titles('FA-00-00-00-00')).toEqual(['Guardianship']);
  expect(titles('ES-00-00-00-00')).toEqual(['Guardianship']);
  expect(categoryFor('CO-07-02-01-00').name).toBe('appeals');
  expect(categoryFor('H0-06-06-01-00').name).toBe('housing');
});

test('unmapped LIST topics return the same Other group as unclassified forms', async () => {
  const state = await loadState('ma');
  const other = matchingResources(state, 'OT-00-00-00-00');
  expect(other.map((r) => r.title).sort()).toEqual(['Accessibility', 'Other']);
  expect(matchingResources(state, 'RI-03-02-04-00')).toEqual(other);
  expect(matchingResources(state, 'ZZ-00-00-00-00')).toEqual(other);
});

test('indexes every configured topic and reports partial data', async () => {
  const ma = await loadState('ma');
  const me = await loadState('me');
  const index = discoveryIndex([ma, { ...me, partial: true }]);
  expect(Object.keys(index.topics).sort()).toEqual(
    legalTopics.map((t) => t.codes[0]).sort()
  );
  expect(index.topics[housing]).toEqual({ name: 'Housing', states: ['ma'] });
  expect(index.fallback_code).toBe('OT-00-00-00-00');
  expect(index.partial_states).toEqual(['me']);
});

test('exports only canonical categories and all.json per state', async () => {
  const index = await (await indexRoute()).json();
  const bulk = await (await bulkRoute()).json();
  const routes = new Set(
    (await generateStaticParams()).map(({ state, file }) => state + '/' + file)
  );
  expect(routes.size).toBe(
    Object.keys(index.jurisdictions).length * (legalTopics.length + 1)
  );
  expect(routes.has('ma/' + defense + '.json')).toBe(false);
  for (const state of Object.keys(index.jurisdictions)) {
    expect(
      ['all', ...Object.keys(index.topics)].every((code) =>
        routes.has(state + '/' + code + '.json')
      )
    ).toBe(true);
  }
  async function query(code: string) {
    const params = { state: 'ma', file: code + '.json' };
    const url = index.resource_url
      .replace('{jurisdiction}', 'ma')
      .replace('{list_code}', code);
    const response = await topicRoute(new Request(url), { params });
    expect(response.headers.get('content-type')).toContain('application/json');
    return response.json();
  }
  const result = await query(housing);
  expect(result.canonical_url).toMatch(/ma\/HO-00-00-00-00.json$/);
  expect(result.resources).toHaveLength(4);
  expect(bulk.resources).toEqual(expect.arrayContaining(result.resources));
});
