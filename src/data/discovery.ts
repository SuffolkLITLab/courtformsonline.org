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
import { listParts } from './formSearch';

const site =
  (process.env.NEXT_PUBLIC_SITE_URL || 'https://courtformsonline.org').replace(
    /\/+$/,
    ''
  ) + prefix.replace(/\/+$/, '');
const rows: { Code: string; Title: string }[] = parse(
  readFileSync(join(process.cwd(), 'list-taxonomy.csv')),
  { columns: true }
);
const titles = new Map(rows.map((row) => [row.Code, row.Title]));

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
  const topics = new Set<string>();
  for (const { list_codes } of resources) {
    for (const code of list_codes) {
      const parts = listParts(code);
      while (parts.length) {
        const parent = parts
          .concat(Array(5 - parts.length).fill('00'))
          .join('-');
        if (titles.has(parent) || parent === code) topics.add(parent);
        parts.pop();
      }
    }
  }
  return {
    state,
    resources,
    topics,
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
  const codes = [...new Set(catalog.flatMap((c) => [...c.topics]))].sort();
  return {
    jurisdictions: Object.fromEntries(
      catalog.map((c) => [c.state, pathToServerConfig[c.state].name])
    ),
    topics: Object.fromEntries(
      codes.map((code) => [
        code,
        {
          name: titles.get(code) || code,
          states: catalog.filter((c) => c.topics.has(code)).map((c) => c.state),
        },
      ])
    ),
    resource_url: site + '/api/v1/{jurisdiction}/{list_code}.json',
    catalog_url: site + '/forms.json',
    instructions:
      'Choose a listed code for the state. If absent, replace trailing segments with 00 until a listed parent matches. Use all instead of a code for all state resources. Check descriptions and eligibility before sharing the landing page URL.',
    partial_states: catalog.filter((c) => c.partial).map((c) => c.state),
  };
}

export function matchingResources(catalog: Catalog, code: string) {
  if (code === 'all') return catalog.resources;
  const target = listParts(code).join('-');
  // Include more specific tags and relevant ancestors, but a housing-only
  // tag is too broad to establish a match for a specific eviction request.
  return catalog.resources.filter((form) =>
    form.list_codes.some((tag) => {
      const parts = listParts(tag);
      const path = parts.join('-');
      return (
        path === target ||
        path.startsWith(target + '-') ||
        (parts.length > 1 && target.startsWith(path + '-'))
      );
    })
  );
}
