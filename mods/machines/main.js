import { View, div, svg } from 'gpui-kit';
import { h_flex, v_flex } from 'gpui-base';
import { checking, exec, hc, props, run, shared, setShared, theme, window } from 'herdr';
import { containerMatch, endpointScope } from './match.js';

const PROBE_INTERVAL = 300000;
const distros = {
  ubuntu: ['ubuntu', 'Ubuntu'], debian: ['debian', 'Debian'], fedora: ['fedora', 'Fedora'],
  arch: ['archlinux', 'Arch Linux'], alpine: ['alpinelinux', 'Alpine Linux'],
  linuxmint: ['linuxmint', 'Linux Mint'], opensuse: ['opensuse', 'openSUSE'],
  opensuse_leap: ['opensuse', 'openSUSE'], opensuse_tumbleweed: ['opensuse', 'openSUSE'],
};
function osInfo(info) {
  if (distros[info?.distro]) return distros[info.distro];
  if (info?.platform === 'linux') return ['linux', info.distro ? `Linux (${info.distro})` : 'Linux'];
  if (info?.platform === 'win32' || info?.platform === 'windows') return ['windows', 'Windows'];
  if (info?.platform === 'darwin') return ['apple', 'macOS'];
  return [null, 'OS unknown'];
}
function osIcon(info) {
  const [icon, label] = osInfo(info);
  return div().tooltip(label).child(svg(icon ? `mods/machines/icons/${icon}.svg` : 'mods/workspace-chrome/monitor.svg').size(14).flex_none());
}
function key(m) { return JSON.stringify([m.name, m.target || '', m.id || '']); }

export default class Machines extends View {
  init(_props, cx) {
    this.items = null; this.containers = []; this.probes = {}; this.local = null;
    this.error = ''; this.width = 268; this.height = 0; this.busy = false; this.nextProbe = 0;
    if (checking()) return;
    this.resize(); this.refresh(cx);
    cx.timer.every(15000, cx => { if (window()?.visible) this.refresh(cx); });
  }
  resize() {
    if (checking()) return;
    const height = this.width < 160 ? 34 : Math.min(240, 48 + (1 + (this.items?.length || 0)) * 40);
    if (height !== this.height) { this.height = height; run('layout.resize', { id: props()?.blockId || 'machines', px: height }); }
  }
  publishNames() {
    const local = props()?.localName || this.local?.hostname;
    const names = { local: local ? `${local} (This computer)` : 'This computer', machines: (this.items || []).map(m => {
      const c = containerMatch(m, this.containers, this.probes[key(m)])?.container;
      const name = Array.isArray(c?.name) ? c.name[0] : c?.name;
      return [m.name, name || m.name];
    }) };
    if (JSON.stringify(shared('herdr-machines.display-names')) !== JSON.stringify(names)) setShared('herdr-machines.display-names', names);
  }
  refresh(cx) {
    if (this.busy) return;
    this.busy = true;
    cx.spawn(async cx => {
      try {
        const config = props();
        const result = await hc(['machine', 'ls', '--json']);
        if (result.code !== 0) throw new Error('Machine list unavailable');
        const data = JSON.parse(result.stdout);
        if (!Array.isArray(data.machines)) throw new Error('Invalid machine list');
        this.items = data.machines.filter(m => !m.temporary);
        const connected = this.items.filter(m => m.state === 'connected');
        const valid = new Set(connected.map(key));
        for (const k of Object.keys(this.probes)) if (!valid.has(k)) delete this.probes[k];
        const shouldProbe = Date.now() >= this.nextProbe;
        if (shouldProbe) this.nextProbe = Date.now() + PROBE_INTERVAL;
        if (config?.node && config?.helper) {
          try {
            const helper = await exec(config.node, [config.helper, JSON.stringify(shouldProbe ? connected : [])], { timeout: 22000 });
            if (helper.code !== 0) throw new Error('Discovery unavailable');
            const discovered = JSON.parse(helper.stdout);
            this.containers = Array.isArray(discovered.containers) ? discovered.containers : [];
            this.local = discovered.local || null;
            if (shouldProbe) {
              this.probes = {};
              for (const p of (Array.isArray(discovered.probes) ? discovered.probes : [])) {
                const machine = connected.find(m => m.name === p.name && (m.target || '') === p.target);
                if (machine) this.probes[key(machine)] = { ...p, checkedAt: Date.now() };
              }
            }
          } catch { this.containers = []; if (shouldProbe) this.probes = {}; }
        }
        this.error = '';
      } catch { this.error = this.items ? 'Refresh failed · showing previous' : 'Machine list unavailable'; }
      finally { this.busy = false; this.publishNames(); this.resize(); cx.notify(); }
    });
  }
  render() {
    const t = theme();
    const root = v_flex().id('machines-root').size_full().bg(t.chrome).border_t(1).border_color(t.border)
      .on_size_change((size, cx) => { if (this.width !== size.width) { this.width = size.width; this.resize(); cx.notify(); } });
    if (this.width < 160) return root.items_center().pt(8).text_size(11).text_color(t.muted)
      .child(h_flex().items_center().gap(5)
        .child(div().tooltip('Machines').child('▣'))
        .child(div().id('machines-add-compact').cursor_pointer().tooltip('Add machine').on_click(() => run('mod.open', { name: 'machine-add' })).child('+')));
    root.px(14).py(8).gap(4).text_size(12);
    root.child(h_flex().items_center().justify_between().w_full()
      .child(h_flex().items_center().gap(8)
        .child(div().font_semibold().text_color(t.foreground).child('Machines'))
        .child(div().id('machines-add').text_color(t.muted).cursor_pointer().tooltip('Add machine').on_click(() => run('mod.open', { name: 'machine-add' })).child('+ Add machine')))
      .child(div().id('machines-refresh').text_color(t.muted).cursor_pointer().tooltip('Refresh machines and OS identification').on_click((_e, cx) => { this.nextProbe = 0; this.refresh(cx); }).child('↻')));
    if (this.error) root.child(div().text_color(t.dim).child(this.error));
    const list = v_flex().id('machines-list').min_h(0).overflow_y_scroll();
    const localLabel = osInfo(this.local)[1];
    const localName = props()?.localName || this.local?.hostname;
    const cpu = this.local?.cpu;
    list.child(v_flex().w_full().tooltip(['This computer', this.local?.hostname, cpu && `CPU: ${cpu}`, localLabel].filter(Boolean).join('\n'))
      .child(h_flex().items_center().justify_between().w_full().text_color(t.foreground)
        .child(h_flex().items_center().gap(6).child(osIcon(this.local)).child(localName ? `${localName} (This computer)` : 'This computer'))
        .child(div().size(7).rounded(4).flex_none().bg(t.ansi2).tooltip('This computer')))
      .child(div().text_color(t.dim).child(cpu || `Local · ${localLabel}`)));
    if (!this.items && !this.error) list.child(div().text_color(t.dim).child('Loading machines…'));
    for (const m of (this.items || [])) {
      const probe = this.probes[key(m)];
      const match = containerMatch(m, this.containers, probe);
      const c = match?.container;
      const containerName = Array.isArray(c?.name) ? c.name[0] : c?.name;
      const name = containerName || m.name;
      const status = `${m.state || 'unknown'}${this.error ? ' (last known)' : ''}`;
      const os = osInfo(probe)[1];
      const scope = endpointScope(m.target);
      const location = scope === 'Local endpoint' ? 'Local' : scope === 'Remote endpoint' ? 'Remote' : '';
      const kind = c ? `${c.runtime === 'docker' ? 'Docker' : 'Podman'} container` : 'machine';
      const description = [location, kind, 'via SSH'].filter(Boolean).join(' ');
      const evidence = match?.evidence === 'hostname' ? 'hostname match' : match ? 'port match' : '';
      const details = [`Herdr machine: ${m.name}`, `Status: ${status}`, `SSH address: ${scope.toLowerCase()}`, m.target, `OS: ${os}`, probe?.hostname && `Connected hostname: ${probe.hostname}`, probe?.checkedAt && `OS/hostname checked: ${new Date(probe.checkedAt).toLocaleString()}`, c && `Container match: ${evidence} (not cryptographic proof)`, c?.image && `Image: ${c.image}`, m.why].filter(Boolean).join('\n');
      const color = this.error ? t.dim : m.state === 'connected' ? t.ansi2 : m.state === 'unreachable' ? t.ansi1 : t.dim;
      const icons = h_flex().items_center().gap(5);
      if (c) icons.child(div().tooltip(c.runtime === 'docker' ? 'Docker' : 'Podman').child(svg(`icons/${c.runtime}.svg`).size(14).flex_none()));
      icons.child(osIcon(probe)).child(name);
      list.child(v_flex().w_full().tooltip(details)
        .child(h_flex().items_center().justify_between().w_full().text_color(t.foreground).child(icons)
          .child(div().size(7).rounded(4).flex_none().bg(color).tooltip(`Status: ${status}`)))
        .child(div().text_color(t.dim).child(description)));
    }
    root.child(list);
    return root;
  }
}
