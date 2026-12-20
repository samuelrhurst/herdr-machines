# herdr-machines

An experimental Herdr sidebar mod listing configured SSH machines and their Herdr connection states. It can suggest Docker or Podman containers for localhost SSH targets, including the container name and image (hover for details).

## Limitations

- Container matches are **hints**, not proof: published ports and container hostnames can be misleading when proxies or tunnels are involved. Ambiguous matches remain labelled SSH.
- Only literal `localhost`, `127.0.0.1` and `[::1]` SSH targets are considered for container matching; SSH aliases are not resolved. Only running containers and ports published to container port 22 are considered.
- VM detection is **not implemented**. VM and other unrecognized targets are shown as SSH; additional provider-specific discovery would be needed.
- The state comes from Herdr (`hc machine ls`), not from an independent reachability test. Temporary machines are omitted.
- The discovery helper runs `docker ps` and `podman ps` read-only every 15 seconds while the window is visible. Docker and Podman CLI configuration determines which daemon is queried; it may be remote. No SSH connections are initiated by this mod. The helper suppresses unavailable-runtime errors, so an SSH label can also mean discovery failed. Machine names, targets and container metadata remain local to the Herdr process and helper.

## Installation

Requires Herdr, Node.js 22+, and optionally Docker and/or Podman CLIs. Copy `mods/machines` into your Herdr mods directory. In a cloned layout, add a fixed-height block to the sidebar above the desired section:

```json
{
  "id": "machines",
  "type": "block",
  "size": { "px": 88 },
  "content": {
    "mod": "machines",
    "props": {
      "node": "/absolute/path/to/node",
      "helper": "/absolute/path/to/herdr-machines/src/machine-containers.cjs"
    }
  }
}
```

The block adjusts its height up to a maximum and scrolls the machine list. Reload the layout with Herdr's `layout.switch` command. If the helper paths are absent or invalid, the machine list still works but container discovery is unavailable. Do not overwrite your existing layout; clone it first.

## Tests

Run `npm test` for the credential-free matching tests and `herdr-app check /path/to/mods/machines` for a Herdr load check. Real container discovery depends on the local CLI and daemon setup.
