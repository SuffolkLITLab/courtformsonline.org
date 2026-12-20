import { prefix } from '../../prefix';
import { toUrlFriendlyString } from '../app/utils/helpers';
import { formSources, pathToServerConfig } from '../config/formSources.config';
import {
  fetchInterviews,
  type FetchInterviewsResult,
} from './fetchInterviewData';
import { aliases, categories, other } from '../config/discoveryTopics';
import { normalizeListCode } from '../utils/listCodes';

const site =
  (process.env.NEXT_PUBLIC_SITE_URL || 'https://courtformsonline.org').replace(
    /\/+$/,
    ''
  ) + prefix.replace(/\/+$/, '');

export function stateCatalog(state: string, result: FetchInterviewsResult) {
  // Keep the last occurrence per slug, just like getFormDetails.
  const pages = new Map(
    Object.values(result.interviewsByTopic)
      .flat()
      .map((form) => [toUrlFriendlyString(form.title), form] as const)
  );
  const bySlug = new Map(
    Array.from(pages, ([slug, form]) => {
      const m = form.metadata;
      const codes = [
        ...new Set(
          [...m.LIST_topics, ...form.tags]
            .map(normalizeListCode)
            .filter((code): code is string => !!code)
        ),
      ].sort();
      return [
        slug,
        {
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
        },
      ] as const;
    })
  );
  // Use the same category membership as TopicLanding, including forms
  // listed in multiple categories and the fallback for unclassified forms.
  const groups = new Map(
    categories.map(({ name, code }) => {
      const slugs = new Set(
        (result.interviewsByTopic[name] || []).map((form) =>
          toUrlFriendlyString(form.title)
        )
      );
      return [code, [...slugs].map((slug) => bySlug.get(slug)!)] as const;
    })
  );
  return {
    state,
    resources: [...bySlug.values()],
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
    aliases,
    fallback_code: other.code,
    resource_url: resourceUrl('{jurisdiction}', '{list_code}'),
    catalog_url: site + '/forms.json',
    instructions:
      'Use the full five-part key from topics in the URL, e.g. HO-00-00-00-00 for eviction. To map a detailed code, replace the rightmost nonzero number with 00 repeatedly until a topic or alias matches. For aliases use the target code. Use fallback_code for unmapped topics. Every category exists in every jurisdiction. Each topic lists states with results. Even detailed LIST codes return the entire category, usually a top-level topic. Results can be numerous and unrelated to the request. Check each resource’s title, description, list_codes and eligibility against the user’s goal, role and case stage. Recommend only clear matches. Before reporting no match, check the state’s all.json for additional listings and flag partial data. Use all for every listing in a state.',
    partial_states: catalog.filter((c) => c.partial).map((c) => c.state),
  };
}

export function matchingResources(catalog: Catalog, code: string) {
  if (code === 'all') return catalog.resources;
  return catalog.groups.get(code) || [];
}

export function resourceUrl(state: string, code: string) {
  return site + '/api/v1/' + state + '/' + code + '.json';
}
