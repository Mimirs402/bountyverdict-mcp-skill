import assert from "node:assert/strict";
import test from "node:test";

const endpoint = "https://bountyverdict-agent-production.mimirslab.workers.dev/mcp?source=agent-skills-marketplace";
const asset = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913";
const payTo = "0x4aa55988fa032fbbb8ddef496b0f194fec62d614";
const handoffExtension = "io.github.Mimirs402/bountyverdict/http-payment-handoff";
const legacyHandoffExtension = "io.github.cristianmoroaica/bountyverdict/http-payment-handoff";
const snapshot = {
  protocol_version: "2025-11-25",
  complete: true,
  tools: [{
    name: "lookup_task",
    inputSchema: {
      type: "object",
      properties: { task_id: { type: "string", minLength: 1 } },
      required: ["task_id"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }],
};
const contracts = new Map([
  ["check_github_bounty", {
    amount: "50000",
    displayPrice: "$0.05",
    serviceName: "BountyVerdict",
    required: ["issue_url"],
    arguments: { issue_url: "https://github.com/nodejs/node/issues/1" },
  }],
  ["rank_github_bounties", {
    amount: "400000",
    displayPrice: "$0.40",
    serviceName: "BountyVerdict Portfolio",
    required: ["issue_urls"],
    arguments: { issue_urls: ["https://github.com/nodejs/node/issues/1", "https://github.com/nodejs/node/issues/2"] },
  }],
  ["audit_agent_harness", {
    amount: "30000",
    displayPrice: "$0.03",
    serviceName: "HarnessVerdict",
    required: ["repo_url"],
    arguments: { repo_url: "https://github.com/nodejs/node" },
  }],
  ["diagnose_github_actions_run", {
    amount: "40000",
    displayPrice: "$0.04",
    serviceName: "RunVerdict",
    required: ["run_url"],
    arguments: { run_url: "https://github.com/nodejs/node/actions/runs/1" },
  }],
  ["classify_github_actions_flake", {
    amount: "70000",
    displayPrice: "$0.07",
    serviceName: "FlakeVerdict",
    required: ["run_url"],
    arguments: { run_url: "https://github.com/nodejs/node/actions/runs/1" },
  }],
  ["check_mcp_tool_drift", {
    amount: "20000",
    displayPrice: "$0.02",
    serviceName: "MCPDriftVerdict",
    openWorldHint: false,
    required: ["contract_version", "subject", "annotation_source_trust", "baseline", "current"],
    arguments: {
      contract_version: "mcp-drift/1",
      subject: { server_id: "public-smoke/example" },
      annotation_source_trust: "untrusted",
      baseline: snapshot,
      current: snapshot,
    },
  }],
]);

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

test("live remote exposes six strict read-only tools and all exact unsigned payment contracts", async () => {
  const initialized = await rpc(1, "initialize", {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "bountyverdict-owner-audit", version: "1.0.0" },
  });
  assert.equal(initialized.result.protocolVersion, "2025-11-25");

  const listed = await rpc(2, "tools/list");
  const liveTools = new Map(listed.result.tools.map((tool) => [tool.name, tool]));
  assert.deepEqual([...liveTools.keys()].sort(), [...contracts.keys()].sort());

  let id = 10;
  for (const [name, contract] of contracts) {
    const tool = liveTools.get(name);
    assert.ok(tool, name);
    assert.equal(tool.inputSchema.type, "object", name);
    assert.equal(tool.inputSchema.additionalProperties, false, name);
    assert.deepEqual(tool.inputSchema.required, contract.required, name);
    assert.equal(tool.annotations.readOnlyHint, true, name);
    assert.equal(tool.annotations.destructiveHint, false, name);
    assert.equal(tool.annotations.idempotentHint, true, name);
    assert.equal(tool.annotations.openWorldHint, contract.openWorldHint ?? true, name);
    assert.match(tool.description, /^First unsigned call with real input cannot charge/i, name);
    assert.match(tool.description, /Only an authorized signed retry costs/i, name);
    assert.ok(tool.description.includes(`${contract.displayPrice} USDC`), name);

    const preview = await rpc(id++, "tools/call", { name, arguments: contract.arguments });
    assert.equal(preview.result.isError, true, name);
    assert.equal(preview.result.structuredContent, undefined, name);
    const challenge = JSON.parse(preview.result.content[0].text);
    assert.equal(challenge.x402Version, 2, name);
    assert.equal(challenge.accepts.length, 1, name);
    const option = challenge.accepts[0];
    assert.deepEqual(Object.keys(option).sort(), ["amount", "asset", "extra", "maxTimeoutSeconds", "network", "payTo", "scheme"], name);
    assert.equal(option.scheme, "exact", name);
    assert.equal(option.network, "eip155:8453", name);
    assert.equal(option.amount, contract.amount, name);
    assert.equal(option.asset.toLowerCase(), asset, name);
    assert.equal(option.payTo.toLowerCase(), payTo, name);
    assert.equal(option.maxTimeoutSeconds, 300, name);
    assert.deepEqual(option.extra, { name: "USD Coin", version: "2" }, name);
    assert.equal(challenge.resource.url, `mcp://tool/${name}`, name);
    assert.equal(challenge.resource.mimeType, "application/json", name);
    assert.equal(challenge.resource.serviceName, contract.serviceName, name);
    assert.ok(challenge.resource.description.startsWith(tool.description), name);
    const handoff = challenge.extensions[handoffExtension];
    assert.deepEqual(challenge.extensions[legacyHandoffExtension], handoff, name);
    assert.equal(handoff.info.selection_preview.product, contract.serviceName, name);
    assert.equal(handoff.info.selection_preview.price, contract.displayPrice, name);
    assert.equal(handoff.info.selection_preview.currency, "USDC", name);
    assert.equal(handoff.info.selection_preview.unsigned_call_can_charge, false, name);
    assert.equal(typeof handoff.info.selection_preview.use_when, "string", name);
    assert.equal(typeof handoff.info.selection_preview.not_for, "string", name);
    assert.ok(Array.isArray(handoff.info.selection_preview.decision_returned), name);
    assert.equal(typeof handoff.info.selection_preview.why_pay, "string", name);
    assert.match(handoff.info.selection_preview.free_sample, /^https:\/\/bountyverdict-agent-production\.mimirslab\.workers\.dev\/api\//, name);
    assert.equal(JSON.stringify(handoff.info.selection_preview).includes("nodejs/node"), false, name);
  }

  const invalid = await rpc(id, "tools/call", {
    name: "check_github_bounty",
    arguments: { issue_url: "not-a-public-issue-url" },
  });
  assert.equal(invalid.result.isError, true);
  assert.doesNotMatch(invalid.result.content[0].text, /"accepts"|"x402Version"|http-payment-handoff/i);
});
