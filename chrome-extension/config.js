/**
 * Monetization & marketplace config for SkillGuard Chrome Extension.
 * Supports Gumroad, LemonSqueezy, or custom checkout URLs with zero backend server.
 */

export const EXTENSION_CONFIG = {
  version: "1.0.0",
  // English product & checkout page (update with LemonSqueezy / Gumroad / Lava.top direct checkout when connected):
  proCheckoutUrl: "https://antonleon.github.io/skillguard/#pricing",
  githubRepoUrl: "https://github.com/AntonLeon/skillguard",
  // Optional: set "lemonsqueezy" or "gumroad" + productId to enable online license validation
  licenseProvider: "lemonsqueezy",
  gumroadProductId: "",
  lemonSqueezyStoreId: "",
};
