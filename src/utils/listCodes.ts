// Some LIST source rows use a zero in place of the second letter O.
// Accept abbreviated provider codes, but always publish five segments.
export function normalizeListCode(value: string): string | undefined {
  if (typeof value !== 'string') return;
  const code = value
    .trim()
    .toUpperCase()
    .replace(/^([A-Z])0(?=-|$)/, '$1O');
  if (!/^[A-Z]{2}(?:-\d{2}){0,4}$/.test(code)) return;
  return code.padEnd(14, '-00');
}

export function listPrefix(code: string) {
  return code.replace(/(-00)+$/, '');
}

export function matchesListCode(code: string, parent: string) {
  const prefix = listPrefix(parent);
  return code === prefix || code.startsWith(prefix + '-');
}

export interface RoutingIndex {
  topics: Record<string, unknown>;
  aliases?: Record<string, string>;
  fallback_code: string;
}

// Canonical categories win over secondary memberships at the same depth.
export function resolveListCode(code: string, index: RoutingIndex): string {
  const parts = listPrefix(code).split('-');
  while (parts.length) {
    const key = normalizeListCode(parts.join('-'));
    if (key && Object.hasOwn(index.topics, key)) return key;
    if (key && index.aliases?.[key]) return index.aliases[key];
    parts.pop();
  }
  return index.fallback_code;
}
