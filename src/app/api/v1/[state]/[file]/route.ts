import {
  categoryFor,
  loadCatalog,
  loadState,
  matchingResources,
  resourceUrl,
  taxonomyCodes,
} from '../../../../../data/discovery';

export const dynamic = 'force-static';
export const dynamicParams = false;

export async function generateStaticParams() {
  const catalog = await loadCatalog();
  const codes = new Set([
    'all',
    ...taxonomyCodes,
    ...catalog.flatMap((c) => c.resources.flatMap((r) => r.list_codes)),
  ]);
  return catalog.flatMap(({ state }) =>
    [...codes].map((code) => ({ state, file: code + '.json' }))
  );
}

export async function GET(
  _request: Request,
  { params }: { params: { state: string; file: string } }
) {
  const catalog = await loadState(params.state);
  const code = params.file.slice(0, -5);
  const canonical = code === 'all' ? code : categoryFor(code).code;
  return Response.json({
    canonical_url: resourceUrl(params.state, canonical),
    partial: catalog.partial,
    resources: matchingResources(catalog, canonical),
  });
}
