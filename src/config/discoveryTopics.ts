import { legalTopics } from './topics.config';

export const categories = legalTopics.map((topic) => ({
  ...topic,
  code: topic.codes[0],
}));
export const other = categories.find((topic) => topic.name === 'other')!;
export const categoryCodes = categories.map((topic) => topic.code);
export const aliases = Object.fromEntries(
  categories.flatMap((topic) =>
    topic.codes.slice(1).map((code) => [code, topic.code])
  )
);
