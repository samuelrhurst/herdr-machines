'use strict';
// Read-only discovery. Remote probes run only on machines Herdr reports as connected.
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const run = promisify(execFile);
const os = require('node:os');
const fs = require('node:fs');
const options = { timeout: 10000, maxBuffer: 1024 * 1024, windowsHide: true };

async function discoverRuntime(runtime) {
  try {
    const { stdout } = await run(runtime, ['ps', '--format', '{{json .}}'], options);
    const entries = stdout.split(/\r?\n/).filter(Boolean).map(line => {
      const c = JSON.parse(line);
      return { runtime, id: c.ID || c.Id || '', name: c.Names || '', image: c.Image || '', ports: c.Ports || '', hostname: '' };
    });
    const ids = entries.map(c => c.id).filter(Boolean);
    if (ids.length) {
      try {
        const inspected = await run(runtime, ['inspect', ...ids], options);
        const records = JSON.parse(inspected.stdout);
        for (const c of entries) {
          const matches = records.filter(r => typeof r.Id === 'string' && r.Id.startsWith(c.id));
          if (matches.length === 1) c.hostname = matches[0].Config?.Hostname || '';
        }
      } catch { /* Port matching still works when inspect is unavailable. */ }
    }
    return entries;
  } catch { return []; }
}

function parseProbe(output) {
  const lines = output.split(/\r?\n/);
  const host = /^HERDR_HOST=([^\r\n]+)$/.exec(lines[0] || '')?.[1]?.trim() || '';
  const platform = /^HERDR_OS=([a-zA-Z0-9._-]+)$/.exec(lines[1] || '')?.[1]?.toLowerCase() || '';
  const id = lines.slice(2).find(line => /^ID=/.test(line))?.slice(3).trim().replace(/^['"]|['"]$/g, '') || '';
  return { hostname: /^[a-zA-Z0-9._-]{1,255}$/.test(host) ? host : '', platform, distro: /^[a-zA-Z0-9._-]{1,64}$/.test(id) ? id.toLowerCase() : '' };
}

async function probe(machine) {
  try {
    const script = 'printf HERDR_HOST=; hostname; printf HERDR_OS=; uname -s; if [ -r /etc/os-release ]; then cat /etc/os-release; fi';
    const { stdout } = await run('hc', ['run', '--on', machine.name, '--no-parent', '--no-notify', '--json', '--timeout', '5', '--', 'sh', '-c', script], options);
    const result = JSON.parse(stdout);
    if (result.wait?.ended && typeof result.address === 'string') {
      try { await run('hc', ['rm', result.address], options); } catch { /* The terminal may already be gone. */ }
    }
    if (result.wait?.exit_code !== 0 || typeof result.output !== 'string') return null;
    const data = parseProbe(result.output);
    return data.hostname || data.distro ? { name: machine.name, target: machine.target || '', ...data } : null;
  } catch { return null; }
}

function cleanHardware(value) {
  if (typeof value !== 'string') return '';
  const text = value.replace(/[\x00-\x1f\x7f]+/g, ' ').trim().slice(0, 120);
  return /^(?:to be filled by o\.?e\.?m\.?|system product name|system manufacturer|default string|unknown|not specified|none|n\/a)$/i.test(text) ? '' : text;
}

async function localHardware() {
  try {
    if (os.platform() === 'win32') {
      const { stdout } = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Get-CimInstance Win32_ComputerSystem | Select-Object Manufacturer,Model | ConvertTo-Json -Compress'], { ...options, timeout: 8000 });
      const data = JSON.parse(stdout);
      return { manufacturer: cleanHardware(data.Manufacturer), model: cleanHardware(data.Model) };
    }
    if (os.platform() === 'linux') {
      const read = name => { try { return cleanHardware(fs.readFileSync(`/sys/class/dmi/id/${name}`, 'utf8')); } catch { return ''; } };
      return { manufacturer: read('sys_vendor'), model: read('product_name') };
    }
    if (os.platform() === 'darwin') {
      const { stdout } = await run('sysctl', ['-n', 'hw.model'], options);
      return { manufacturer: 'Apple', model: cleanHardware(stdout) };
    }
  } catch {}
  return { manufacturer: '', model: '' };
}

async function discover(machines = [], includeHardware = false) {
  const [runtimes, probes, hardware] = await Promise.all([
    Promise.all(['docker', 'podman'].map(discoverRuntime)),
    // Bound the number of short-lived terminals and processes on a refresh.
    Promise.all(machines.filter(m => m && typeof m.name === 'string' && m.state === 'connected').slice(0, 20).map(probe)),
    includeHardware ? localHardware() : Promise.resolve(null),
  ]);
  let distro = '';
  if (os.platform() === 'linux') {
    try { distro = parseProbe(`HERDR_HOST=local\nHERDR_OS=Linux\n${fs.readFileSync('/etc/os-release', 'utf8')}`).distro; } catch {}
  }
  return { containers: runtimes.flat(), probes: probes.filter(Boolean), local: { hostname: os.hostname(), platform: os.platform(), distro, hardware } };
}

if (require.main === module) {
  let machines = [];
  try { const input = JSON.parse(process.argv[2] || '[]'); if (Array.isArray(input)) machines = input; } catch {}
  discover(machines, process.argv[3] === 'hardware').then(data => process.stdout.write(JSON.stringify(data)));
}
module.exports = { discover, discoverRuntime, parseProbe, cleanHardware };
