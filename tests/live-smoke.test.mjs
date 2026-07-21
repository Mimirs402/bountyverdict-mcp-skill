import assert from "node:assert/strict";
import test from "node:test";

const endpoint = "https://bountyverdict-agent-production.mimirslab.workers.dev/mcp?source=agent-skills-marketplace";
const expectedTools = [
  "audit_agent_harness",
  "check_github_bounty",
  "check_mcp_tool_drift",
  "classify_github_actions_flake",
  "diagnose_github_actions_run",
  "rank_github_bounties",
];

async function rpc(id, method, params = {}) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Accept": "application/json, text/event-stream",
      "Content-Type": "application/json",
      "MCP-Protocol-Version": "2025-11-25",
      "User-Agent": "bountyverdict-owner-audit/1.0",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    signal: AbortSignal.timeout(20_000),
  });
  const text = await response.text();
  assert.equal(response.status, 200, `${method}: ${response.status} ${text}`);
  return JSON.parse(text);
}

test("live remote exposes exactly six tools and a non-settling challenge", async () => {
  const initialized = await rpc(1, "initialize", {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "bountyverdict-owner-audit", version: "1.0.0" },
  });
  assert.equal(initialized.result.protocolVersion, "2025-11-25");

  const listed = await rpc(2, "tools/list");
  assert.deepEqual(listed.result.tools.map(({ name }) => name).sort(), expectedTools);

  const invalid = await rpc(3, "tools/call", {
    name: "check_github_bounty",
    arguments: { issue_url: "not-a-public-issue-url" },
  });
  assert.equal(invalid.result.isError, true);
  assert.doesNotMatch(invalid.result.content[0].text, /"accepts"|"x402Version"|http-payment-handoff/i);

  const preview = await rpc(4, "tools/call", {
    name: "check_github_bounty",
    arguments: { issue_url: "https://github.com/nodejs/node/issues/1" },
  });
  assert.equal(preview.result.isError, true);
  const challenge = JSON.parse(preview.result.content[0].text);
  assert.equal(challenge.x402Version, 2);
  assert.equal(challenge.accepts.length, 1);
  assert.equal(challenge.accepts[0].network, "eip155:8453");
  assert.equal(challenge.accepts[0].amount, "50000");
  assert.equal(challenge.accepts[0].asset.toLowerCase(), "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913");
});
