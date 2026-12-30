#!/usr/bin/env node
/**
 * SkillGuard CLI — Security & Trust Auditor for AI Agent Skills & MCP Servers.
 *
 * Usage:
 *   skillguard scan [path] [--format text|json|md|sarif] [--fail-on critical|high|medium|low] [--output file]
 *   skillguard audit <owner/repo|url> [--ref branch] [--format text|json|md|sarif] [--fail-on ...]
 *   skillguard rules
 */

import fs from "node:fs";
import path from "node:path";
import {
  RULES,
  SEVERITY_ORDER,
  auditGitHubRepo,
  formatMarkdown,
  formatSarif,
  formatTerminal,
  scanPath,
} from "../src/index.mjs";

function printHelp() {
  console.log(`
🛡️  SkillGuard v1.0.0 — Security Auditor for AI Agent Skills (SKILL.md) & MCP Configs

Commands:
  skillguard scan [path]          Scan a local directory or file (default: current directory)
  skillguard audit <owner/repo>   Audit a GitHub repo BEFORE installing a skill or MCP server
  skillguard rules                List all built-in security rules

Options:
  --format <fmt>      Output format: text (default), json, md, sarif
  --fail-on <sev>     Exit code 1 if findings >= severity: critical, high (default), medium, low, none
  --output <path>     Write report to file instead of stdout
  --ref <branch>      GitHub branch/tag for "audit" command
  --disable <ids>     Comma-separated rule IDs to ignore (e.g. AFF-001,SUP-002)
  --no-color          Disable ANSI colors in text output
  -h, --help          Show this help message

Examples:
  skillguard scan ~/.agents/skills
  skillguard audit frankxai/agentic-income-skills
  skillguard scan . --format sarif --output skillguard.sarif --fail-on high
`);
}

function parseArgs(argv) {
  const opts = {
    command: "",
    target: "",
    format: "text",
    failOn: "high",
    output: "",
    ref: "",
    disabledRules: [],
    noColor: !process.stdout.isTTY,
    help: false,
  };

  const positionals = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg === "--no-color") {
      opts.noColor = true;
    } else if (arg === "--format" && argv[i + 1]) {
      opts.format = argv[++i].toLowerCase();
    } else if (arg === "--fail-on" && argv[i + 1]) {
      opts.failOn = argv[++i].toLowerCase();
    } else if (arg === "--output" && argv[i + 1]) {
      opts.output = argv[++i];
    } else if (arg === "--ref" && argv[i + 1]) {
      opts.ref = argv[++i];
    } else if (arg === "--disable" && argv[i + 1]) {
      opts.disabledRules.push(...argv[++i].split(",").map((s) => s.trim()).filter(Boolean));
    } else if (!arg.startsWith("-")) {
      positionals.push(arg);
    }
  }

  opts.command = (positionals[0] || "").toLowerCase();
  opts.target = positionals[1] || "";
  return opts;
}

function shouldFail(report, failOn) {
  if (!failOn || failOn === "none") return false;
  const threshold = SEVERITY_ORDER[failOn];
  if (threshold === undefined) return false;
  return report.findings.some((f) => (SEVERITY_ORDER[f.severity] ?? 9) <= threshold);
}

function renderReport(report, format, noColor) {
  if (format === "json") return JSON.stringify(report, null, 2) + "\n";
  if (format === "md" || format === "markdown") return formatMarkdown(report);
  if (format === "sarif") return formatSarif(report) + "\n";
  return formatTerminal(report, { useColor: !noColor });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || !opts.command) {
    printHelp();
    process.exit(opts.help ? 0 : 2);
  }

  if (opts.command === "rules") {
    console.log(`\nSkillGuard built-in rules (${RULES.length}):\n`);
    for (const r of RULES) {
      console.log(`  ${r.id.padEnd(9)} [${r.severity.toUpperCase().padEnd(8)}] (${r.category}) ${r.title}`);
    }
    console.log("");
    process.exit(0);
  }

  let report;
  try {
    if (opts.command === "scan") {
      report = scanPath(opts.target || ".", { disabledRules: opts.disabledRules });
    } else if (opts.command === "audit") {
      if (!opts.target) {
        console.error("Error: specify a GitHub repository, e.g. skillguard audit owner/repo");
        process.exit(2);
      }
      report = await auditGitHubRepo(opts.target, {
        ref: opts.ref || undefined,
        disabledRules: opts.disabledRules,
      });
    } else {
      console.error(`Unknown command: ${opts.command}`);
      printHelp();
      process.exit(2);
    }
  } catch (err) {
    console.error(`SkillGuard error: ${err.message}`);
    process.exit(2);
  }

  const output = renderReport(report, opts.format, opts.noColor);
  if (opts.output) {
    const outPath = path.resolve(opts.output);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, output, "utf8");
    console.error(`Report written to ${outPath} (Score: ${report.score}/100, Verdict: ${report.verdict})`);
  } else {
    process.stdout.write(output);
  }

  process.exit(shouldFail(report, opts.failOn) ? 1 : 0);
}

main();
