# Privacy Policy — SkillGuard Chrome Extension

Effective date: December 31, 2026

SkillGuard is designed with privacy-first local analysis:

1. **No Telemetry or Tracking:** SkillGuard does not collect analytics, browsing history, personal information, or usage telemetry.
2. **Local Scanning:** All security rule matching runs locally inside your browser.
3. **Network Requests Made Only on User Action:**
   - When you click **Audit** on a GitHub repository, SkillGuard fetches public repository file metadata and raw text files directly from `api.github.com` and `raw.githubusercontent.com`.
   - If you enter a Pro license key, SkillGuard sends only that license key to the configured license validation endpoint (`api.lemonsqueezy.com` or `api.gumroad.com`).
4. **Local Storage:** Your optional GitHub token, license status, and last audit summary are stored strictly locally in `chrome.storage.local` and never transmitted to any SkillGuard server.
5. **Contact:** https://github.com/AntonLeon/skillguard/issues
