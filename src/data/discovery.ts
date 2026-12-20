import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'csv-parse/sync';
import { prefix } from '../../prefix';
import { toUrlFriendlyString } from '../app/utils/helpers';
import { formSources, pathToServerConfig } from '../config/formSources.config';
import {
  fetchInterviews,
  type FetchInterviewsResult,
} from './fetchInterviewData';
import { legalTopics } from '../config/topics.config';
import { listParts } from './formSearch';

const site =
  (process.env.NEXT_PUBLIC_SITE_URL || 'https://courtformsonline.org').replace(
    /\/+$/,
    ''
  ) + prefix.replace(/\/+$/, '');
const rows: { Code: string }[] = parse(
  readFileSync(join(process.cwd(), 'list-taxonomy.csv')),
  { columns: true }
);
// The first configured code names each site's category. More specific
// categories (e.g. Appeals under Courts) take priority when resolving URLs.
const categories = legalTopics
  .map((topic) => ({
    ...topic,
    code: topic.codes[0],
    prefix: listParts(topic.codes[0]).join('-'),
  }))
  .sort((a, b) => b.prefix.length - a.prefix.length);
const other = categories.find((topic) => topic.name === 'other')!;

// Some CSV rows use a zero instead of the letter O in the topic prefix.
// Serve both spellings so clients using the original CSV still work.
function normalize(code: string) {
  return code.replace(/^([A-Z])0-/, '$1O-');
}

export function categoryFor(code: string) {
  const path = normalize(code);
  return (
    categories.find(
      (c) => path === c.prefix || path.startsWith(c.prefix + '-')
    ) ?? other
  );
}

export const categoryCodes = categories.map((c) => c.code);
export const taxonomyCodes = [
  ...new Set([
    ...categoryCodes,
    ...rows.flatMap(({ Code }) => [Code, normalize(Code)]),
  ]),
];

export function stateCatalog(state: string, result: FetchInterviewsResult) {
  // Keep the last occurrence per slug, just like getFormDetails.
  const pages = new Map(
    Object.values(result.interviewsByTopic)
      .flat()
      .map((form) => [toUrlFriendlyString(form.title), form] as const)
  );
  const resources = Array.from(pages, ([slug, form]) => {
    const m = form.metadata;
    const codes = [
      ...new Set(
        [...m.LIST_topics, ...form.tags].filter(
          (code) => listParts(code).length
        )
      ),
    ].sort();
    return {
      jurisdiction: state,
      title: form.title,
      description: m.description,
      url: site + '/' + state + '/forms/' + slug,
      provider: formSources.docassembleServers.find(
        (s) => s.url === form.serverUrl
      )?.name,
      list_codes: codes,
      languages: m.languages,
      estimated_minutes: m.estimated_completion_minutes || undefined,
      eligibility: m.can_I_use_this_form || undefined,
      documents: m.form_titles.length ? m.form_titles : undefined,
    };
  });
  // Use the same category membership as TopicLanding, including forms
  // listed in multiple categories and the fallback for unclassified forms.
  const groups = new Map(
    categories.map(({ name, code }) => {
      const slugs = new Set(
        (result.interviewsByTopic[name] || []).map((form) =>
          toUrlFriendlyString(form.title)
        )
      );
      return [
        code,
        resources.filter((resource) =>
          slugs.has(resource.url.split('/').pop()!)
        ),
      ] as const;
    })
  );
  return {
    state,
    resources,
    groups,
    partial: result.hasFetchErrors || result.isError,
  };
}

export async function loadState(state: string) {
  return stateCatalog(state, await fetchInterviews(state));
}

export function loadCatalog() {
  return Promise.all(Object.keys(pathToServerConfig).sort().map(loadState));
}

type Catalog = ReturnType<typeof stateCatalog>;

export function discoveryIndex(catalog: Catalog[]) {
  return {
    jurisdictions: Object.fromEntries(
      catalog.map((c) => [c.state, pathToServerConfig[c.state].name])
    ),
    topics: Object.fromEntries(
      categories.map(({ code, long_name }) => [
        code,
        {
          name: long_name,
          states: catalog
            .filter((c) => c.groups.get(code)?.length)
            .map((c) => c.state),
        },
      ])
    ),
    fallback_code: other.code,
    resource_url: resourceUrl('{jurisdiction}', '{list_code}'),
    catalog_url: site + '/forms.json',
    instructions:
      'Use the longest matching listed prefix after removing trailing -00 segments, or fallback_code for unmapped topics. Every category exists in every jurisdiction. States lists where results are nonempty. Detailed LIST codes return the whole category. Check list_codes, description and eligibility before sharing a URL. Use all for every listing in a state.',
    partial_states: catalog.filter((c) => c.partial).map((c) => c.state),
  };
}

export function matchingResources(catalog: Catalog, code: string) {
  if (code === 'all') return catalog.resources;
  return catalog.groups.get(categoryFor(code).code) || [];
}

export function resourceUrl(state: string, code: string) {
  return site + '/api/v1/' + state + '/' + code + '.json';
}
