import { categoryCodes } from '../../../../../config/discoveryTopics';
import { pathToServerConfig } from '../../../../../config/formSources.config';
import {
  loadState,
  matchingResources,
  resourceUrl,
} from '../../../../../data/discovery';

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(pathToServerConfig).flatMap((state) =>
    ['all', ...categoryCodes].map((code) => ({ state, file: code + '.json' }))
  );
}

export async function GET(
  _request: Request,
  { params }: { params: { state: string; file: string } }
) {
  const catalog = await loadState(params.state);
  const code = params.file.slice(0, -5);
  return Response.json({
    canonical_url: resourceUrl(params.state, code),
    partial: catalog.partial,
    resources: matchingResources(catalog, code),
  });
}
