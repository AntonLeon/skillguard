const vscode = require("vscode");
const path = require("path");
const scanner = require("./scanner-bundle.cjs");

let diagnosticCollection;
let statusBarItem;
let outputChannel;

function getConfig() {
  const cfg = vscode.workspace.getConfiguration("skillguard");
  return {
    scanOnSave: cfg.get("scanOnSave", true),
    disabledRules: cfg.get("disabledRules", []),
  };
}

function toVscodeSeverity(sev) {
  if (sev === "critical" || sev === "high") return vscode.DiagnosticSeverity.Error;
  if (sev === "medium") return vscode.DiagnosticSeverity.Warning;
  return vscode.DiagnosticSeverity.Information;
}

function toDiagnostic(finding) {
  const line = Math.max(0, (finding.line || 1) - 1);
  const col = Math.max(0, (finding.column || 1) - 1);
  const range = new vscode.Range(line, col, line, col + Math.max(1, (finding.match || "").length));
  const diag = new vscode.Diagnostic(
    range,
    `[${finding.ruleId}] ${finding.title}: ${finding.remediation}`,
    toVscodeSeverity(finding.severity)
  );
  diag.source = "SkillGuard";
  diag.code = finding.ruleId;
  return diag;
}

function updateStatusBar(score, totalFindings, verdict) {
  if (!statusBarItem) return;
  if (verdict === "PASS") {
    statusBarItem.text = `$(shield) SkillGuard: ${score}/100`;
    statusBarItem.backgroundColor = undefined;
  } else if (verdict === "REVIEW") {
    statusBarItem.text = `$(warning) SkillGuard: ${score}/100 (${totalFindings})`;
    statusBarItem.backgroundColor = new vscode.ThemeColor("statusBarItem.warningBackground");
  } else {
    statusBarItem.text = `$(error) SkillGuard: ${score}/100 (${totalFindings})`;
    statusBarItem.backgroundColor = new vscode.ThemeColor("statusBarItem.errorBackground");
  }
  statusBarItem.tooltip = `SkillGuard Trust Score: ${score}/100 (${verdict}). Click to scan workspace.`;
  statusBarItem.show();
}

function scanDocument(doc) {
  if (!doc || doc.uri.scheme !== "file") return;
  const rel = vscode.workspace.asRelativePath(doc.uri, false);
  if (!scanner.isScannableFile(rel)) return;
  const { disabledRules } = getConfig();
  const findings = scanner.scanContent(rel, doc.getText(), { disabledRules });
  diagnosticCollection.set(doc.uri, findings.map(toDiagnostic));
}

async function scanWorkspace() {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) {
    vscode.window.showInformationMessage("SkillGuard: Open a folder or workspace to scan.");
    return;
  }
  const { disabledRules } = getConfig();
  diagnosticCollection.clear();

  let allFindings = [];
  let totalFiles = 0;

  for (const folder of folders) {
    const report = scanner.scanPath(folder.uri.fsPath, { disabledRules });
    totalFiles += report.filesScanned;
    const byFile = new Map();
    for (const f of report.findings) {
      allFindings.push(f);
      const fullPath = path.join(folder.uri.fsPath, f.file);
      if (!byFile.has(fullPath)) byFile.set(fullPath, []);
      byFile.get(fullPath).push(toDiagnostic(f));
    }
    for (const [fullPath, diags] of byFile.entries()) {
      diagnosticCollection.set(vscode.Uri.file(fullPath), diags);
    }
  }

  const combined = scanner.summarizeReport(folders[0].name, totalFiles, allFindings);
  updateStatusBar(combined.score, combined.totalFindings, combined.verdict);

  outputChannel.clear();
  outputChannel.appendLine(scanner.formatTerminal(combined, { useColor: false }));

  if (combined.totalFindings === 0) {
    vscode.window.showInformationMessage(`SkillGuard: PASS (${combined.score}/100) — ${totalFiles} files clean.`);
  } else {
    const action = await vscode.window.showWarningMessage(
      `SkillGuard: ${combined.verdict} (${combined.score}/100) — ${combined.totalFindings} issue(s) found.`,
      "Show Report"
    );
    if (action === "Show Report") outputChannel.show(true);
  }
}

async function auditRemoteRepo() {
  const input = await vscode.window.showInputBox({
    title: "SkillGuard: Audit GitHub Repo Before Install",
    prompt: "Enter GitHub owner/repo or URL (e.g. frankxai/agentic-income-skills)",
    placeHolder: "owner/repo",
  });
  if (!input || !input.trim()) return;

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: `SkillGuard auditing ${input.trim()}...`,
      cancellable: false,
    },
    async () => {
      try {
        const { disabledRules } = getConfig();
        const report = await scanner.auditGitHubRepo(input.trim(), { disabledRules });
        const md = scanner.formatMarkdown(report);
        const doc = await vscode.workspace.openTextDocument({ content: md, language: "markdown" });
        await vscode.window.showTextDocument(doc, { preview: true });
      } catch (err) {
        vscode.window.showErrorMessage(`SkillGuard audit failed: ${err.message}`);
      }
    }
  );
}

function activate(context) {
  diagnosticCollection = vscode.languages.createDiagnosticCollection("skillguard");
  outputChannel = vscode.window.createOutputChannel("SkillGuard");
  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBarItem.command = "skillguard.scanWorkspace";
  statusBarItem.text = "$(shield) SkillGuard";
  statusBarItem.show();

  context.subscriptions.push(
    diagnosticCollection,
    outputChannel,
    statusBarItem,
    vscode.commands.registerCommand("skillguard.scanWorkspace", scanWorkspace),
    vscode.commands.registerCommand("skillguard.auditRemoteRepo", auditRemoteRepo),
    vscode.commands.registerCommand("skillguard.clearDiagnostics", () => {
      diagnosticCollection.clear();
      statusBarItem.text = "$(shield) SkillGuard";
      statusBarItem.backgroundColor = undefined;
    }),
    vscode.workspace.onDidSaveTextDocument((doc) => {
      if (getConfig().scanOnSave) scanDocument(doc);
    }),
    vscode.workspace.onDidOpenTextDocument((doc) => {
      if (getConfig().scanOnSave) scanDocument(doc);
    })
  );

  if (vscode.window.activeTextEditor) {
    scanDocument(vscode.window.activeTextEditor.document);
  }
}

function deactivate() {
  if (diagnosticCollection) diagnosticCollection.dispose();
}

module.exports = { activate, deactivate };
