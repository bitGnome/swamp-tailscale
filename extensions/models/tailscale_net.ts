/**
 * Model `@bitgnome/tailscale/net` — parses `tailscale status --json` output and
 * writes one named resource per tailnet machine so downstream models and
 * workflows can look up hostnames, IPs, and online state via CEL expressions.
 *
 * Adapted from @keeb/tailscale/net (MIT). Only the inventory-sync model is kept;
 * the SSH-based install model is intentionally dropped in favour of installing
 * Tailscale via a workflow built on @swamp/ssh.
 *
 * @module
 */
import { z } from "npm:zod@4";

const MachineSchema = z.object({
  hostname: z.string(),
  dnsName: z.string(),
  tailscaleIp: z.string(),
  online: z.boolean(),
  os: z.string(),
  lastSeen: z.string(),
  timestamp: z.string(),
});

const SyncArgs = z.object({
  statusJson: z.string().describe(
    "Raw JSON output from `tailscale status --json`",
  ),
});

type SyncArguments = z.infer<typeof SyncArgs>;

interface SyncContext {
  writeResource: (
    specName: string,
    name: string,
    data: Record<string, unknown>,
  ) => Promise<{ name: string }>;
}

/** A single peer entry from `tailscale status --json`. */
interface TailscalePeer {
  HostName?: string;
  DNSName?: string;
  TailscaleIPs?: string[];
  Online?: boolean;
  OS?: string;
  LastSeen?: string;
}

/** Tailnet machine inventory model definition. */
export const model = {
  type: "@bitgnome/tailscale/net",
  version: "2026.06.19.1",
  resources: {
    "machine": {
      description: "Tailnet machine",
      schema: MachineSchema,
      lifetime: "infinite",
      garbageCollection: 10,
    },
  },
  methods: {
    sync: {
      description:
        "Parse tailscale status JSON and write a named resource per machine",
      arguments: SyncArgs,
      execute: async (
        args: SyncArguments,
        context: SyncContext,
      ): Promise<{ dataHandles: { name: string }[] }> => {
        const status = JSON.parse(args.statusJson) as {
          Self?: TailscalePeer;
          Peer?: Record<string, TailscalePeer>;
        };
        const now = new Date().toISOString();
        const handles: { name: string }[] = [];

        // Flatten Self + Peers into a single list.
        const peers: TailscalePeer[] = [];
        if (status.Self) {
          peers.push(status.Self);
        }
        if (status.Peer) {
          for (const peer of Object.values(status.Peer)) {
            peers.push(peer);
          }
        }

        for (const peer of peers) {
          const hostname = (peer.HostName || "").toLowerCase();
          if (!hostname) continue;

          // Use first segment of DNSName as resource key (unique in tailnet).
          const dnsName = peer.DNSName || "";
          const resourceName = dnsName.split(".")[0] || hostname;

          // First IPv4 address from TailscaleIPs.
          const ips = peer.TailscaleIPs || [];
          const ipv4 = ips.find((ip) => ip.includes(".")) || ips[0] || "";

          const data = {
            hostname,
            dnsName,
            tailscaleIp: ipv4,
            online: peer.Online === true,
            os: peer.OS || "",
            lastSeen: peer.LastSeen || "",
            timestamp: now,
          };

          console.log(
            `[sync]   ${resourceName} ip=${ipv4} online=${data.online}`,
          );
          const handle = await context.writeResource(
            "machine",
            resourceName,
            data,
          );
          handles.push(handle);
        }

        console.log(`[sync] Complete: ${handles.length} machines synced`);
        return { dataHandles: handles };
      },
    },
  },
};
