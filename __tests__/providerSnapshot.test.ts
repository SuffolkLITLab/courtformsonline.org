/** @jest-environment node */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formSources } from '../src/config/formSources.config';
import { fetchProviderSnapshot } from '../src/data/fetchInterviewData';

test('separate export processes see the same listings and failed providers without refetching', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cfo-snapshot-test-'));
  const previous = process.env.CFO_PROVIDER_SNAPSHOT;
  const originalFetch = global.fetch;
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const fetchLive = jest.fn(async (url) => {
      if (String(url).includes('interviews.gbls.org'))
        return new Response(null, { status: 503 });
      return Response.json({
        interviews: String(url).includes('apps.suffolklitlab.org')
          ? [
              {
                title: 'State form',
                filename: 'form.yml',
                tags: [],
                metadata: {
                  title: 'State form',
                  jurisdiction: 'NAM-US-US+MA',
                  LIST_topics: ['HO-02'],
                },
              },
            ]
          : [],
      });
    });
    global.fetch = fetchLive;
    const snapshot = await fetchProviderSnapshot();
    expect(fetchLive).toHaveBeenCalledTimes(
      formSources.docassembleServers.length + 1
    );
    expect(snapshot.greaterBostonLegalService).toBeNull();
    process.env.CFO_PROVIDER_SNAPSHOT = join(dir, 'providers.json');
    writeFileSync(process.env.CFO_PROVIDER_SNAPSHOT, JSON.stringify(snapshot));
    global.fetch = jest
      .fn()
      .mockRejectedValue(new Error('Unexpected live fetch'));
    jest.resetModules();
    const index = await (
      await require('../src/app/api/v1/index.json/route').GET()
    ).json();
    jest.resetModules();
    const bulk = await (
      await require('../src/app/forms.json/route').GET()
    ).json();
    jest.resetModules();
    const state = await (
      await require('../src/app/api/v1/[state]/[file]/route').GET(null, {
        params: { state: 'ma', file: 'HO-00-00-00-00.json' },
      })
    ).json();
    expect(index.partial_states).toEqual(['ma']);
    expect(bulk.partial_states).toEqual(index.partial_states);
    expect(state.partial).toBe(true);
    expect(state.resources.map((r) => r.title)).toEqual(['State form']);
    expect(state.resources).toEqual(bulk.resources);
    expect(global.fetch).not.toHaveBeenCalled();
  } finally {
    global.fetch = originalFetch;
    error.mockRestore();
    if (previous === undefined) delete process.env.CFO_PROVIDER_SNAPSHOT;
    else process.env.CFO_PROVIDER_SNAPSHOT = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});
