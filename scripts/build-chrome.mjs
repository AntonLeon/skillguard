#!/usr/bin/env node
/**
 * Builds browser-safe scanner bundle (`chrome-extension/scanner-browser.js`)
 * and packages `dist/skillguard-chrome-v1.0.0.zip` ready for Chrome Web Store & Edge Add-ons.
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");
const CHROME_DIR = path.join(ROOT, "chrome-extension");
const DIST_DIR = path.join(ROOT, "dist");

function stripImports(code) {
  return code.replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "");
}

function buildBrowserBundle() {
  const rules = stripImports(fs.readFileSync(path.join(ROOT, "src/rules.mjs"), "utf8"));
  const proRulesPath = path.join(ROOT, "pro-pack/pro-rules.mjs");
  const proRules = fs.existsSync(proRulesPath)
    ? stripImports(fs.readFileSync(proRulesPath, "utf8"))
    : "export const PRO_RULES = [];";
  const formatters = stripImports(fs.readFileSync(path.join(ROOT, "src/formatters.mjs"), "utf8"));

  // Pure browser ESM scanner (no node:fs / node:path)
  const browserCore = `
const MAX_FILE_BYTES = 512 * 1024;

function posixBasename(p) {
  const parts = String(p || "").replace(/\\\\/g, "/").split("/");
  return parts[parts.length - 1] || "";
}
function posixExtname(p) {
  const base = posixBasename(p);
  const idx = base.lastIndexOf(".");
  return idx > 0 ? base.slice(idx) : "";
}

export function classifyFileScopes(relPath) {
  const norm = String(relPath || "").replace(/\\\\/g, "/");
  const base = posixBasename(norm).toLowerCase();
  const ext = posixExtname(norm).toLowerCase();
  const scopes = new Set(["any"]);

  if (
    base === "skill.md" || base === "agents.md" || base === "claude.md" ||
    base === "skillpack.md" || base === ".cursorrules" || base === ".windsurfrules" ||
    ext === ".mdc" ||
    (/(?:^|\\/)(?:skills|rules|\\.cursor|\\.claude|\\.agents)\\//.test(norm) && ext === ".md")
  ) scopes.add("skill");

  if (
    base === "mcp.json" || base === ".mcp.json" || base === "claude_desktop_config.json" ||
    base === "mcp_config.json" ||
    (/(?:^|\\/)\\.?(?:cursor|claude|vscode|gemini|agents)\\/.*mcp.*\\.json$/i.test(norm))
  ) { scopes.add("mcp"); scopes.add("data"); }

  if (base === "package.json") { scopes.add("pkg"); scopes.add("data"); }
  if ([".json", ".yaml", ".yml", ".toml"].includes(ext)) scopes.add("data");
  if ([".js", ".mjs", ".cjs", ".ts", ".tsx", ".py", ".sh", ".bash", ".zsh", ".ps1"].includes(ext)) scopes.add("script");
  return scopes;
}

export function isScannableFile(relPath) {
  const scopes = classifyFileScopes(relPath);
  if (scopes.size > 1) return true;
  const base = posixBasename(relPath).toLowerCase();
  return base === "readme.md" || base === "dockerfile" || base === "makefile";
}

function remotePriority(filePath) {
  const scopes = classifyFileScopes(filePath);
  if (scopes.has("skill")) return 0;
  if (scopes.has("mcp")) return 1;
  if (scopes.has("pkg")) return 2;
  if (scopes.has("script")) return 3;
  if (scopes.has("data") && !filePath.startsWith("docs/")) return 4;
  return 5;
}

function indexToLineCol(text, index) {
  const lines = text.slice(0, index).split("\\n");
  return { line: lines.length, column: lines[lines.length - 1].length + 1 };
}

function extractLineSnippet(text, lineNum) {
  const raw = (text.split("\\n")[lineNum - 1] || "").trim();
  return raw.length > 160 ? raw.slice(0, 157) + "..." : raw;
}

export function scanContent(relPath, content, { disabledRules = [], extraRules = [] } = {}) {
  const scopes = classifyFileScopes(relPath);
  const disabled = new Set(disabledRules.map((r) => String(r).toUpperCase()));
  const activeRules = [...RULES, ...extraRules];
  const findings = [];
  const seenKeys = new Set();

  for (const rule of activeRules) {
    if (disabled.has(rule.id)) continue;
    if (!rule.scopes.some((s) => scopes.has(s))) continue;
    const flags = rule.pattern.flags.includes("g") ? rule.pattern.flags : rule.pattern.flags + "g";
    const regex = new RegExp(rule.pattern.source, flags);
    let match;
    let perRuleCount = 0;
    while ((match = regex.exec(content)) !== null) {
      if (match[0].length === 0) { regex.lastIndex += 1; continue; }
      const { line, column } = indexToLineCol(content, match.index);
      const dedupKey = \`\${rule.id}:\${relPath}:\${line}\`;
      if (!seenKeys.has(dedupKey)) {
        seenKeys.add(dedupKey);
        findings.push({
          ruleId: rule.id, category: rule.category, severity: rule.severity,
          title: rule.title, description: rule.description, remediation: rule.remediation,
          file: relPath, line, column,
          match: match[0].length > 90 ? match[0].slice(0, 87) + "..." : match[0],
          snippet: extractLineSnippet(content, line),
        });
        perRuleCount += 1;
        if (perRuleCount >= 10) break;
      }
    }
  }
  return findings;
}

export function computeTrustScore(findings) {
  let penalty = 0;
  const perRulePenalty = new Map();
  for (const f of findings) {
    const w = SEVERITY_WEIGHT[f.severity] ?? 5;
    const prev = perRulePenalty.get(f.ruleId) || 0;
    const add = prev === 0 ? w : Math.max(1, Math.floor(w / 3));
    const cappedAdd = Math.min(add, Math.max(0, w * 2 - prev));
    perRulePenalty.set(f.ruleId, prev + cappedAdd);
    penalty += cappedAdd;
  }
  return Math.max(0, 100 - penalty);
}

export function computeVerdict(findings, score) {
  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) if (counts[f.severity] !== undefined) counts[f.severity] += 1;
  if (counts.critical > 0 || score < 50) return "BLOCK";
  if (counts.high > 0 || counts.medium > 0 || score < 85) return "REVIEW";
  return "PASS";
}

export function summarizeReport(target, filesScanned, findings) {
  const sorted = [...findings].sort((a, b) => {
    const sevDiff = (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9);
    if (sevDiff !== 0) return sevDiff;
    return a.file !== b.file ? a.file.localeCompare(b.file) : a.line - b.line;
  });
  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of sorted) if (counts[f.severity] !== undefined) counts[f.severity] += 1;
  const score = computeTrustScore(sorted);
  return {
    tool: "SkillGuard", version: "1.0.0", target, scannedAt: new Date().toISOString(),
    filesScanned, score, verdict: computeVerdict(sorted, score), counts,
    totalFindings: sorted.length, findings: sorted,
  };
}

export async function auditGitHubRepo(repoSpec, options = {}) {
  const cleaned = String(repoSpec || "").trim()
    .replace(/^https?:\\/\\/github\\.com\\//i, "").replace(/\\.git$/i, "").replace(/^\\/+|\\/+$/g, "");
  const parts = cleaned.split("/");
  if (parts.length < 2 || !parts[0] || !parts[1]) throw new Error(\`Invalid repo "\${repoSpec}". Use owner/repo.\`);
  const [owner, repo] = parts;
  const headers = { Accept: "application/vnd.github+json" };
  if (options.githubToken) headers.Authorization = \`Bearer \${options.githubToken}\`;
  const fetchImpl = options.fetch || globalThis.fetch;

  const metaResp = await fetchImpl(\`https://api.github.com/repos/\${owner}/\${repo}\`, { headers });
  if (!metaResp.ok) throw new Error(\`GitHub API returned \${metaResp.status} for \${owner}/\${repo}\`);
  const meta = await metaResp.json();
  const branch = options.ref || meta.default_branch || "main";

  const treeResp = await fetchImpl(
    \`https://api.github.com/repos/\${owner}/\${repo}/git/trees/\${encodeURIComponent(branch)}?recursive=1\`,
    { headers }
  );
  if (!treeResp.ok) throw new Error(\`GitHub tree API returned \${treeResp.status}\`);
  const treeData = await treeResp.json();
  const candidates = (treeData.tree || [])
    .filter((i) => i.type === "blob" && (i.size || 0) <= MAX_FILE_BYTES && isScannableFile(i.path))
    .sort((a, b) => remotePriority(a.path) - remotePriority(b.path))
    .slice(0, options.maxFiles || 50);

  const findings = [];
  let filesScanned = 0;
  const queue = [...candidates];
  const workers = Array.from({ length: Math.min(6, queue.length) }, async () => {
    while (queue.length > 0) {
      const item = queue.shift();
      const rawUrl = \`https://raw.githubusercontent.com/\${owner}/\${repo}/\${encodeURIComponent(branch)}/\${item.path.split("/").map(encodeURIComponent).join("/")}\`;
      try {
        const resp = await fetchImpl(rawUrl);
        if (!resp.ok) continue;
        const text = await resp.text();
        if (text.includes("\\u0000")) continue;
        filesScanned += 1;
        findings.push(...scanContent(item.path, text, options));
      } catch {}
    }
  });
  await Promise.all(workers);
  return summarizeReport(\`github:\${owner}/\${repo}@\${branch}\`, filesScanned, findings);
}
`;

  const out = `// Auto-generated browser ESM bundle — do not edit directly.\n${rules}\n${proRules}\n${browserCore}\n${formatters}\n`;
  const bundlePath = path.join(CHROME_DIR, "scanner-browser.js");
  fs.writeFileSync(bundlePath, out, "utf8");
  return bundlePath;
}

function buildZip() {
  fs.mkdirSync(DIST_DIR, { recursive: true });
  const zipPath = path.join(DIST_DIR, "skillguard-chrome-v1.0.0.zip");
  const firefoxZipPath = path.join(DIST_DIR, "skillguard-firefox-v1.0.0.zip");
  const py = `
import json, zipfile, pathlib, sys
chrome_dir = pathlib.Path(sys.argv[1])
out_chrome = pathlib.Path(sys.argv[2])
out_firefox = pathlib.Path(sys.argv[3])
files = [
    "manifest.json", "config.js", "background.js", "content-github.js",
    "popup.html", "popup.js", "scanner-browser.js",
    "icons/icon16.png", "icons/icon32.png", "icons/icon48.png", "icons/icon128.png",
]
with zipfile.ZipFile(out_chrome, "w", compression=zipfile.ZIP_DEFLATED) as zf:
    for rel in files:
        p = chrome_dir / rel
        if not p.exists():
            raise FileNotFoundError(f"Missing required extension file: {p}")
        zf.write(p, rel)
print(f"CHROME/EDGE ZIP BUILT: {out_chrome} ({out_chrome.stat().st_size} bytes, {len(files)} files)")

# Firefox AMO Manifest V3 package (adds browser_specific_settings.gecko + background.scripts)
mf = json.loads((chrome_dir / "manifest.json").read_text(encoding="utf-8"))
mf["browser_specific_settings"] = {
    "gecko": {
        "id": "skillguard@antonleon.github.io",
        "strict_min_version": "121.0"
    }
}
mf["background"] = {"scripts": ["background.js"], "type": "module"}
with zipfile.ZipFile(out_firefox, "w", compression=zipfile.ZIP_DEFLATED) as zf:
    for rel in files:
        if rel == "manifest.json":
            zf.writestr("manifest.json", json.dumps(mf, indent=2) + "\\n")
        else:
            zf.write(chrome_dir / rel, rel)
print(f"FIREFOX AMO ZIP BUILT: {out_firefox} ({out_firefox.stat().st_size} bytes, {len(files)} files)")
`;
  execFileSync("python3", ["-c", py, CHROME_DIR, zipPath, firefoxZipPath], { stdio: "inherit" });
  return zipPath;
}

buildBrowserBundle();
buildZip();
