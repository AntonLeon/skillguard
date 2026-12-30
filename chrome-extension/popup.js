const tabs = document.querySelectorAll(".tab");
const panes = document.querySelectorAll(".pane");

for (const tab of tabs) {
  tab.addEventListener("click", () => {
    tabs.forEach((t) => t.classList.remove("active"));
    panes.forEach((p) => p.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(`pane-${tab.dataset.tab}`).classList.add("active");
  });
}

function renderReport(container, report) {
  container.innerHTML = "";

  const summary = document.createElement("div");
  summary.className = "summary";
  summary.innerHTML = `
    <div>
      <div class="score">${report.score}/100</div>
      <div class="muted">${report.filesScanned} file(s) • ${report.totalFindings} finding(s) • ${report.rulesCount || 22} rules</div>
    </div>
    <span class="verdict v-${report.verdict}">${report.verdict}</span>
  `;
  container.appendChild(summary);

  if (report.proActive && report.markdown) {
    const exportBtn = document.createElement("button");
    exportBtn.className = "btn sec";
    exportBtn.style.marginBottom = "10px";
    exportBtn.textContent = "📋 Copy Markdown Report (Pro)";
    exportBtn.onclick = () => {
      navigator.clipboard.writeText(report.markdown);
      exportBtn.textContent = "✅ Copied!";
      setTimeout(() => (exportBtn.textContent = "📋 Copy Markdown Report (Pro)"), 1200);
    };
    container.appendChild(exportBtn);
  }

  if (!report.findings || report.findings.length === 0) {
    const ok = document.createElement("div");
    ok.className = "finding";
    ok.style.color = "#6ee7b7";
    ok.textContent = "✅ No security or hidden affiliate issues detected.";
    container.appendChild(ok);
    return;
  }

  for (const f of report.findings.slice(0, 15)) {
    const div = document.createElement("div");
    div.className = "finding";

    const head = document.createElement("div");
    head.className = "head";
    head.textContent = `[${f.severity.toUpperCase()}] ${f.ruleId} — ${f.title}`;

    const loc = document.createElement("div");
    loc.className = "loc";
    loc.textContent = `${f.file}:${f.line}`;

    const fix = document.createElement("div");
    fix.className = "fix";
    fix.textContent = f.remediation;

    div.append(head, loc, fix);
    container.appendChild(div);
  }
}

function showError(container, message) {
  container.innerHTML = "";
  const div = document.createElement("div");
  div.className = "err";
  div.textContent = `Error: ${message}`;
  container.appendChild(div);
}

// Auto-detect current GitHub repo tab
chrome.tabs.query({ active: true, currentWindow: true }, (tabsList) => {
  const url = tabsList?.[0]?.url || "";
  const m = url.match(/^https:\/\/github\.com\/([^/]+)\/([^/?#]+)/i);
  if (m) {
    document.getElementById("repoInput").value = `${m[1]}/${m[2]}`;
  }
});

// Load settings & plan status
chrome.runtime.sendMessage({ type: "GET_SETTINGS" }, (res) => {
  if (!res?.ok) return;
  const pill = document.getElementById("planPill");
  if (res.settings.proActive) {
    pill.textContent = "PRO (34 rules)";
    pill.classList.add("pro");
    document.getElementById("licenseStatus").textContent = "✅ Pro active.";
  }
  if (res.settings.githubToken) {
    document.getElementById("ghTokenInput").value = res.settings.githubToken;
  }
  if (res.config?.proCheckoutUrl) {
    document.getElementById("buyProLink").href = res.config.proCheckoutUrl;
  }
});

// Audit GitHub Repo
document.getElementById("auditBtn").addEventListener("click", () => {
  const repo = document.getElementById("repoInput").value.trim();
  const out = document.getElementById("repoOutput");
  if (!repo) return showError(out, "Enter owner/repo first.");
  const btn = document.getElementById("auditBtn");
  btn.disabled = true;
  btn.textContent = "...";
  chrome.runtime.sendMessage({ type: "AUDIT_REPO", repo }, (res) => {
    btn.disabled = false;
    btn.textContent = "Audit";
    if (!res?.ok) return showError(out, res?.error || "Audit failed");
    renderReport(out, res.report);
  });
});

// Quick Paste Scan
document.getElementById("pasteBtn").addEventListener("click", () => {
  const content = document.getElementById("pasteInput").value;
  const fileName = document.getElementById("pasteType").value;
  const out = document.getElementById("pasteOutput");
  if (!content.trim()) return showError(out, "Paste some text to scan.");
  chrome.runtime.sendMessage({ type: "SCAN_TEXT", fileName, content }, (res) => {
    if (!res?.ok) return showError(out, res?.error || "Scan failed");
    renderReport(out, res.report);
  });
});

// Activate Pro License
document.getElementById("activateBtn").addEventListener("click", () => {
  const licenseKey = document.getElementById("licenseInput").value.trim();
  const status = document.getElementById("licenseStatus");
  status.textContent = "Checking license...";
  chrome.runtime.sendMessage({ type: "ACTIVATE_LICENSE", licenseKey }, (res) => {
    status.textContent = res?.ok ? `✅ ${res.message}` : `❌ ${res?.message || "Invalid key"}`;
    if (res?.ok) {
      const pill = document.getElementById("planPill");
      pill.textContent = "PRO (34 rules)";
      pill.classList.add("pro");
    }
  });
});

// Save optional GitHub Token
document.getElementById("saveTokenBtn").addEventListener("click", async () => {
  const githubToken = document.getElementById("ghTokenInput").value.trim();
  await chrome.storage.local.set({ githubToken });
  document.getElementById("tokenStatus").textContent = githubToken ? "✅ Saved locally in chrome.storage." : "Cleared.";
});
