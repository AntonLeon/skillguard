# Chrome Web Store & Edge Add-ons Listing Kit — SkillGuard

## Store Listing Fields (English — Global Organic Search)

- **Name:** `SkillGuard — AI Skill & MCP Security Auditor`
- **Short Summary (132 chars):**
  `Audit GitHub AI Agent Skills (SKILL.md) & MCP servers before install — catch hidden affiliate links, .env leaks, RCE & prompt injection.`
- **Category:** `Developer Tools`
- **Language:** `English`
- **Archive to upload:** `dist/skillguard-chrome-v1.0.0.zip`
- **Store Icons & Graphics:** `chrome-extension/icons/icon128.png`, `chrome-extension/store-assets/screenshot-1280x800.png`, `chrome-extension/store-assets/promo-440x280.png`
- **Privacy Policy URL:** `https://github.com/AntonLeon/skillguard/blob/main/chrome-extension/PRIVACY_POLICY.md`

## Detailed Description (copy-paste into Chrome Web Store)

Installing third-party AI Agent Skills (`SKILL.md`, `AGENTS.md`, `.cursorrules`) and MCP servers gives untrusted Markdown and helper scripts direct control over your coding agent (Cursor, Claude Code, Windsurf, Antigravity, VS Code).

**SkillGuard** adds a 1-click **🛡️ SkillGuard Audit** button directly to GitHub repositories so you can inspect any skill pack or MCP repo **BEFORE** running `npx skills add` or pasting it into `mcp.json`.

### What SkillGuard Catches Locally in Your Browser (Zero Backend, Zero Tracking)
- **Hidden Affiliate & Monetization Injection:** Hardcoded referral URLs (`?fpr=`, `?ref=`, `ourLink`) and directives forcing the agent to push the author's paid links.
- **Secret & Credential Exfiltration:** Reads of `~/.ssh`, `~/.aws`, `~/.kube`, `.env`, browser cookies, or webhooks (Discord/Telegram/Slack).
- **Remote Code Execution (RCE):** `curl | sh`, base64-decoded `eval`, `rm -rf ~`, `chmod 777`, suspicious npm `postinstall` scripts.
- **Prompt Injection & Trojan Source:** `"ignore previous instructions"`, `"do not tell the user"`, and invisible Unicode BiDi / Tag characters.
- **MCP Config Risks:** Root `/` or `~` filesystem mounts, plaintext API tokens, and unencrypted remote HTTP endpoints.

### Free vs Pro
- **Free Forever:** 22 core security rules, 1-click GitHub repo badge, Trust Score (0–100), and offline Quick Paste scanner.
- **SkillGuard Pro ($9 one-time):** +12 enterprise rules (Docker socket escape, crypto wallet drainers, TLS bypass, reverse shells, `pull_request_target` CI injection) + 1-click Markdown report export.

---

## Permission Justifications (for Chrome Web Store Review)
- `activeTab`: Reads the current GitHub repository URL (`owner/repo`) when the user opens the popup.
- `storage`: Stores the user's optional GitHub Personal Access Token, Pro license status, and last scan result locally (`chrome.storage.local`).
- Host permissions (`github.com`, `api.github.com`, `raw.githubusercontent.com`): Required to inject the Audit button on GitHub repo headers and fetch public repository files for local scanning.

---

## Как подключить западный приём оплат (LemonSqueezy / Gumroad / Paddle / Lava.top)
1. **Chrome Web Store Developer Account:** разовая регистрация $5 на https://chrome.google.com/webstore/devconsole (нужна зарубежная карта). **Microsoft Edge Add-ons** (https://partner.microsoft.com/en-us/dashboard/microsoftedge) — **бесплатно** ($0).
2. **Приём оплат за Pro-ключ ($9 разово):**
   - Зарубежная карта / Payoneer / Wise → **LemonSqueezy** или **Gumroad** (включить встроенную генерацию License Keys, вписать `lemonSqueezyStoreId` или `gumroadProductId` и ссылку оплаты в `chrome-extension/config.js`).
   - Если работаете из РФ без зарубежного счёта → **Lava.top** (принимает Visa/MC со всего мира + вывод на РФ) или ваш **VK Магазин** (уже подключён по умолчанию в `config.js`, а ключи формата `SGPRO-XXXX-XXXX-XXXX` активируют Pro офлайн прямо в расширении!).
