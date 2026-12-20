import { test } from 'node:test';
import assert from 'node:assert/strict';
import { containerMatch, endpointScope } from '../mods/machines/match.js';
import { createRequire } from 'node:module';
const { parseProbe, cleanHardware } = createRequire(import.meta.url)('../src/machine-containers.cjs');

const docker = { id: 'abc123def456', hostname: 'abc123def456', runtime: 'docker', ports: '0.0.0.0:2222->22/tcp, [::]:2222->22/tcp' };
test('matches a uniquely observed remote hostname', () => {
  assert.deepEqual(containerMatch({ target: 'ssh://dev@localhost:2222' }, [docker], { hostname: 'abc123def456' }), { container: docker, evidence: 'hostname' });
});
test('falls back to a unique port when hostname is unavailable', () => {
  assert.deepEqual(containerMatch({ target: 'ssh://dev@[::1]:2222' }, [docker]), { container: docker, evidence: 'port' });
});
test('rejects a port match when the actual hostname disagrees', () => {
  assert.equal(containerMatch({ target: 'ssh://localhost:2222' }, [docker], { hostname: 'different' }), null);
});
test('does not classify remote or unrelated targets as containers', () => {
  assert.equal(containerMatch({ target: 'ssh://dev@example.com:2222' }, [docker], { hostname: docker.hostname }), null);
  assert.equal(containerMatch({ target: 'ssh://localhost:2223' }, [docker]), null);
  assert.equal(endpointScope('ssh://localhost.evil:2222'), 'Remote endpoint');
  assert.equal(endpointScope('ssh://localhost:2222'), 'Local endpoint');
  assert.equal(endpointScope(''), 'Unknown endpoint');
});
test('refuses ambiguous hostname and port matches', () => {
  assert.equal(containerMatch({ target: 'ssh://localhost:2222' }, [docker, { ...docker, runtime: 'podman' }], { hostname: docker.hostname }), null);
});
test('filters generic and malformed hardware names', () => {
  assert.equal(cleanHardware('System Product Name'), '');
  assert.equal(cleanHardware(' To Be Filled By O.E.M. '), '');
  assert.equal(cleanHardware('B550I AORUS PRO AX\r\n'), 'B550I AORUS PRO AX');
  assert.equal(cleanHardware(null), '');
});
test('parses and validates probe output', () => {
  assert.deepEqual(parseProbe('HERDR_HOST=abc123\nHERDR_OS=Linux\nID="ubuntu"\n'), { hostname: 'abc123', platform: 'linux', distro: 'ubuntu' });
  assert.deepEqual(parseProbe('HERDR_HOST=bad host\nHERDR_OS=Linux\nID="$(bad)"\n'), { hostname: '', platform: 'linux', distro: '' });
});
