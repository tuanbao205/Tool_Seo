export const RESEARCH_MARKETS = [
  { country: "VN", language: "vi", label: "🇻🇳 Việt Nam", locale: "vi-VN" },
  { country: "US", language: "en", label: "🇺🇸 Hoa Kỳ", locale: "en-US" },
  { country: "GB", language: "en", label: "🇬🇧 Anh", locale: "en-GB" },
  { country: "SG", language: "en", label: "🇸🇬 Singapore", locale: "en-SG" },
  { country: "AU", language: "en", label: "🇦🇺 Úc", locale: "en-AU" },
] as const;

export type ResearchMarket = (typeof RESEARCH_MARKETS)[number];
