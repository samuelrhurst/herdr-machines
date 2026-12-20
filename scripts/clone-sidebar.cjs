'use strict';
// Generate private copies of the installed built-ins; never edit the originals.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const home = process.argv[2] || path.join(os.homedir(), '.config', 'herdr-app');
const mapping = `
// Display labels only: keep original machine IDs for every command and key.
function machineDisplayName(machine) {
  const names = shared('herdr-machines.display-names');
  if (machine == null) return typeof names?.local === 'string' ? names.local : 'This computer';
  const found = Array.isArray(names?.machines) ? names.machines.find(pair => Array.isArray(pair) && pair[0] === machine) : null;
  return typeof found?.[1] === 'string' ? found[1] : machine;
}
`;
function replaceOnce(text, before, after) {
  const first = text.indexOf(before);
  if (first < 0 || text.indexOf(before, first + before.length) >= 0) throw new Error(`Unsupported built-in version: expected one occurrence of ${before}`);
  return text.slice(0, first) + after + text.slice(first + before.length);
}
function prepare(kind) {
  const source = path.join(home, 'mods', kind);
  let text = fs.readFileSync(path.join(source, 'main.js'), 'utf8').replace(/\r\n/g, '\n');
  text = replaceOnce(text, '\nfunction find(node, id) {', `${mapping}\nfunction find(node, id) {`);
  if (kind === 'spaces') {
    text = replaceOnce(text, '.child(m ?? "This computer")', '.child(machineDisplayName(m))');
    text = replaceOnce(text, ': m ? `${m} · ${connected ?', ': m ? `${machineDisplayName(m)} · ${connected ?');
    text = replaceOnce(text, ': "This computer"))\n        .cursor_pointer()', ': machineDisplayName(null)))\n        .cursor_pointer()');
  } else {
    text = replaceOnce(text, '.text_color(t.dim).child(machine)))', '.text_color(t.dim).child(machineDisplayName(machine))))');
    text = replaceOnce(text, 'mod: "agents", kind: "popup"', 'mod: "machines-agents", kind: "popup"');
  }
  const meta = JSON.parse(fs.readFileSync(path.join(source, 'mod.json'), 'utf8'));
  meta.place = 'none';
  return { kind, text, meta };
}
try {
  const plans = ['spaces', 'agents'].map(prepare);
  for (const p of plans) {
    if (fs.existsSync(path.join(home, 'mods', `machines-${p.kind}`))) throw new Error(`Destination already exists: machines-${p.kind}; remove or rename it first`);
  }
  for (const p of plans) {
    const dest = path.join(home, 'mods', `machines-${p.kind}`);
    fs.mkdirSync(dest);
    fs.writeFileSync(path.join(dest, 'main.js'), p.text);
    fs.writeFileSync(path.join(dest, 'mod.json'), JSON.stringify(p.meta, null, 2) + '\n');
    // Copy existing per-mod UI state only if the clone doesn't already have state.
    const oldStore = path.join(home, 'data', p.kind, 'store.json');
    const newStore = path.join(home, 'data', `machines-${p.kind}`, 'store.json');
    if (fs.existsSync(oldStore) && !fs.existsSync(newStore)) {
      fs.mkdirSync(path.dirname(newStore), { recursive: true });
      fs.copyFileSync(oldStore, newStore, fs.constants.COPYFILE_EXCL);
    }
  }
  console.log('Created machines-spaces and machines-agents. Check both, then use them in a cloned layout.');
} catch (error) { console.error(error.message); process.exitCode = 1; }
