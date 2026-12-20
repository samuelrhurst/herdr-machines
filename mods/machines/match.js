// A published local SSH port is evidence of a container, not proof: an SSH
// tunnel or proxy can still forward elsewhere. Ambiguous matches stay SSH.
export function containerFor(machine, containers) {
  const target = machine.target || '';
  const local = /^ssh:\/\/(?:[^@/]+@)?(?:localhost|127\.0\.0\.1|\[::1\])(?::(\d+))?(?:\/|$)/i.exec(target);
  if (!local) return null;
  const port = local[1] || '22';
  const byHost = containers.filter(c => c.id && machine.host && (c.id.startsWith(machine.host) || machine.host.startsWith(c.id)));
  if (byHost.length === 1) return byHost[0];
  if (byHost.length > 1) return null;
  const byPort = containers.filter(c => typeof c.ports === 'string' && c.ports.split(',').some(p => new RegExp(`(?:^|[:\\]])${port}->22/(?:tcp|sctp)\\b`).test(p.trim())));
  return byPort.length === 1 ? byPort[0] : null;
}
