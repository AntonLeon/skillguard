/**
 * Monetization & marketplace config for SkillGuard Chrome Extension.
 * Supports Gumroad, LemonSqueezy, or custom checkout URLs with zero backend server.
 */

export const EXTENSION_CONFIG = {
  version: "1.0.0",
  // Replace with your LemonSqueezy / Gumroad / Lava.top / Boosty checkout link when live:
  proCheckoutUrl: "https://vk.ru/market/product/skillguard-pro-pack-audit-bezopasnosti-ii-skillov-i-mcp-244624120-19477033",
  githubRepoUrl: "https://github.com/AntonLeon/skillguard",
  // Optional: set "lemonsqueezy" or "gumroad" + productId to enable online license validation
  licenseProvider: "lemonsqueezy",
  gumroadProductId: "",
  lemonSqueezyStoreId: "",
};
