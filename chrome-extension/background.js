/**
 * SkillGuard Chrome Extension — Background Service Worker (Manifest V3).
 * Runs GitHub repo audits via GitHub API + raw.githubusercontent.com directly in the browser.
 */

import { EXTENSION_CONFIG } from "./config.js";
import {
  PRO_RULES,
  RULES,
  auditGitHubRepo,
  formatMarkdown,
  scanContent,
  summarizeReport,
} from "./scanner-browser.js";

async function getStoredSettings() {
  const data = await chrome.storage.local.get([
    "githubToken",
    "proActive",
    "licenseKey",
    "disabledRules",
    "autoScanGithub",
  ]);
  return {
    githubToken: data.githubToken || "",
    proActive: Boolean(data.proActive),
    licenseKey: data.licenseKey || "",
    disabledRules: Array.isArray(data.disabledRules) ? data.disabledRules : [],
    autoScanGithub: Boolean(data.autoScanGithub),
  };
}

async function validateLicenseKey(key) {
  const clean = String(key || "").trim();
  if (!clean) return { valid: false, message: "Enter a license key." };

  // Built-in offline verification format for manually issued Pro keys (SGPRO-XXXX-XXXX-XXXX)
  if (/^SGPRO-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(clean)) {
    return { valid: true, message: "SkillGuard Pro activated!" };
  }

  if (EXTENSION_CONFIG.licenseProvider === "lemonsqueezy") {
    try {
      const resp = await fetch("https://api.lemonsqueezy.com/v1/licenses/validate", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ license_key: clean }),
      });
      const data = await resp.json();
      if (data?.valid) {
        return { valid: true, message: "LemonSqueezy Pro license verified!" };
      }
      return { valid: false, message: data?.error || "Invalid license key." };
    } catch (err) {
      return { valid: false, message: `Validation error: ${err.message}` };
    }
  }

  if (EXTENSION_CONFIG.licenseProvider === "gumroad" && EXTENSION_CONFIG.gumroadProductId) {
    try {
      const resp = await fetch("https://api.gumroad.com/v2/licenses/verify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          product_id: EXTENSION_CONFIG.gumroadProductId,
          license_key: clean,
        }),
      });
      const data = await resp.json();
      if (data?.success && !data?.purchase?.refunded) {
        return { valid: true, message: "Gumroad Pro license verified!" };
      }
      return { valid: false, message: data?.message || "Invalid Gumroad license." };
    } catch (err) {
      return { valid: false, message: `Validation error: ${err.message}` };
    }
  }

  return { valid: false, message: "Unrecognized license key format." };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    try {
      if (msg?.type === "AUDIT_REPO") {
        const settings = await getStoredSettings();
        const extraRules = settings.proActive ? PRO_RULES : [];
        const report = await auditGitHubRepo(msg.repo, {
          githubToken: settings.githubToken,
          disabledRules: settings.disabledRules,
          extraRules,
        });
        report.proActive = settings.proActive;
        report.rulesCount = RULES.length + extraRules.length;
        report.markdown = formatMarkdown(report);
        await chrome.storage.local.set({ lastReport: report });
        sendResponse({ ok: true, report });
        return;
      }

      if (msg?.type === "SCAN_TEXT") {
        const settings = await getStoredSettings();
        const extraRules = settings.proActive ? PRO_RULES : [];
        const fileName = msg.fileName || "SKILL.md";
        const findings = scanContent(fileName, msg.content || "", {
          disabledRules: settings.disabledRules,
          extraRules,
        });
        const report = summarizeReport(`paste:${fileName}`, 1, findings);
        report.proActive = settings.proActive;
        report.rulesCount = RULES.length + extraRules.length;
        report.markdown = formatMarkdown(report);
        sendResponse({ ok: true, report });
        return;
      }

      if (msg?.type === "ACTIVATE_LICENSE") {
        const res = await validateLicenseKey(msg.licenseKey);
        if (res.valid) {
          await chrome.storage.local.set({ proActive: true, licenseKey: msg.licenseKey.trim() });
        }
        sendResponse({ ok: res.valid, message: res.message });
        return;
      }

      if (msg?.type === "GET_SETTINGS") {
        const settings = await getStoredSettings();
        sendResponse({ ok: true, settings, config: EXTENSION_CONFIG });
        return;
      }

      sendResponse({ ok: false, error: "Unknown message type" });
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || String(err) });
    }
  })();
  return true; // keep channel open for async response
});
