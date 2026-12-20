import {
  loadCatalog,
  loadState,
  matchingResources,
} from '../../../../../data/discovery';

export const dynamic = 'force-static';
export const dynamicParams = false;

export async function generateStaticParams() {
  return (await loadCatalog()).flatMap(({ state, topics }) =>
    ['all', ...topics].map((code) => ({ state, file: code + '.json' }))
  );
}

export async function GET(
  _request: Request,
  { params }: { params: { state: string; file: string } }
) {
  const catalog = await loadState(params.state);
  const code = params.file.slice(0, -5);
  return Response.json({
    partial: catalog.partial,
    resources: matchingResources(catalog, code),
  });
}
