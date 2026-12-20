/** @jest-environment node */
import {
  discoveryIndex,
  loadState,
  matchingResources,
} from '../src/data/discovery';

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
  expect(resources).toHaveLength(5);
  expect(resources.find((r) => r.title === 'Other')?.list_codes).toEqual([]);
  expect(resources.find((r) => r.title === 'Eviction help')).toMatchObject({
    list_codes: ['CO-00-00-00-00', eviction],
    url: expect.stringMatching(/\/ma\/forms\/eviction-help$/),
    provider: 'Suffolk LIT Lab',
  });
  expect(JSON.stringify(resources)).not.toMatch(/Hidden|private/);
});

test('matches ancestors and descendants but excludes siblings and broad-only tags', async () => {
  const state = await loadState('ma');
  const titles = (code: string) =>
    matchingResources(state, code)
      .map((r) => r.title)
      .sort();
  expect(titles(defense)).toEqual(['Answer', 'Eviction help']);
  expect(titles(eviction)).toEqual(['Answer', 'Eviction help', 'Seal']);
  expect(titles(housing)).toHaveLength(4);
});

test('indexes available codes by state and reports partial data', async () => {
  const ma = await loadState('ma');
  const me = await loadState('me');
  const index = discoveryIndex([ma, { ...me, partial: true }]);
  expect(index.topics[eviction]).toEqual({
    name: 'Eviction from a home',
    states: ['ma'],
  });
  expect(index.partial_states).toEqual(['me']);
});

test('advertises only exported topics and serves the same records as the bulk catalog', async () => {
  const index = await (await indexRoute()).json();
  const bulk = await (await bulkRoute()).json();
  const routes = await generateStaticParams();
  const advertised = Object.keys(index.jurisdictions).map(
    (state) => state + '/all.json'
  );
  for (const code of Object.keys(index.topics)) {
    for (const state of index.topics[code].states) {
      advertised.push(state + '/' + code + '.json');
    }
  }
  expect(routes.map(({ state, file }) => state + '/' + file).sort()).toEqual(
    advertised.sort()
  );
  const params = { state: 'ma', file: defense + '.json' };
  const url = index.resource_url
    .replace('{jurisdiction}', 'ma')
    .replace('{list_code}', defense);
  const response = await topicRoute(new Request(url), { params });
  expect(response.headers.get('content-type')).toContain('application/json');
  const result = await response.json();
  expect(result.resources).toHaveLength(2);
  expect(bulk.resources).toEqual(expect.arrayContaining(result.resources));
});
