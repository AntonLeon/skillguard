/**
 * Output formatters: pretty ANSI terminal, JSON, Markdown, and SARIF 2.1.0.
 */

const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  green: "\x1b[32m",
  cyan: "\x1b[36m",
  magenta: "\x1b[35m",
};

function color(enabled, code, text) {
  return enabled ? `${code}${text}${ANSI.reset}` : text;
}

export function formatTerminal(report, { useColor = true } = {}) {
  const verdictColor =
    report.verdict === "PASS" ? ANSI.green : report.verdict === "REVIEW" ? ANSI.yellow : ANSI.red;
  const lines = [
    "",
    `${color(useColor, ANSI.bold, "🛡️  SkillGuard Security Audit")} ${color(useColor, ANSI.dim, `v${report.version}`)}`,
    `Target:  ${report.target}`,
    `Files:   ${report.filesScanned} scanned`,
  ];

  if (report.repoMeta) {
    const m = report.repoMeta;
    lines.push(
      `GitHub:  ⭐ ${m.stars ?? "?"} | Forks: ${m.forks ?? "?"} | License: ${m.license || "NONE"}`
    );
  }

  lines.push(
    `Score:   ${color(useColor, ANSI.bold, `${report.score}/100`)}  Verdict: ${color(
      useColor,
      verdictColor + ANSI.bold,
      report.verdict
    )}`,
    `Summary: ${report.counts.critical} critical, ${report.counts.high} high, ${report.counts.medium} medium, ${report.counts.low} low`,
    ""
  );

  if (report.findings.length === 0) {
    lines.push(color(useColor, ANSI.green, "✅ No security or monetization issues detected."));
    lines.push("");
    return lines.join("\n");
  }

  for (const f of report.findings) {
    const sevColor =
      f.severity === "critical"
        ? ANSI.red + ANSI.bold
        : f.severity === "high"
          ? ANSI.red
          : f.severity === "medium"
            ? ANSI.yellow
            : ANSI.cyan;
    lines.push(
      `${color(useColor, sevColor, `[${f.severity.toUpperCase()}]`)} ${color(
        useColor,
        ANSI.bold,
        f.ruleId
      )} ${f.title}`
    );
    lines.push(`  at ${color(useColor, ANSI.cyan, `${f.file}:${f.line}:${f.column}`)}`);
    lines.push(`  ${color(useColor, ANSI.dim, f.snippet)}`);
    lines.push(`  Fix: ${f.remediation}`);
    lines.push("");
  }

  return lines.join("\n");
}

export function formatMarkdown(report) {
  const badge = report.verdict === "PASS" ? "✅ PASS" : report.verdict === "REVIEW" ? "⚠️ REVIEW" : "🛑 BLOCK";
  const lines = [
    `# 🛡️ SkillGuard Audit Report`,
    "",
    `- **Target:** \`${report.target}\``,
    `- **Verdict:** **${badge}** (Trust Score: **${report.score}/100**)`,
    `- **Files scanned:** ${report.filesScanned}`,
    `- **Findings:** ${report.counts.critical} critical, ${report.counts.high} high, ${report.counts.medium} medium, ${report.counts.low} low`,
    "",
  ];
  if (report.findings.length === 0) {
    lines.push("No security or hidden monetization issues detected.");
    return lines.join("\n") + "\n";
  }
  lines.push("| Severity | Rule | Location | Issue |");
  lines.push("| --- | --- | --- | --- |");
  for (const f of report.findings) {
    const loc = `\`${f.file}:${f.line}\``;
    const issue = `${f.title} — ${f.remediation}`.replace(/\|/g, "\\|");
    lines.push(`| **${f.severity.toUpperCase()}** | \`${f.ruleId}\` | ${loc} | ${issue} |`);
  }
  return lines.join("\n") + "\n";
}

function sarifLevel(severity) {
  if (severity === "critical" || severity === "high") return "error";
  if (severity === "medium") return "warning";
  return "note";
}

export function formatSarif(report) {
  const rulesMap = new Map();
  for (const f of report.findings) {
    if (!rulesMap.has(f.ruleId)) {
      rulesMap.set(f.ruleId, {
        id: f.ruleId,
        name: f.title,
        shortDescription: { text: f.title },
        fullDescription: { text: f.description },
        help: { text: f.remediation },
        properties: { category: f.category, severity: f.severity },
      });
    }
  }

  return JSON.stringify(
    {
      $schema: "https://json.schemastore.org/sarif-2.1.0.json",
      version: "2.1.0",
      runs: [
        {
          tool: {
            driver: {
              name: "SkillGuard",
              version: report.version,
              informationUri: "https://github.com/AntonLeon/skillguard",
              rules: [...rulesMap.values()],
            },
          },
          results: report.findings.map((f) => ({
            ruleId: f.ruleId,
            level: sarifLevel(f.severity),
            message: { text: `${f.title}: ${f.description} (${f.remediation})` },
            locations: [
              {
                physicalLocation: {
                  artifactLocation: { uri: f.file },
                  region: { startLine: f.line, startColumn: f.column },
                },
              },
            ],
          })),
        },
      ],
    },
    null,
    2
  );
}
