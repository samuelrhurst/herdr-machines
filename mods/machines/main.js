import { View, div } from 'gpui-kit';
import { h_flex, v_flex } from 'gpui-base';
import { checking, exec, hc, props, run, theme, window } from 'herdr';
import { containerFor } from './match.js';

export default class Machines extends View {
  init(_props, cx) {
    this.items = null; this.containers = []; this.error = ''; this.width = 268; this.height = 0; this.busy = false;
    if (checking()) return;
    this.resize(); this.refresh(cx);
    cx.timer.every(15000, cx => { if (window()?.visible) this.refresh(cx); });
  }
  resize() {
    if (checking()) return;
    const height = this.width < 160 ? 34 : Math.min(240, 48 + Math.max(1, this.items?.length || 0) * 40);
    if (height !== this.height) { this.height = height; run('layout.resize', { id: props()?.blockId || 'machines', px: height }); }
  }
  refresh(cx) {
    if (this.busy) return;
    this.busy = true;
    cx.spawn(async cx => {
      try {
        const config = props();
        const [result, containers] = await Promise.all([
          hc(['machine', 'ls', '--json']),
          config?.node && config?.helper ? exec(config.node, [config.helper], { timeout: 12000 }).catch(() => null) : Promise.resolve(null),
        ]);
        if (result.code !== 0) throw new Error('Machine list unavailable');
        const data = JSON.parse(result.stdout);
        if (!Array.isArray(data.machines)) throw new Error('Invalid machine list');
        this.items = data.machines.filter(m => !m.temporary);
        this.containers = containers?.code === 0 ? JSON.parse(containers.stdout) : [];
        if (!Array.isArray(this.containers)) this.containers = [];
        this.error = '';
      } catch { this.error = this.items ? 'Refresh failed · showing previous' : 'Machine list unavailable'; }
      finally { this.busy = false; this.resize(); cx.notify(); }
    });
  }
  render() {
    const t = theme();
    const root = v_flex().id('machines-root').size_full().bg(t.chrome).border_t(1).border_color(t.border)
      .on_size_change((size, cx) => { if (this.width !== size.width) { this.width = size.width; this.resize(); cx.notify(); } });
    if (this.width < 160) return root.items_center().pt(8).text_size(11).text_color(t.muted).child(div().tooltip('Machines').child('▣'));
    root.px(14).py(8).gap(4).text_size(12);
    root.child(h_flex().items_center().justify_between().w_full()
      .child(div().font_semibold().text_color(t.foreground).child('Machines'))
      .child(div().id('machines-refresh').text_color(t.muted).cursor_pointer().tooltip('Refresh machines').on_click((_e, cx) => this.refresh(cx)).child('↻')));
    if (this.error) root.child(div().text_color(t.dim).child(this.error));
    else if (!this.items) root.child(div().text_color(t.dim).child('Loading…'));
    else if (!this.items.length) root.child(div().text_color(t.dim).child('No configured machines'));
    const list = v_flex().id('machines-list').min_h(0).overflow_y_scroll();
    for (const m of (this.items || [])) {
      const c = containerFor(m, this.containers);
      const containerName = Array.isArray(c?.name) ? c.name[0] : c?.name;
      const name = containerName || m.name;
      const kind = c ? `${c.runtime === 'docker' ? 'Docker' : 'Podman'} · inferred` : 'SSH';
      const status = `${m.state || 'unknown'}${this.error ? ' (last known)' : ''}`;
      const details = [`Herdr machine: ${m.name}`, `Status: ${status}`, m.target, c && 'Container identification is inferred from container metadata', c?.image && `Image: ${c.image}`, m.why].filter(Boolean).join('\n');
      const color = this.error ? t.dim : m.state === 'connected' ? t.ansi2 : m.state === 'unreachable' ? t.ansi1 : t.dim;
      list.child(v_flex().w_full().tooltip(details)
        .child(h_flex().items_center().justify_between().w_full().text_color(t.foreground)
          .child(div().child(`${c ? '▣' : '◇'} ${name}`))
          .child(div().size(7).rounded(4).flex_none().bg(color).tooltip(`Status: ${status}`)))
        .child(div().text_color(t.dim).child(kind)));
    }
    root.child(list);
    return root;
  }
}
