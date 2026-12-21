# herdr-machines

![Machines section in the Herdr sidebar, showing the local computer and a Docker container](docs/images/machines-sidebar.png)

An experimental Herdr sidebar mod showing this computer and configured SSH machines, their Herdr connection status, OS or Linux distribution, and Docker/Podman container matches. A green dot means Herdr reports the machine connected; hover for details. Temporary machines are omitted.

## Discovery and privacy

- Every 15 seconds while the window is visible, the mod runs `hc machine ls`, `docker ps`/`inspect` and `podman ps`/`inspect`. Container CLI configuration determines which daemon is queried; it may be remote. These commands are read-only.
- On initial load, every five minutes, and when manually refreshed, the mod also asks Herdr to run `hostname`, `uname -s` and read `/etc/os-release` through each connected machine's existing Herdr connection (at most 20 per pass). This creates short-lived Herdr terminals; the helper attempts to remove completed terminals. An interruption or timeout may leave one behind. The probe uses `sh`, so OS discovery is currently limited to Unix-like targets; an unsupported or failed probe shows OS unknown. No independent SSH login is attempted.
- The local CPU name is read using Node's operating-system API and displayed locally. If unavailable, the local row falls back to the OS description. Serial numbers are not requested.
- A unique hostname match between the connected machine and an inspected container is stronger evidence than a port match, but **not cryptographic proof**: hostnames can be duplicated or spoofed. A port-only match is labelled separately and is discarded if observed hostnames disagree. Unmatched or ambiguous machines remain SSH. Only literal localhost, `127.0.0.1` and `[::1]` targets are considered for container matching. Metadata can be stale between refreshes.
- “Local endpoint” and “Remote endpoint” describe the SSH target string, **not** the guaranteed physical location of the machine; SSH aliases, proxies and tunnels can change where a connection ends. “This computer” is the machine running the helper.
- VM detection is not implemented. Docker/Podman failures are suppressed, so an unmatched machine may also mean discovery failed. The state is Herdr's report, not an independent health check.
- OS information, machine names, SSH targets and container metadata are passed between the Herdr mod and local helper. The commands above can communicate with configured daemons or Herdr machines; no telemetry is sent by the mod itself.

## Installation

Requires Herdr, Node.js 22+, and optionally Docker and/or Podman CLIs. Copy `mods/machines` into your Herdr mods directory. In a cloned layout, add a fixed-height block to the sidebar above the desired section:

```json
{
  "id": "machines",
  "type": "block",
  "size": { "px": 128 },
  "content": {
    "mod": "machines",
    "props": {
      "node": "/absolute/path/to/node",
      "helper": "/absolute/path/to/herdr-machines/src/machine-containers.cjs"
    }
  }
}
```

The block adjusts its height up to a maximum and scrolls the machine list. The local hostname is shown automatically; optionally set the `localName` prop to override its display name. Its Add machine link opens Herdr's existing picker. To avoid a duplicate Add machine link, optionally copy `mods/machines-footer` into the mods directory and replace the sidebar footer block's content with `{ "mod": "machines-footer" }` and its size with `{ "px": 41 }`. This settings-only replacement is maintained separately from Herdr's built-in footer and may not receive future footer enhancements automatically. Reload the layout with Herdr's `layout.switch` command. If helper paths are absent or invalid, the Herdr machine list still works but OS/container discovery is unavailable. Do not overwrite your existing layout; clone it first.

## Matching names in Spaces and Agents

The Machines mod publishes its current display names in Herdr shared state. To use those names in Spaces and Agents, run `node scripts/clone-sidebar.cjs` (optionally pass the Herdr home directory as an argument). The script creates `machines-spaces` and `machines-agents` from your installed built-ins, leaving the originals untouched. It copies their current per-mod state if the clones have no saved state, and refuses to overwrite existing clones or patch an unrecognized version. Check both clones with `herdr-app check`, then replace `spaces` and `agents` with `machines-spaces` and `machines-agents` in a cloned layout and switch to it. Keep the Machines block in that layout so its shared names stay current. Names change only in the UI; machine IDs and command targets are unchanged. Agents on this computer retain Herdr's usual unlabelled appearance.

These clones are snapshots of your installed Herdr version: they will not automatically receive updates to the built-in sidebar mods. To regenerate after an update, back up and remove the clone mod folders and rerun the script; existing clone state is retained separately. If the script rejects a newer version, it needs adapting before it can safely generate replacements. To revert, switch back to a layout using the original `spaces` and `agents` mods; their state remains separate.

## Icons

Linux, distribution and Apple icons are from [Simple Icons](https://simpleicons.org/), distributed under [CC0 1.0](https://github.com/simple-icons/simple-icons/blob/develop/LICENSE.md); brand names and marks belong to their respective owners. The Windows-style icon is original. Docker and Podman icons are supplied by Herdr. An OS icon is used when there is no specific distribution icon.

## Tests

Run `npm test` for credential-free matching and probe-parser tests, and `herdr-app check /path/to/mods/machines` for a Herdr load check. Live discovery depends on Herdr, the remote shell, and the configured container CLIs and daemons.
