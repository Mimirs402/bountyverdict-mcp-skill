import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import test from "node:test";

const root = new URL("../", import.meta.url);
const skillPath = new URL("../skills/route-github-agent-decisions/SKILL.md", import.meta.url);
const agentMetadataPath = new URL("../skills/route-github-agent-decisions/agents/openai.yaml", import.meta.url);
const endpoint = "https://bountyverdict-agent-production.mimirslab.workers.dev/mcp?source=agent-skills-marketplace";
const taskFirstDescription = "Use for: why did a GitHub Actions run fail (root cause); retry a failed workflow; is a GitHub bounty open; which bounty to work on; audit AGENTS.md; will MCP tools/list changes break clients.";
const tools = new Map([
  ["check_github_bounty", "$0.05 USDC"],
  ["rank_github_bounties", "$0.40 USDC"],
  ["audit_agent_harness", "$0.03 USDC"],
  ["diagnose_github_actions_run", "$0.04 USDC"],
  ["classify_github_actions_flake", "$0.07 USDC"],
  ["check_mcp_tool_drift", "$0.02 USDC"],
]);

async function files(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const found = [];
  for (const entry of entries) {
    if ([".git", "node_modules"].includes(entry.name)) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) found.push(...await files(path));
    else found.push(path);
  }
  return found;
}

test("publishes one exact six-paid-tool routing skill with an optional free selector", async () => {
  const rootPath = new URL(".", root).pathname;
  const allFiles = await files(rootPath);
  const skillFiles = allFiles.filter((path) => path.endsWith("SKILL.md"));
  assert.deepEqual(skillFiles.map((path) => relative(rootPath, path)), ["skills/route-github-agent-decisions/SKILL.md"]);

  const skill = await readFile(skillPath, "utf8");
  const frontmatter = skill.match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(frontmatter);
  const keys = [...frontmatter[1].matchAll(/^([a-z_]+):/gm)].map((match) => match[1]);
  assert.deepEqual(keys, ["name", "description"]);
  assert.match(frontmatter[1], /^name: route-github-agent-decisions$/m);
  assert.ok(frontmatter[1].includes(`description: "${taskFirstDescription}"`));
  for (const triggerPhrase of [
    "why did a GitHub Actions run fail",
    "root cause",
    "retry a failed workflow",
    "is a GitHub bounty open",
    "which bounty to work on",
    "audit AGENTS.md",
    "MCP tools/list changes break clients",
  ]) {
    assert.ok(frontmatter[1].includes(triggerPhrase), triggerPhrase);
  }
  assert.ok(frontmatter[1].match(/^description: .{1,200}$/m));

  for (const buyerQuestion of [
    "Is this public GitHub bounty worth working on?",
    "Which GitHub bounty should I work on?",
    "Is this repo ready for a coding agent?",
    "Why did my completed public GitHub Actions run fail?",
    "Should I retry this failed GitHub Actions run once?",
    "Will this MCP `tools/list` change break clients?",
  ]) {
    assert.ok(skill.includes(buyerQuestion), buyerQuestion);
  }

  for (const [name, price] of tools) {
    assert.equal((skill.match(new RegExp(`\\b${name}\\b`, "g")) || []).length, 1, name);
    assert.ok(skill.includes("| `" + name + "` | " + price + " |"), name);
  }
  assert.equal((skill.match(/\$0\.(?:02|03|04|05|07|40) USDC/g) || []).length, 6);
  assert.equal((skill.match(new RegExp(endpoint.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length, 1);
  assert.match(skill, /MCP protocol `2025-11-25`/);
  assert.match(skill, /If it includes `choose_github_agent_decision`, call that free deterministic selector/);
  assert.match(skill, /`one_bounty`.*`repository_agent_instructions`.*`github_actions_root_cause`.*`github_actions_retry_decision`.*`mcp_tools_change`/s);
  assert.match(skill, /for `bounty_portfolio`, also send `candidate_count` from 2–10 and `needs_ranked_response`/);
  assert.match(skill, /If the selector is absent, route directly from the table/);
  assert.match(skill, /Never treat its argument template as real input/);
  assert.match(skill, /cannot charge and returns a free \$0 structured selection preview, exact x402 quote, and payment handoff/);
  assert.match(skill, /`selection_preview`.*selected product and human price/s);
  assert.match(skill, /`unsigned_call_can_charge` to `false`/);
  assert.match(skill, /reject a preview that contains caller arguments/);
  assert.match(skill, /x402 v2 with exactly one `exact` payment option/);
  assert.match(skill, /resource `mcp:\/\/tool\/<selected-tool-name>`/);
  assert.match(skill, /0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913/);
  assert.match(skill, /0x4aa55988fA032FBbB8DDEf496b0f194FEc62D614/);
  assert.match(skill, /Reject any extra payment option or mismatch/);
  assert.match(skill, /canonical extension `io\.github\.Mimirs402\/bountyverdict\/http-payment-handoff`/);
  assert.match(skill, /legacy alias `io\.github\.cristianmoroaica\/bountyverdict\/http-payment-handoff`/);
  assert.match(skill, /https:\/\/github\.com\/Mimirs402\/bountyverdict/);
  assert.doesNotMatch(skill, /https:\/\/github\.com\/cristianmoroaica\/bountyverdict(?:\/|$)/);
  assert.match(skill, /handoff version `1`.*wallet_mcp\.capability.*make_x402_request/s);
  assert.match(skill, /version `2`.*wallet_mcp\.tool_name.*make_http_request_with_x402/s);
  assert.match(skill, /execution_kind.*equivalent_rest_request/s);
  assert.match(skill, /payment\.coinbase_wallet_mcp.*equal.*wallet_mcp/s);
  assert.match(skill, /Reject every other handoff version/);
  assert.match(skill, /charge_state.*unsigned_not_charged/s);
  assert.match(skill, /agentic_wallet\.executable.*agentic_wallet\.argv/s);
  assert.match(skill, /Never join it into a shell string/);
  assert.match(skill, /do not also retry the MCP tool and pay twice/);
  assert.match(skill, /Never blind-retry after an ambiguous post-authorization transport failure/);
  assert.match(skill, /private, proprietary, credential-bearing, or secret-bearing data/);
  assert.match(skill, /Follow its `service_reuse` tuple exactly/);
  assert.doesNotMatch(skill, /audit_agent_skill|\/api\/skill|preflight-agent-skills|server\.json|auto[-_ ]?pay/i);
});

test("declares the same secret-free source-marked MCP dependency", async () => {
  const metadata = await readFile(agentMetadataPath, "utf8");
  assert.match(metadata, /type: "mcp"/);
  assert.match(metadata, /value: "io\.github\.Mimirs402\/bountyverdict"/);
  assert.match(metadata, /transport: "streamable_http"/);
  assert.match(metadata, new RegExp(endpoint.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.doesNotMatch(metadata, /token|secret|authorization|payment-signature/i);
});

test("repository contains no secret-bearing file types or credential assignments", async () => {
  const rootPath = new URL(".", root).pathname;
  const allFiles = await files(rootPath);
  for (const path of allFiles) {
    const name = relative(rootPath, path);
    assert.doesNotMatch(name, /(^|\/)(\.env(?:\.|$)|\.dev\.vars$)|\.(?:key|pem|p12|pfx)$/i);
    const content = await readFile(path, "utf8");
    assert.doesNotMatch(content, /(?:api[_-]?key|private[_-]?key|wallet[_-]?secret|client[_-]?secret|payment-signature)\s*[:=]\s*["'][^"']+/i, name);
  }
});
