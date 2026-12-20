import { discoveryIndex, loadCatalog } from '../../../../data/discovery';

export const dynamic = 'force-static';

export async function GET() {
  return Response.json(discoveryIndex(await loadCatalog()));
}
