import { legalTopics } from './topics.config';

// The first configured code names each site's category. More specific
// categories (e.g. Appeals under Courts) take priority when resolving URLs.
export const categories = legalTopics
  .map((topic) => ({
    ...topic,
    code: topic.codes[0],
    prefix: topic.codes[0].replace(/(-00)+$/, ''),
  }))
  .sort((a, b) => b.prefix.length - a.prefix.length);
export const other = categories.find((topic) => topic.name === 'other')!;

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
