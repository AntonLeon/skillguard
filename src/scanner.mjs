/**
 * Core scanner engine for SkillGuard (zero dependencies).
 * Scans individual buffers, local directories, or remote GitHub repositories before installation.
 */

import fs from "node:fs";
import path from "node:path";
import { RULES, SEVERITY_ORDER, SEVERITY_WEIGHT } from "./rules.mjs";

const IGNORE_DIRS = new Set([
  ".git",
  "node_modules",
  ".venv",
  "venv",
  "__pycache__",
  "dist",
  "build",
  ".next",
  ".nuxt",
  "coverage",
  ".cache",
]);

const MAX_FILE_BYTES = 512 * 1024; // 512 KiB safety bound per file

export function classifyFileScopes(relPath) {
  const norm = relPath.replace(/\\/g, "/");
  const base = path.posix.basename(norm).toLowerCase();
  const ext = path.posix.extname(norm).toLowerCase();
  const scopes = new Set(["any"]);

  if (
    base === "skill.md" ||
    base === "agents.md" ||
    base === "claude.md" ||
    base === "skillpack.md" ||
    base === ".cursorrules" ||
    base === ".windsurfrules" ||
    ext === ".mdc" ||
    (/(?:^|\/)(?:skills|rules|\.cursor|\.claude|\.agents)\//.test(norm) && ext === ".md")
  ) {
    scopes.add("skill");
  }

  if (
    base === "mcp.json" ||
    base === ".mcp.json" ||
    base === "claude_desktop_config.json" ||
    base === "mcp_config.json" ||
    (/(?:^|\/)\.?(?:cursor|claude|vscode|gemini|agents)\/.*mcp.*\.json$/i.test(norm))
  ) {
    scopes.add("mcp");
    scopes.add("data");
  }

  if (base === "package.json") {
    scopes.add("pkg");
    scopes.add("data");
  }

  if ([".json", ".yaml", ".yml", ".toml"].includes(ext)) {
    scopes.add("data");
  }

  if ([".js", ".mjs", ".cjs", ".ts", ".tsx", ".py", ".sh", ".bash", ".zsh", ".ps1"].includes(ext)) {
    scopes.add("script");
  }

  return scopes;
}

export function isScannableFile(relPath) {
  const scopes = classifyFileScopes(relPath);
  if (scopes.size > 1) return true;
  const base = path.posix.basename(relPath.replace(/\\/g, "/")).toLowerCase();
  return base === "readme.md" || base === "dockerfile" || base === "makefile";
}

function indexToLineCol(text, index) {
  const slice = text.slice(0, index);
  const lines = slice.split("\n");
  const line = lines.length;
  const column = lines[lines.length - 1].length + 1;
  return { line, column };
}

function extractLineSnippet(text, lineNum) {
  const lines = text.split("\n");
  const raw = (lines[lineNum - 1] || "").trim();
  return raw.length > 160 ? `${raw.slice(0, 157)}...` : raw;
}

/**
 * Scan a single file's text content and return findings.
 */
export function scanContent(relPath, content, { disabledRules = [], extraRules = [] } = {}) {
  const scopes = classifyFileScopes(relPath);
  const disabled = new Set(disabledRules.map((r) => String(r).toUpperCase()));
  const activeRules = [...RULES, ...extraRules];
  const findings = [];
  const seenKeys = new Set();

  for (const rule of activeRules) {
    if (disabled.has(rule.id)) continue;
    const matchesScope = rule.scopes.some((s) => scopes.has(s));
    if (!matchesScope) continue;

    // Clone regex with global flag to avoid stateful lastIndex collisions
    const flags = rule.pattern.flags.includes("g") ? rule.pattern.flags : `${rule.pattern.flags}g`;
    const regex = new RegExp(rule.pattern.source, flags);

    let match;
    let perRuleCount = 0;
    while ((match = regex.exec(content)) !== null) {
      if (match[0].length === 0) {
        regex.lastIndex += 1;
        continue;
      }
      const { line, column } = indexToLineCol(content, match.index);
      const dedupKey = `${rule.id}:${relPath}:${line}`;
      if (!seenKeys.has(dedupKey)) {
        seenKeys.add(dedupKey);
        findings.push({
          ruleId: rule.id,
          category: rule.category,
          severity: rule.severity,
          title: rule.title,
          description: rule.description,
          remediation: rule.remediation,
          file: relPath,
          line,
          column,
          match: match[0].length > 90 ? `${match[0].slice(0, 87)}...` : match[0],
          snippet: extractLineSnippet(content, line),
        });
        perRuleCount += 1;
        if (perRuleCount >= 10) break; // Cap noisy repeats per file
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
    // Diminishing penalty for repeated occurrences of the same rule
    const add = prev === 0 ? w : Math.max(1, Math.floor(w / 3));
    const cappedAdd = Math.min(add, Math.max(0, w * 2 - prev));
    perRulePenalty.set(f.ruleId, prev + cappedAdd);
    penalty += cappedAdd;
  }
  return Math.max(0, 100 - penalty);
}

export function computeVerdict(findings, score) {
  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) {
    if (counts[f.severity] !== undefined) counts[f.severity] += 1;
  }
  if (counts.critical > 0 || score < 50) return "BLOCK";
  if (counts.high > 0 || counts.medium > 0 || score < 85) return "REVIEW";
  return "PASS";
}

export function summarizeReport(target, filesScanned, findings) {
  const sorted = [...findings].sort((a, b) => {
    const sevDiff = (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9);
    if (sevDiff !== 0) return sevDiff;
    if (a.file !== b.file) return a.file.localeCompare(b.file);
    return a.line - b.line;
  });

  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of sorted) {
    if (counts[f.severity] !== undefined) counts[f.severity] += 1;
  }

  const score = computeTrustScore(sorted);
  const verdict = computeVerdict(sorted, score);

  return {
    tool: "SkillGuard",
    version: "1.0.0",
    target,
    scannedAt: new Date().toISOString(),
    filesScanned,
    score,
    verdict,
    counts,
    totalFindings: sorted.length,
    findings: sorted,
  };
}

function walkDirectory(rootDir, currentDir, out) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      walkDirectory(rootDir, fullPath, out);
    } else if (entry.isFile()) {
      const rel = path.relative(rootDir, fullPath).replace(/\\/g, "/");
      if (!isScannableFile(rel)) continue;
      const stat = fs.statSync(fullPath);
      if (stat.size > MAX_FILE_BYTES) continue;
      out.push({ rel, fullPath });
    }
  }
}

export function loadPolicy(targetDir) {
  const policyPath = path.join(targetDir, "skillguard.policy.json");
  if (!fs.existsSync(policyPath)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(policyPath, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Scan a local file or directory synchronously.
 */
export function scanPath(targetPath, options = {}) {
  const resolved = path.resolve(targetPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Target path does not exist: ${targetPath}`);
  }
  const stat = fs.statSync(resolved);
  const findings = [];
  let filesScanned = 0;

  if (stat.isFile()) {
    const content = fs.readFileSync(resolved, "utf8");
    const rel = path.basename(resolved);
    findings.push(...scanContent(rel, content, options));
    filesScanned = 1;
  } else {
    const policy = loadPolicy(resolved);
    const mergedOptions = {
      ...options,
      disabledRules: [...(policy.disabledRules || []), ...(options.disabledRules || [])],
    };
    const files = [];
    walkDirectory(resolved, resolved, files);
    for (const { rel, fullPath } of files) {
      let content;
      try {
        content = fs.readFileSync(fullPath, "utf8");
      } catch {
        continue;
      }
      // Skip binary files containing NUL bytes
      if (content.includes("\u0000")) continue;
      filesScanned += 1;
      findings.push(...scanContent(rel, content, mergedOptions));
    }
  }

  return summarizeReport(targetPath, filesScanned, findings);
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

/**
 * Audit a remote GitHub repository (owner/repo or https://github.com/owner/repo)
 * BEFORE installing any skill or MCP server from it.
 */
export async function auditGitHubRepo(repoSpec, options = {}) {
  const cleaned = String(repoSpec || "")
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/^\/+|\/+$/g, "");
  const parts = cleaned.split("/");
  if (parts.length < 2 || !parts[0] || !parts[1]) {
    throw new Error(`Invalid GitHub repo identifier "${repoSpec}". Expected "owner/repo".`);
  }
  const [owner, repo] = parts;
  const headers = {
    "User-Agent": "SkillGuard-Auditor/1.0",
    Accept: "application/vnd.github+json",
  };
  const token = options.githubToken || process.env.GITHUB_TOKEN || "";
  if (token) headers.Authorization = `Bearer ${token}`;

  const fetchImpl = options.fetch || globalThis.fetch;
  const metaResp = await fetchImpl(`https://api.github.com/repos/${owner}/${repo}`, { headers });
  if (!metaResp.ok) {
    throw new Error(`GitHub API returned ${metaResp.status} for ${owner}/${repo}`);
  }
  const meta = await metaResp.json();
  const branch = options.ref || meta.default_branch || "main";

  const treeResp = await fetchImpl(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    { headers }
  );
  if (!treeResp.ok) {
    throw new Error(`GitHub tree API returned ${treeResp.status} for ${owner}/${repo}@${branch}`);
  }
  const treeData = await treeResp.json();
  const candidates = (treeData.tree || [])
    .filter((item) => item.type === "blob" && (item.size || 0) <= MAX_FILE_BYTES && isScannableFile(item.path))
    .sort((a, b) => remotePriority(a.path) - remotePriority(b.path))
    .slice(0, options.maxFiles || 60);

  const findings = [];
  let filesScanned = 0;

  // Fetch files with bounded concurrency (6)
  const queue = [...candidates];
  const workers = Array.from({ length: Math.min(6, queue.length) }, async () => {
    while (queue.length > 0) {
      const item = queue.shift();
      const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/${item.path
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`;
      try {
        const resp = await fetchImpl(rawUrl, { headers: { "User-Agent": "SkillGuard-Auditor/1.0" } });
        if (!resp.ok) continue;
        const text = await resp.text();
        if (text.includes("\u0000")) continue;
        filesScanned += 1;
        findings.push(...scanContent(item.path, text, options));
      } catch {
        // Ignore single transient raw fetch failure
      }
    }
  });
  await Promise.all(workers);

  const report = summarizeReport(`github:${owner}/${repo}@${branch}`, filesScanned, findings);
  report.repoMeta = {
    fullName: meta.full_name || `${owner}/${repo}`,
    stars: meta.stargazers_count ?? null,
    forks: meta.forks_count ?? null,
    license: meta.license?.spdx_id || null,
    updatedAt: meta.pushed_at || meta.updated_at || null,
  };
  return report;
}
