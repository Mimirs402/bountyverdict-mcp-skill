# Repository instructions

- Treat this repository as a distribution adapter for the canonical BountyVerdict MCP server, never as a second server or additional product.
- Keep exactly one `SKILL.md`, containing exactly the six paid MCP tools and their canonical prices. Do not expose the separate skill-security product.
- Never add wallet credentials, payment signatures, API keys, private inputs, or secrets.
- Never authorize a payment in tests. Live smoke tests must be unsigned and use `User-Agent: bountyverdict-owner-audit/1.0`.
- Preserve the exact source-marked MCP URL and fail closed if the canonical tool or payment contract drifts.
