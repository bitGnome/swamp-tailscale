# @bitgnome/tailscale

[Swamp](https://github.com/swamp-club/swamp) extension for Tailscale: join hosts
to a tailnet over SSH, and sync tailnet machine inventory.

## Workflows

### `setup-tailscale`

Install Tailscale on the hosts of an existing
[`@swamp/ssh`](https://github.com/swamp-club/swamp-extensions) fleet and join
them to the tailnet. Idempotent — re-run after rebuilding a host. The auth key is
read via `vault.get` and forwarded over the SSH env (`AcceptEnv TS_AUTHKEY`), so
it never lands in argv or swamp's persisted run data.

**Prerequisites in the consuming repo:**

- an `@swamp/ssh` model instance (your fleet), and
- a vault named `tailscale-secrets` holding the key `TS_AUTHKEY`.

| Input       | Required | Default | Description                                       |
| ----------- | -------- | ------- | ------------------------------------------------- |
| `sshModel`  | yes      | —       | Name of the `@swamp/ssh` instance to enroll       |
| `hostname`  | yes      | —       | Name the node registers as in the tailnet         |
| `hosts`     | no       | `all`   | `@swamp/ssh` host selector (`all`, `tag:prod`, …) |
| `enableSsh` | no       | `false` | Enable Tailscale SSH on the node                  |

```bash
# One-time: store the auth key (never pass it as a plain --input)
echo "tskey-auth-xxxx" | swamp vault put tailscale-secrets TS_AUTHKEY

swamp workflow run setup-tailscale \
  --input sshModel=my-fleet \
  --input hostname=web-1
```

> The node-install path targets Debian/Ubuntu (apt + the official
> `tailscale.com/install.sh`).

## Models

### `tailscale/net`

Parse `tailscale status --json` into one resource per tailnet machine so
downstream models and workflows can look up hostnames, IPs, and online state via
CEL expressions.

| Method | Description                                                  |
| ------ | ------------------------------------------------------------ |
| `sync` | Parse tailscale status JSON and write a resource per machine |

Each `machine` resource carries `hostname`, `dnsName`, `tailscaleIp`, `online`,
`os`, `lastSeen`, and `timestamp`.

## Install

```bash
swamp extension pull @bitgnome/tailscale
```

## Usage

Create a model instance, then sync from any host that can see the tailnet:

```bash
swamp model create @bitgnome/tailscale/net tailnet

swamp model method run tailnet sync \
  --input statusJson="$(tailscale status --json)"
```

Look up a node's tailnet IP by name with CEL:

```
data.latest("tailnet", "fastapi").attributes.tailscaleIp
```

## Notes

`sync` parses JSON only — it does not run `tailscale` itself. Feed it the output
of `tailscale status --json` from a host already on the tailnet (your laptop, or
a fleet host over `@swamp/ssh`). Installing and joining nodes is out of scope;
use a workflow built on [`@swamp/ssh`](https://github.com/swamp-club/swamp-extensions)
for that.

## Credits

The `net` model is adapted from [`@keeb/tailscale`](https://github.com/keeb/swamp-tailscale)
(MIT).

## License

MIT — see [LICENSE](./LICENSE.txt).
