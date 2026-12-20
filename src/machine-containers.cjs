'use strict';
// Local, read-only container discovery. Never connect to the SSH target.
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const run = promisify(execFile);

async function discover() {
  const results = await Promise.all(['docker', 'podman'].map(async runtime => {
    try {
      const { stdout } = await run(runtime, ['ps', '--format', '{{json .}}'], { timeout: 5000, maxBuffer: 1024 * 1024, windowsHide: true });
      return stdout.split(/\r?\n/).filter(Boolean).map(line => {
        const c = JSON.parse(line);
        return { runtime, id: c.ID || c.Id || '', name: c.Names || '', image: c.Image || '', ports: c.Ports || '' };
      });
    } catch { return []; }
  }));
  return results.flat();
}

if (require.main === module) discover().then(data => process.stdout.write(JSON.stringify(data)));
module.exports = { discover };
