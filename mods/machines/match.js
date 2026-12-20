export function endpointScope(target) {
  if (!/^ssh:\/\//i.test(target || '')) return 'Unknown endpoint';
  return /^ssh:\/\/(?:[^@/]+@)?(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i.test(target)
    ? 'Local endpoint' : 'Remote endpoint';
}

// A unique match to the hostname read through Herdr's existing connection is
// stronger than a port match, but neither is cryptographic proof of identity.
export function containerMatch(machine, containers, probe) {
  if (endpointScope(machine.target) !== 'Local endpoint') return null;
  if (probe?.hostname) {
    const host = probe.hostname.toLowerCase();
    const matches = containers.filter(c => c.hostname && c.hostname.toLowerCase() === host);
    if (matches.length === 1) return { container: matches[0], evidence: 'hostname' };
  }
  const target = machine.target || '';
  const local = /^ssh:\/\/(?:[^@/]+@)?(?:localhost|127\.0\.0\.1|\[::1\])(?::(\d+))?(?:\/|$)/i.exec(target);
  const port = local?.[1] || '22';
  const byPort = containers.filter(c => typeof c.ports === 'string' && c.ports.split(',').some(p => new RegExp(`(?:^|[:\\]])${port}->22/(?:tcp|sctp)\\b`).test(p.trim())));
  if (byPort.length !== 1) return null;
  const container = byPort[0];
  // An observed hostname disagreement invalidates a port-only inference.
  if (probe?.hostname && container.hostname && probe.hostname.toLowerCase() !== container.hostname.toLowerCase()) return null;
  return { container, evidence: 'port' };
}
