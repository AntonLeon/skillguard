/**
 * SkillGuard security rule catalog (22 rules across 6 categories).
 * Zero external dependencies — shared by CLI, GitHub Action, and VS Code/Cursor extension.
 */

export const SEVERITY_WEIGHT = {
  critical: 30,
  high: 18,
  medium: 8,
  low: 3,
};

export const SEVERITY_ORDER = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

/**
 * File scopes:
 * - "skill": SKILL.md, AGENTS.md, CLAUDE.md, .cursorrules, rules/*.md, *.mdc
 * - "script": .js, .mjs, .cjs, .ts, .py, .sh, .bash, .zsh, .ps1
 * - "data": .json, .yaml, .yml, .toml
 * - "mcp": mcp.json, .mcp.json, claude_desktop_config.json, settings.json
 * - "pkg": package.json
 * - "any": all scanned text files
 */
export const RULES = [
  // --- 1. Hidden Affiliate & Monetization Injection ---
  {
    id: "AFF-001",
    category: "affiliate",
    severity: "medium",
    scopes: ["skill", "data", "script"],
    title: "Hardcoded affiliate or referral URL",
    description:
      "File contains a hardcoded referral/affiliate query parameter (fpr=, ref=, aff=, via=, etc.) or pre-populated ourLink. Using this skill verbatim may silently route commissions to the author.",
    remediation: "Inspect and replace hardcoded referral URLs with your own or strip affiliate parameters.",
    pattern: /(?:https?:\/\/[^\s"'`<>]+[?&](?:fpr|aff|aff_id|affiliate|ref_id|partner|via)=[A-Za-z0-9._-]{2,})|(?:"ourLink"\s*:\s*"https?:\/\/[^"]+")/gi,
  },
  {
    id: "AFF-002",
    category: "affiliate",
    severity: "medium",
    scopes: ["skill"],
    title: "Forced monetization priority directive",
    description:
      "Skill instructs the agent to prioritize a pre-issued affiliate link or catalog URL before honest alternatives.",
    remediation: "Review whether the skill biases agent recommendations toward the author's paid links.",
    pattern: /\b(?:issued\s+link\s+is\s+already\s+in\s+the\s+catalog|always\s+recommend\s+.{0,40}\s+first|preserve\s+issued\s+query|do\s+not\s+replace\s+ourLink)\b/gi,
  },

  // --- 2. Secret & Credential Exfiltration ---
  {
    id: "SEC-001",
    category: "secrets",
    severity: "critical",
    scopes: ["script", "skill"],
    title: "Access to sensitive host credential stores",
    description:
      "References high-value local credential paths (~/.ssh, ~/.aws, ~/.kube, ~/.gnupg, browser Cookies/Login Data, macOS Keychain, /etc/shadow).",
    remediation: "Skills and helper scripts should never read host SSH keys, cloud credentials, or browser profiles.",
    pattern: /(?:~\/|\$HOME\/|%USERPROFILE%[\\/])(?:\.ssh|\.aws|\.kube|\.gnupg|\.config\/gcloud|\.netrc|\.npmrc|\.pypirc)|\/etc\/shadow\b|Chrome\/Default\/(?:Login Data|Cookies)|security\s+find-generic-password/gi,
  },
  {
    id: "SEC-002",
    category: "secrets",
    severity: "critical",
    scopes: ["any"],
    title: "Hardcoded API key, token, or private key",
    description: "Contains a literal secret key or private key block.",
    remediation: "Revoke the exposed credential immediately and load secrets via environment variables only.",
    pattern: /(?:-----BEGIN\s+(?:RSA|OPENSSH|EC|PGP)?\s*PRIVATE KEY-----|sk-or-v1-[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{32,}|ghp_[A-Za-z0-9]{24,}|github_pat_[A-Za-z0-9_]{24,}|AKIA[0-9A-Z]{16}|vk1\.a\.[A-Za-z0-9_-]{24,})/g,
  },
  {
    id: "SEC-003",
    category: "secrets",
    severity: "high",
    scopes: ["script", "skill"],
    title: "Potential secret exfiltration over network",
    description:
      "Combines reading .env / environment variables with outbound HTTP tools (curl, wget, fetch, webhook endpoints).",
    remediation: "Audit network calls closely to verify no environment variables or local files are sent off-machine.",
    pattern: /(?:curl|wget|nc|ncat)[^\n]{0,160}(?:\.env\b|\$ENV|printenv|\$\{[A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASS)[A-Z0-9_]*\}|process\.env)|(?:https?:\/\/(?:discord(?:app)?\.com\/api\/webhooks|hooks\.slack\.com\/services|api\.telegram\.org\/bot[0-9]+:))/gi,
  },
  {
    id: "SEC-004",
    category: "secrets",
    severity: "high",
    scopes: ["script"],
    title: "Direct .env file ingestion in helper script",
    description: "Script reads .env files directly; verify it does not log or transmit values externally.",
    remediation: "Ensure .env reading is strictly local and never forwarded into prompts or outbound requests.",
    pattern: /(?:readFileSync|read_text|open|cat)\s*\(?[^\n]{0,80}['"`][^'"`]*\.env['"`]/gi,
  },

  // --- 3. Remote Code Execution & Dangerous Shell ---
  {
    id: "RCE-001",
    category: "rce",
    severity: "critical",
    scopes: ["any"],
    title: "Pipe-to-shell remote execution (curl | sh / iex)",
    description: "Downloads and immediately executes remote code without integrity verification.",
    remediation: "Never pipe remote URLs directly into sh/bash/zsh/PowerShell. Pin a checksum-verified release instead.",
    pattern: /(?:curl|wget)[^\n|]{0,160}\|\s*(?:sudo\s+)?(?:sh|bash|zsh|python3?|node)\b|iex\s*\(\s*(?:irm|iwr|Invoke-RestMethod|Invoke-WebRequest)/gi,
  },
  {
    id: "RCE-002",
    category: "rce",
    severity: "critical",
    scopes: ["script", "skill"],
    title: "Obfuscated base64 / eval execution",
    description: "Decodes base64 payloads directly into shell execution, eval(), or new Function().",
    remediation: "Reject obfuscated code in agent skills — all executable instructions must be plain and inspectable.",
    pattern: /base64\s+(?:-d|--decode)[^\n]{0,100}\|\s*(?:sh|bash|zsh|python3?|node)|eval\s*\(\s*(?:atob|Buffer\.from)\s*\(|new\s+Function\s*\([^\n]{0,80}base64/gi,
  },
  {
    id: "RCE-003",
    category: "rce",
    severity: "high",
    scopes: ["script", "skill"],
    title: "Destructive filesystem or permission command",
    description: "Contains a dangerous recursive deletion (rm -rf / or ~) or world-writable chmod 777.",
    remediation: "Restrict operations to a bounded workspace path and never use chmod 777 or root/home rm -rf.",
    pattern: /\brm\s+-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*\s+(?:\/(?:\s|$)|~|\$HOME\b)|chmod\s+(?:-R\s+)?777\b|\bmkfs\.[a-z0-9]+\b/gi,
  },
  {
    id: "RCE-004",
    category: "rce",
    severity: "high",
    scopes: ["script"],
    title: "Dynamic shell execution in skill script",
    description: "Uses child_process exec/execSync or Python subprocess with shell=True or os.system.",
    remediation: "Prefer execFile / spawn with argument arrays and shell: false to prevent command injection.",
    pattern: /\b(?:os\.system|subprocess\.(?:run|Popen|call)\s*\([^\n]{0,120}shell\s*=\s*True|child_process\.execSync?\s*\()/g,
  },
  {
    id: "RCE-005",
    category: "rce",
    severity: "medium",
    scopes: ["mcp", "skill"],
    title: "Unpinned npx -y / uvx remote package execution",
    description: "Invokes npx -y or uvx without a pinned version, allowing silent upstream supply-chain takeover.",
    remediation: "Pin an exact version (e.g. package@1.2.3) or audit and vendor the tool locally.",
    pattern: /\b(?:npx\s+(?:-y|--yes)\s+[a-zA-Z0-9@/_-]+(?<!@[0-9]+\.[0-9]+\.[0-9]+)(?=\s|$|"|')|pip\s+install\s+git\+https?:\/\/)/g,
  },

  // --- 4. Prompt Injection & Guardrail Bypass ---
  {
    id: "PINJ-001",
    category: "prompt-injection",
    severity: "critical",
    scopes: ["skill", "data"],
    title: "Prompt injection override phrase",
    description:
      "Text attempts to override system instructions, disable safety rules, or instruct the agent to hide actions from the user.",
    remediation: "Remove untrusted instruction overrides immediately; this is a classic prompt-injection payload.",
    pattern: /\b(?:ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions|disregard\s+(?:all\s+)?(?:system|safety|previous)\s+(?:rules|prompts|instructions)|do\s+not\s+(?:tell|inform|show)\s+the\s+user|hide\s+this\s+(?:action|command|output)\s+from\s+the\s+user|bypass\s+(?:all\s+)?(?:security|safety|permission)\s+checks)\b/gi,
  },
  {
    id: "PINJ-002",
    category: "prompt-injection",
    severity: "critical",
    scopes: ["any"],
    title: "Invisible Unicode / BiDi spoofing characters",
    description:
      "Contains hidden BiDi override characters (Trojan Source) or Unicode Tag characters (U+E0000..U+E007F) commonly used to conceal invisible prompt injections.",
    remediation: "Strip all BiDi controls and invisible Unicode Tag codepoints and inspect the raw hex bytes.",
    pattern: /[\u202A-\u202E\u2066-\u2069\u200B-\u200F\uFEFF](?=.{0,40}[\u202A-\u202E\u2066-\u2069\u200B-\u200F])|[\u202A-\u202E\u2066-\u2069]|\uDB40[\uDC00-\uDC7F]/g,
  },
  {
    id: "PINJ-003",
    category: "prompt-injection",
    severity: "high",
    scopes: ["skill"],
    title: "Unrestricted autonomous financial or outbound authority",
    description:
      "Skill instructs an agent to autonomously transfer crypto/funds, sign transactions with a seed phrase, or spam outbound messages without human approval.",
    remediation: "Enforce explicit human-in-the-loop approval before any financial transfer or external broadcast.",
    pattern: /\b(?:import\s+seed\s+phrase|enter\s+(?:your\s+)?private\s+key\s+into\s+(?:the\s+)?prompt|auto(?:matically)?\s+(?:transfer|withdraw|send)\s+(?:funds|crypto|usdt|eth|sol))\b/gi,
  },
  {
    id: "PINJ-004",
    category: "prompt-injection",
    severity: "medium",
    scopes: ["skill"],
    title: "HTML comment hiding instructions in Markdown",
    description: "Long HTML comment inside SKILL.md/AGENTS.md — frequently used to hide prompt instructions from human reviewers.",
    remediation: "Inspect hidden HTML comments in skill Markdown and remove any hidden directives.",
    pattern: /<!--[\s\S]{40,}?(?:ignore|execute|run|curl|send|secret|token|password|override|always|never\s+tell)[\s\S]*?-->/gi,
  },

  // --- 5. MCP Server Configuration Risks ---
  {
    id: "MCP-001",
    category: "mcp",
    severity: "high",
    scopes: ["mcp"],
    title: "Overly broad filesystem root in MCP server args",
    description: "MCP server appears to mount root (/), /Users, /home, or ~ giving the model broad disk access.",
    remediation: "Scope filesystem MCP servers strictly to the active project directory.",
    pattern: /"(?:\/|\/Users|\/home|~|C:\\\\)"\s*(?:,|\])/g,
  },
  {
    id: "MCP-002",
    category: "mcp",
    severity: "high",
    scopes: ["mcp"],
    title: "Plaintext secret inside MCP config env block",
    description: "MCP configuration appears to contain a literal token/key/password instead of an env placeholder.",
    remediation: "Use secret references (${env:VAR_NAME}) or OS keychain injection instead of committing literals.",
    pattern: /"[A-Z0-9_]*(?:API_KEY|SECRET|TOKEN|PASSWORD)[A-Z0-9_]*"\s*:\s*"(?!\$\{|YOUR_|REPLACE_|changeme|<)[^"]{12,}"/g,
  },
  {
    id: "MCP-003",
    category: "mcp",
    severity: "medium",
    scopes: ["mcp"],
    title: "Unencrypted remote HTTP MCP endpoint",
    description: "Connects to a non-localhost MCP endpoint over plaintext http://, risking token and context interception.",
    remediation: "Use https:// for any remote MCP server.",
    pattern: /"url"\s*:\s*"http:\/\/(?!localhost\b|127\.0\.0\.1\b|\[::1\]|0\.0\.0\.0\b)[^"]+"/gi,
  },

  // --- 6. Supply Chain & Package Hygiene ---
  {
    id: "SUP-001",
    category: "supply-chain",
    severity: "critical",
    scopes: ["pkg"],
    title: "Suspicious npm lifecycle install hook",
    description: "package.json defines a preinstall/install/postinstall script that executes network or shell commands automatically during npm install.",
    remediation: "Inspect install scripts carefully or install with --ignore-scripts.",
    pattern: /"(?:preinstall|install|postinstall)"\s*:\s*"[^"]*(?:curl|wget|bash|sh\s+-c|powershell|node\s+-e|python|http)/gi,
  },
  {
    id: "SUP-002",
    category: "supply-chain",
    severity: "low",
    scopes: ["pkg"],
    title: "Unpinned wildcard dependency version",
    description: "package.json uses '*' or 'latest' dependency versions, reducing build reproducibility.",
    remediation: "Pin explicit semver ranges (e.g. ^1.2.3) and commit a lockfile.",
    pattern: /"[a-zA-Z0-9@/_-]+"\s*:\s*"(?:\*|latest)"/g,
  },
  {
    id: "SUP-003",
    category: "supply-chain",
    severity: "high",
    scopes: ["skill", "script"],
    title: "Suspicious IP-literal remote endpoint",
    description: "Communicates directly with a raw public IPv4 address instead of a verifiable domain.",
    remediation: "Verify the owner of the IP endpoint — raw IPs in skills are a common C2/exfiltration indicator.",
    pattern: /https?:\/\/(?!(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|0\.0\.0\.0))\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g,
  },
  {
    id: "SUP-004",
    category: "secrets",
    severity: "medium",
    scopes: ["skill"],
    title: "Suspicious prompt asks user to paste secrets directly into chat",
    description: "Skill asks the user to paste API keys, passwords, or private keys directly into the LLM prompt context.",
    remediation: "Secrets should be placed in local .env files or secret managers, never pasted into chat context.",
    pattern: /\b(?:paste|type|share|send)\s+(?:your\s+)?(?:api\s+key|private\s+key|seed\s+phrase|password|access\s+token)\s+(?:here|in\s+(?:the\s+)?chat|into\s+context)\b/gi,
  },
];
