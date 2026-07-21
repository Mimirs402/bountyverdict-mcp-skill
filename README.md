# BountyVerdict MCP skill

This repository is a marketplace-specific Agent Skill adapter for the canonical [BountyVerdict](https://github.com/cristianmoroaica/bountyverdict) MCP server. It gives compatible agents one task-first router for six paid, read-only decisions: GitHub bounty claimability and ranking, repository `AGENTS.md` readiness, GitHub Actions or CI failure root-cause diagnosis, flaky workflow retry, and MCP `tools/list` schema-drift or breaking-change checks. It is not a second server or a new product.

After AgentSkills.in indexes the repository, install its marketplace entry:

```bash
npx agent-skills-cli install @cristianmoroaica/route-github-agent-decisions
```

Or install the same skill directly from its canonical GitHub repository:

```bash
npx skills add cristianmoroaica/bountyverdict-mcp-skill --skill route-github-agent-decisions
```

The skill contains no credentials. Using a paid tool requires a compatible x402 wallet, a valid public input, and authorization for the exact displayed Base USDC price. A valid unsigned call is only a free, non-settling payment preview.

- [Canonical documentation](https://cristianmoroaica.github.io/bountyverdict/)
- [Privacy policy](https://github.com/cristianmoroaica/bountyverdict/blob/main/PRIVACY.md)
- [Support](https://github.com/cristianmoroaica/bountyverdict/issues)
- [Private security reports](https://github.com/cristianmoroaica/bountyverdict/security/advisories/new)

MIT licensed. BountyVerdict remains the canonical implementation and support boundary.
