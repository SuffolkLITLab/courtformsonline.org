// Next builds pages in separate processes. Give every process the same
// provider responses, including the same failures, for this build only.
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');
require('@next/env').loadEnvConfig(process.cwd());
require('ts-node').register({
  transpileOnly: true,
  compilerOptions: { module: 'CommonJS' },
});
const { fetchProviderSnapshot } = require('../src/data/fetchInterviewData');

async function build() {
  const snapshot = await fetchProviderSnapshot();
  const dir = mkdtempSync(join(tmpdir(), 'courtforms-build-'));
  try {
    const file = join(dir, 'providers.json');
    writeFileSync(file, JSON.stringify(snapshot), { mode: 0o600 });
    const result = spawnSync(
      process.execPath,
      [
        require.resolve('next/dist/bin/next'),
        'build',
        ...process.argv.slice(2),
      ],
      { stdio: 'inherit', env: { ...process.env, CFO_PROVIDER_SNAPSHOT: file } }
    );
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
