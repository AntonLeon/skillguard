/**
 * Injects a sleek "🛡️ SkillGuard Audit" button on GitHub repository headers
 * so developers can audit any AI Skill / MCP repo in 1 click before running `npx skills add`.
 */

(function initSkillGuardGitHubBadge() {
  const RESERVED = new Set([
    "settings", "notifications", "explore", "marketplace", "pulls", "issues",
    "orgs", "topics", "collections", "sponsors", "login", "signup", "pricing", "features",
  ]);

  function getRepoFromUrl() {
    const parts = window.location.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return null;
    if (RESERVED.has(parts[0].toLowerCase())) return null;
    return `${parts[0]}/${parts[1]}`;
  }

  function renderBadge() {
    const repo = getRepoFromUrl();
    if (!repo) return;
    if (document.getElementById("skillguard-gh-btn")) return;

    const actionsBar =
      document.querySelector("ul.pagehead-actions") ||
      document.querySelector("#repository-details-container ul");
    if (!actionsBar) return;

    const li = document.createElement("li");
    li.id = "skillguard-gh-btn";
    li.style.listStyle = "none";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "🛡️ SkillGuard Audit";
    btn.style.cssText = [
      "background:#0f172a",
      "color:#e2e8f0",
      "border:1px solid #10b981",
      "border-radius:6px",
      "padding:4px 10px",
      "font-size:12px",
      "font-weight:600",
      "cursor:pointer",
      "line-height:20px",
    ].join(";");

    btn.addEventListener("click", () => {
      btn.disabled = true;
      btn.textContent = "🛡️ Auditing...";
      chrome.runtime.sendMessage({ type: "AUDIT_REPO", repo }, (res) => {
        btn.disabled = false;
        if (!res || !res.ok) {
          btn.textContent = "🛡️ Audit error";
          btn.style.borderColor = "#ef4444";
          btn.title = res?.error || "Failed to audit repository";
          return;
        }
        const r = res.report;
        const color = r.verdict === "PASS" ? "#10b981" : r.verdict === "REVIEW" ? "#f59e0b" : "#ef4444";
        btn.style.borderColor = color;
        btn.textContent = `🛡️ ${r.verdict} ${r.score}/100 (${r.totalFindings})`;
        showInlinePanel(r);
      });
    });

    li.appendChild(btn);
    actionsBar.prepend(li);
  }

  function showInlinePanel(report) {
    let panel = document.getElementById("skillguard-gh-panel");
    if (panel) panel.remove();

    panel = document.createElement("div");
    panel.id = "skillguard-gh-panel";
    panel.style.cssText = [
      "position:fixed",
      "top:16px",
      "right:16px",
      "z-index:999999",
      "width:420px",
      "max-height:78vh",
      "overflow-y:auto",
      "background:#0b101d",
      "color:#e2e8f0",
      "border:1px solid #38bdf8",
      "border-radius:12px",
      "padding:16px",
      "box-shadow:0 16px 40px rgba(0,0,0,0.55)",
      "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif",
      "font-size:13px",
    ].join(";");

    const header = document.createElement("div");
    header.style.cssText = "display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;";

    const title = document.createElement("strong");
    title.textContent = `🛡️ SkillGuard: ${report.verdict} (${report.score}/100)`;
    title.style.color = report.verdict === "PASS" ? "#6ee7b7" : report.verdict === "REVIEW" ? "#fcd34d" : "#fca5a5";

    const closeBtn = document.createElement("button");
    closeBtn.textContent = "✕";
    closeBtn.style.cssText = "background:transparent;border:none;color:#94a3b8;cursor:pointer;font-size:16px;";
    closeBtn.onclick = () => panel.remove();

    header.append(title, closeBtn);
    panel.appendChild(header);

    const meta = document.createElement("div");
    meta.style.cssText = "color:#94a3b8;font-size:12px;margin-bottom:12px;";
    meta.textContent = `${report.target} • ${report.filesScanned} files scanned • ${report.rulesCount || 22} rules`;
    panel.appendChild(meta);

    if (!report.findings || report.findings.length === 0) {
      const ok = document.createElement("div");
      ok.style.color = "#6ee7b7";
      ok.textContent = "✅ No security or hidden affiliate issues detected.";
      panel.appendChild(ok);
    } else {
      for (const f of report.findings.slice(0, 12)) {
        const card = document.createElement("div");
        card.style.cssText = "background:#111827;border:1px solid #1e293b;border-radius:8px;padding:10px;margin-bottom:8px;";

        const top = document.createElement("div");
        top.style.fontWeight = "600";
        top.textContent = `[${f.severity.toUpperCase()}] ${f.ruleId} — ${f.title}`;

        const loc = document.createElement("div");
        loc.style.cssText = "color:#7dd3fc;font-family:monospace;font-size:11px;margin-top:3px;";
        loc.textContent = `${f.file}:${f.line}`;

        const fix = document.createElement("div");
        fix.style.cssText = "color:#94a3b8;font-size:12px;margin-top:4px;";
        fix.textContent = f.remediation;

        card.append(top, loc, fix);
        panel.appendChild(card);
      }
    }

    document.body.appendChild(panel);
  }

  renderBadge();
  const observer = new MutationObserver(() => renderBadge());
  observer.observe(document.body, { childList: true, subtree: true });
})();
