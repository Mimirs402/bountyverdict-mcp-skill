import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

const endpoint = "https://bountyverdict-agent-production.mimirslab.workers.dev/mcp?source=agent-skills-marketplace";
const asset = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913";
const payTo = "0x4aa55988fa032fbbb8ddef496b0f194fec62d614";
const handoffExtension = "io.github.Mimirs402/bountyverdict/http-payment-handoff";
const legacyHandoffExtension = "io.github.cristianmoroaica/bountyverdict/http-payment-handoff";
const freeSelector = "choose_github_agent_decision";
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

function assertExactRequest(payment, contract, name) {
  assert.equal(payment.protocol, "x402 v2", name);
  assert.equal(payment.network, "Base", name);
  assert.equal(payment.asset, "USDC", name);
  assert.equal(payment.max_amount_atomic, contract.amount, name);
  assert.equal(payment.exact_request.method, "POST", name);
  assert.deepEqual(payment.exact_request.body, contract.arguments, name);
  const bodyHash = `sha256:${createHash("sha256").update(JSON.stringify(contract.arguments)).digest("hex")}`;
  assert.equal(payment.exact_request.normalized_body_sha256, bodyHash, name);
  const requestUrl = new URL(payment.exact_request.url);
  assert.equal(requestUrl.origin, "https://bountyverdict-agent-production.mimirslab.workers.dev", name);
  assert.equal(requestUrl.search, "", name);
  assert.equal(payment.authorization_scope, "resource_url_not_post_body", name);
  assert.equal(payment.agentic_wallet.executable, "npx", name);
  assert.ok(Array.isArray(payment.agentic_wallet.argv), name);
  assert.equal(payment.agentic_wallet.execute_as_argument_vector, true, name);
  assert.equal(payment.agentic_wallet.do_not_join_into_shell_string, true, name);
  assert.equal(payment.retry_semantics.reuse_exact_method_url_and_body, true, name);
  assert.equal(payment.retry_semantics.payment_header, "Payment-Signature", name);
  assert.equal(payment.retry_semantics.expected_success_status, 200, name);
  assert.equal(payment.retry_semantics.never_raise_max_amount_without_new_authorization, true, name);
  return requestUrl;
}

function assertHandoff(challenge, contract, name) {
  const handoff = challenge.extensions[handoffExtension];
  assert.deepEqual(challenge.extensions[legacyHandoffExtension], handoff, name);
  assert.deepEqual(handoff.info.direct_mcp, {
    automatic_payment_requires: "@x402/mcp",
    payment_meta_key: "x402/payment",
  }, name);
  assert.ok(["1", "2"].includes(handoff.info.version), name);
  assert.equal(handoff.schema.properties.version.const, handoff.info.version, name);
  const requestUrl = assertExactRequest(handoff.info.payment, contract, name);

  if (handoff.info.version === "1") {
    assert.deepEqual(handoff.info.wallet_mcp, {
      capability: "make_x402_request",
      use_exact_request: true,
    }, name);
  } else {
    assert.equal(handoff.info.payment.charge_state, "unsigned_not_charged", name);
    assert.equal(handoff.info.payment.retry_semantics.transport, "rest_http", name);
    assert.deepEqual(handoff.info.payment.coinbase_wallet_mcp, handoff.info.wallet_mcp, name);
    assert.equal(handoff.info.wallet_mcp.tool_name, "make_http_request_with_x402", name);
    assert.equal(handoff.info.wallet_mcp.execution_kind, "equivalent_rest_request", name);
    assert.deepEqual(handoff.info.wallet_mcp.arguments, {
      baseURL: requestUrl.origin,
      path: requestUrl.pathname,
      method: "POST",
      body: contract.arguments,
      maxAmountPerRequest: Number(contract.amount),
      preferredNetwork: "base",
    }, name);
  }
  return handoff;
}

test("live remote exposes the optional free selector plus exactly six paid tools and both supported handoff contracts", async () => {
  const initialized = await rpc(1, "initialize", {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "bountyverdict-owner-audit", version: "1.0.0" },
  });
  assert.equal(initialized.result.protocolVersion, "2025-11-25");

  const listed = await rpc(2, "tools/list");
  const liveTools = new Map(listed.result.tools.map((tool) => [tool.name, tool]));
  const expectedNames = [...contracts.keys(), ...(liveTools.has(freeSelector) ? [freeSelector] : [])].sort();
  assert.deepEqual([...liveTools.keys()].sort(), expectedNames);

  let id = 10;
  if (liveTools.has(freeSelector)) {
    const selector = liveTools.get(freeSelector);
    assert.deepEqual(selector.inputSchema.properties.task.enum, [
      "one_bounty",
      "bounty_portfolio",
      "repository_agent_instructions",
      "github_actions_root_cause",
      "github_actions_retry_decision",
      "mcp_tools_change",
    ]);
    assert.equal(selector.annotations.readOnlyHint, true);
    assert.equal(selector.annotations.destructiveHint, false);
    assert.equal(selector.annotations.idempotentHint, true);
    assert.equal(selector.annotations.openWorldHint, false);
    const first = await rpc(id++, "tools/call", { name: freeSelector, arguments: { task: "one_bounty" } });
    const second = await rpc(id++, "tools/call", { name: freeSelector, arguments: { task: "one_bounty" } });
    assert.deepEqual(first.result.structuredContent, second.result.structuredContent);
    assert.equal(first.result.structuredContent.selector_call_payment_required, false);
    assert.equal(first.result.structuredContent.next_call.tool_name, "check_github_bounty");
    assert.equal(first.result.structuredContent.next_call.payment_required, true);
    assert.doesNotMatch(JSON.stringify(first), /"accepts"|"x402Version"|http-payment-handoff/i);
  }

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
    assert.equal(typeof tool.description, "string", name);
    assert.ok(tool.description.length > 40, name);
    assert.match(tool.description, /\?/, name);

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
    const handoff = assertHandoff(challenge, contract, name);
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
