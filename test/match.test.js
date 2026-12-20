import { test } from 'node:test';
import assert from 'node:assert/strict';
import { containerFor } from '../mods/machines/match.js';

const docker = { id: 'abc123def456', runtime: 'docker', ports: '0.0.0.0:2222->22/tcp, [::]:2222->22/tcp' };
test('finds a uniquely published SSH port on localhost', () => {
  assert.equal(containerFor({ target: 'ssh://dev@localhost:2222' }, [docker]), docker);
  assert.equal(containerFor({ target: 'ssh://dev@[::1]:2222' }, [docker]), docker);
});
test('does not classify remote or unrelated targets', () => {
  assert.equal(containerFor({ target: 'ssh://dev@example.com:2222' }, [docker]), null);
  assert.equal(containerFor({ target: 'ssh://dev@localhost:2223' }, [docker]), null);
  assert.equal(containerFor({ target: 'ssh://localhost.evil:2222' }, [docker]), null);
});
test('refuses ambiguous port matches', () => {
  assert.equal(containerFor({ target: 'ssh://localhost:2222' }, [docker, { ...docker, runtime: 'podman' }]), null);
});
test('matches container hostname before port', () => {
  assert.equal(containerFor({ target: 'ssh://localhost:1234', host: 'abc123def456789' }, [docker]), docker);
});
