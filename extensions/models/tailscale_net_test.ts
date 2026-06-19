/**
 * Unit tests for `@bitgnome/tailscale/net`.
 *
 * @module
 */
import { assertEquals } from "jsr:@std/assert@1";
import { createModelTestContext } from "jsr:@swamp-club/swamp-testing";
import { model } from "./tailscale_net.ts";

// deno-lint-ignore no-explicit-any
function run(context: unknown, statusJson: string): Promise<any> {
  // The model's execute only reads context.writeResource; the full test
  // MethodContext structurally satisfies that narrower shape.
  // deno-lint-ignore no-explicit-any
  return model.methods.sync.execute({ statusJson }, context as any);
}

const SAMPLE = JSON.stringify({
  Self: {
    HostName: "Laptop",
    DNSName: "laptop.tailnet.ts.net.",
    TailscaleIPs: ["fd7a:115c:a1e0::1", "100.64.0.1"],
    Online: true,
    OS: "macOS",
    LastSeen: "2026-06-19T00:00:00Z",
  },
  Peer: {
    "key-abc": {
      HostName: "fastapi",
      DNSName: "fastapi.tailnet.ts.net.",
      TailscaleIPs: ["100.64.0.2"],
      Online: false,
      OS: "linux",
      LastSeen: "2026-06-18T00:00:00Z",
    },
  },
});

Deno.test("sync writes one resource per machine (Self + Peers)", async () => {
  const { context, getWrittenResources } = createModelTestContext({
    methodName: "sync",
  });

  await run(context, SAMPLE);

  const written = getWrittenResources();
  assertEquals(written.length, 2);
  assertEquals(written.map((w) => w.specName), ["machine", "machine"]);
  // Resource key is the first DNSName segment.
  assertEquals(written.map((w) => w.name).sort(), ["fastapi", "laptop"]);
});

Deno.test("sync prefers the IPv4 address and lowercases the hostname", async () => {
  const { context, getWrittenResources } = createModelTestContext({
    methodName: "sync",
  });

  await run(context, SAMPLE);

  const laptop = getWrittenResources().find((w) => w.name === "laptop")!;
  assertEquals(laptop.data.tailscaleIp, "100.64.0.1"); // not the fd7a:: v6
  assertEquals(laptop.data.hostname, "laptop"); // lowercased from "Laptop"
  assertEquals(laptop.data.online, true);
  assertEquals(laptop.data.os, "macOS");
});

Deno.test("sync skips peers with no hostname", async () => {
  const { context, getWrittenResources } = createModelTestContext({
    methodName: "sync",
  });

  await run(
    context,
    JSON.stringify({
      Self: { HostName: "", DNSName: "", TailscaleIPs: ["100.64.0.9"] },
      Peer: {
        "k": {
          HostName: "node1",
          DNSName: "node1.tailnet.ts.net.",
          TailscaleIPs: ["100.64.0.10"],
        },
      },
    }),
  );

  const written = getWrittenResources();
  assertEquals(written.length, 1);
  assertEquals(written[0].name, "node1");
});

Deno.test("sync handles status with no peers", async () => {
  const { context, getWrittenResources } = createModelTestContext({
    methodName: "sync",
  });

  await run(context, JSON.stringify({}));

  assertEquals(getWrittenResources().length, 0);
});
