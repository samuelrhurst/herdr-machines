import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const script = fileURLToPath(new URL('../scripts/clone-sidebar.cjs', import.meta.url));

test('clones compatible built-ins without changing originals and refuses to overwrite', () => {
  const home = mkdtempSync(join(tmpdir(), 'herdr-clone-'));
  try {
    const spaces = '\nfunction find(node, id) {\n.child(m ?? "This computer")\n: m ? `${m} · ${connected ?\n: "This computer"))\n        .cursor_pointer()';
    const agents = '\nfunction find(node, id) {\n.text_color(t.dim).child(machine)))\nmod: "agents", kind: "popup"';
    for (const [name, content] of [['spaces', spaces], ['agents', agents]]) {
      const dir = join(home, 'mods', name); mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'main.js'), content); writeFileSync(join(dir, 'mod.json'), '{"place":"none"}');
    }
    mkdirSync(join(home, 'data', 'spaces'), { recursive: true });
    writeFileSync(join(home, 'data', 'spaces', 'store.json'), '{"folded":true}');
    assert.equal(spawnSync(process.execPath, [script, home]).status, 0);
    assert.equal(readFileSync(join(home, 'mods', 'spaces', 'main.js'), 'utf8'), spaces);
    const generated = readFileSync(join(home, 'mods', 'machines-spaces', 'main.js'), 'utf8');
    assert.match(generated, /machineDisplayName\(m\)/);
    assert.match(readFileSync(join(home, 'mods', 'machines-agents', 'main.js'), 'utf8'), /machineDisplayName\(machine\)/);
    assert.equal(readFileSync(join(home, 'data', 'machines-spaces', 'store.json'), 'utf8'), '{"folded":true}');
    assert.equal(spawnSync(process.execPath, [script, home]).status, 1);
    assert.equal(readFileSync(join(home, 'mods', 'machines-spaces', 'main.js'), 'utf8'), generated);
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('rejects incompatible built-ins without creating a clone', () => {
  const home = mkdtempSync(join(tmpdir(), 'herdr-clone-'));
  try {
    for (const name of ['spaces', 'agents']) {
      const dir = join(home, 'mods', name); mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'main.js'), 'different version'); writeFileSync(join(dir, 'mod.json'), '{}');
    }
    assert.equal(spawnSync(process.execPath, [script, home]).status, 1);
    assert.throws(() => readFileSync(join(home, 'mods', 'machines-spaces', 'main.js')));
  } finally { rmSync(home, { recursive: true, force: true }); }
});
