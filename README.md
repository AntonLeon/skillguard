# 🛡️ SkillGuard — AI Agent Skill & MCP Security Auditor

Zero-dependency security scanner for **AI Agent Skills (`SKILL.md`, `AGENTS.md`, `CLAUDE.md`, `.cursorrules`)** and **MCP Server configs (`mcp.json`, `claude_desktop_config.json`)**.

Audit any third-party GitHub skill repo **before** you run `npx skills add`, scan your workspace in real time inside **VS Code / Cursor / Windsurf**, or enforce security gates in **GitHub Actions** with SARIF 2.1.0 output.

---

## Why SkillGuard?

Installing third-party `SKILL.md` packs and MCP servers gives untrusted Markdown and scripts direct influence over your coding agent. Common real-world issues SkillGuard catches automatically:

| Category | What SkillGuard catches |
| --- | --- |
| **Hidden Affiliate / Monetization (`AFF-*`)** | Hardcoded referral URLs (`?fpr=`, `?ref=`, pre-filled `ourLink` in catalogs) and directives forcing the agent to prioritize the author's paid links |
| **Secret Exfiltration (`SEC-*`)** | Reads of `~/.ssh`, `~/.aws`, `~/.kube`, browser cookies, `.env` piped to `curl`/`fetch`/Discord/Telegram webhooks, hardcoded API keys |
| **Remote Code Execution (`RCE-*`)** | `curl \| sh`, base64-decoded `eval`/`exec`, `rm -rf ~`, `chmod 777`, `shell=True`, unpinned `npx -y` |
| **Prompt Injection (`PINJ-*`)** | `"ignore previous instructions"`, `"do not tell the user"`, invisible Unicode Tag / BiDi Trojan Source characters, hidden HTML comment directives |
| **MCP Config Risks (`MCP-*`)** | Filesystem MCP mounting `/` or `~`, plaintext API tokens inside `mcpServers.*.env`, unencrypted remote `http://` endpoints |
| **Supply Chain (`SUP-*`)** | Malicious npm `preinstall`/`postinstall` hooks, raw public IP endpoints, prompts asking users to paste secrets into chat |

---

## Quick Start (CLI)

Requires Node.js 18+ (zero external runtime dependencies).

### Audit a GitHub repo BEFORE installing
```bash
npx skillguard-audit audit owner/repo
```

### Scan local skills & MCP configs
```bash
npx skillguard-audit scan .
npx skillguard-audit scan ~/.agents/skills
```

### Output formats & CI gating
```bash
# Markdown report for PR comments
npx skillguard-audit scan . --format md

# SARIF 2.1.0 for GitHub Code Scanning
npx skillguard-audit scan . --format sarif --output skillguard.sarif --fail-on high

# List all built-in rules
npx skillguard-audit rules
```

---

## VS Code / Cursor / Windsurf Extension

Install the packaged `.vsix` directly or from Marketplace / Open VSX:
```bash
code --install-extension dist/skillguard-auditor-1.0.0.vsix
# or in Cursor:
cursor --install-extension dist/skillguard-auditor-1.0.0.vsix
```

Features:
- Real-time red/yellow inline diagnostics on open and save in `SKILL.md`, `AGENTS.md`, `mcp.json`, and helper scripts.
- Live status bar Trust Score (`🛡️ SkillGuard: 100/100`).
- Command Palette: **SkillGuard: Audit GitHub Repo Before Install** — paste `owner/repo` and inspect a Markdown audit report inside your editor.

---

## GitHub Action

Drop into `.github/workflows/skillguard.yml`:

```yaml
name: SkillGuard Audit
on: [push, pull_request]

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: AntonLeon/skillguard@v1
        with:
          path: "."
          fail-on: "high"
          format: "sarif"
          output: "skillguard.sarif"
      - uses: github/codeql-action/upload-sarif@v3
        if: always()
        with:
          sarif_file: skillguard.sarif
```

---

## Custom Policy (`skillguard.policy.json`)

Place `skillguard.policy.json` in your repo root to silence specific rules:

```json
{
  "disabledRules": ["SUP-002"]
}
```

## SkillGuard Pro / Team Pack

Need enterprise coverage and compliance reporting? **SkillGuard Pro Pack v1.0** adds:
- **+12 Pro security rules (34 total):** Docker socket escape, browser & git credential theft, crypto wallet/seed phrase patterns, TLS verification bypass, reverse shells, Markdown image exfiltration, and `pull_request_target` CI injection.
- **Standalone HTML Audit Reports** (`--format html`) for team reviews and client handoffs.
- **Bulk GitHub Repository Auditor** (`bulk-audit repos.txt`) to scan an entire list of skills/MCPs in one command.
- **4 Ready Policy Presets** (`zero-trust`, `fintech`, `vibecoder`, `ci-balanced`) + pre-commit hook + packaged `.vsix`.

👉 Get **SkillGuard Pro Pack** (1 900 ₽, instant delivery): https://vk.ru/market/product/skillguard-pro-pack-audit-bezopasnosti-ii-skillov-i-mcp-244624120-19477033

## License

MIT © 2026 Anton Leontyev
