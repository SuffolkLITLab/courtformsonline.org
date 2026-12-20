import { loadCatalog } from '../../data/discovery';

export const dynamic = 'force-static';

export async function GET() {
  const catalog = await loadCatalog();
  return Response.json({
    partial_states: catalog.filter((c) => c.partial).map((c) => c.state),
    resources: catalog.flatMap((c) => c.resources),
  });
}
