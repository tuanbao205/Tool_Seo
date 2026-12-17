import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnvFile } from "node:process";
import { z } from "zod";

if (process.env.NODE_ENV !== "test") {
  const candidates = [
    resolve(process.cwd(), ".env"),
    resolve(process.cwd(), "../../.env"),
  ];
  const envFile = candidates.find((candidate) => existsSync(candidate));
  if (envFile) loadEnvFile(envFile);
}

const rawEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  API_PORT: z.coerce.number().int().min(1).max(65_535).default(4100),
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:3000,http://127.0.0.1:3000"),
  DEMO_MODE: z.enum(["true", "false"]).default("true"),
  MONGODB_URI: z.string().min(1).default("mongodb://127.0.0.1:27017"),
  MONGODB_DATABASE: z.string().min(1).default("hupuna_seo"),
  PROVIDER_FIXTURE_ENABLED: z.enum(["true", "false"]).default("false"),
  PROVIDER_HTTP_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(500)
    .max(30_000)
    .default(5_000),
  DATAFORSEO_LOGIN: z.string().optional(),
  DATAFORSEO_PASSWORD: z.string().optional(),
  DATAFORSEO_LOCATION_NAME: z.string().min(1).default("Vietnam"),
  GOOGLE_ADS_DEVELOPER_TOKEN: z.string().optional(),
  GOOGLE_ADS_CLIENT_ID: z.string().optional(),
  GOOGLE_ADS_CLIENT_SECRET: z.string().optional(),
  GOOGLE_ADS_REFRESH_TOKEN: z.string().optional(),
  GOOGLE_ADS_CUSTOMER_ID: z
    .union([z.string().regex(/^\d+$/), z.literal("")])
    .optional(),
  GOOGLE_ADS_LOGIN_CUSTOMER_ID: z
    .union([z.string().regex(/^\d+$/), z.literal("")])
    .optional(),
  GOOGLE_ADS_API_VERSION: z
    .string()
    .regex(/^v\d+$/)
    .default("v26"),
  GOOGLE_ADS_LANGUAGE_CONSTANT: z
    .string()
    .regex(/^languageConstants\/\d+$/)
    .default("languageConstants/1040"),
  GOOGLE_ADS_GEO_TARGET_CONSTANT: z
    .string()
    .regex(/^geoTargetConstants\/\d+$/)
    .default("geoTargetConstants/2704"),
  GOOGLE_ADS_CURRENCY_CODE: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .default("VND"),
  KEYWORD_TOOL_API_KEY: z.string().optional(),
  KEYWORD_TOOL_GUEST_ENABLED: z.enum(["true", "false"]).default("true"),
  KEYWORD_TOOL_GUEST_MCP_URL: z
    .url()
    .default("https://mcp.keywordtool.io/guest"),
  KEYWORD_TOOL_API_BASE_URL: z.url().default("https://api.keywordtool.io/v2"),
  KEYWORD_TOOL_LOCATION_ID: z.coerce.number().int().positive().default(2704),
  KEYWORD_TOOL_LANGUAGE_CODE: z.string().min(2).default("vi"),
  KEYWORDS_EVERYWHERE_API_KEY: z.string().optional(),
  KEYWORDS_EVERYWHERE_API_BASE_URL: z
    .url()
    .default("https://api.keywordseverywhere.com/v1"),
  SEMRUSH_API_KEY: z.string().optional(),
  SEMRUSH_API_BASE_URL: z.url().default("https://api.semrush.com/apis/v4"),
  SEMRUSH_MAX_KEYWORDS_PER_RUN: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(10),
  SERANKING_API_KEY: z.string().optional(),
  SERANKING_API_BASE_URL: z.url().default("https://api.seranking.com/v1"),
  SERANKING_MAX_KEYWORDS_PER_RUN: z.coerce
    .number()
    .int()
    .min(1)
    .max(5_000)
    .default(500),
  AHREFS_API_KEY: z.string().optional(),
  AHREFS_API_BASE_URL: z
    .url()
    .default("https://api.ahrefs.com/v3/keywords-explorer"),
  AHREFS_MAX_KEYWORDS_PER_RUN: z.coerce
    .number()
    .int()
    .min(1)
    .max(1_000)
    .default(50),
  GSC_ACCESS_TOKEN: z.string().optional(),
  GSC_SITE_URL: z.string().optional(),
  GOOGLE_TRENDS_API_KEY: z.string().optional(),
  LLM_API_URL: z.union([z.url(), z.literal("")]).optional(),
  LLM_API_KEY: z.string().optional(),
  LLM_MODEL: z.string().min(1).default("default"),
  WORDPRESS_URL: z.union([z.url(), z.literal("")]).optional(),
  WORDPRESS_USERNAME: z.string().optional(),
  WORDPRESS_APP_PASSWORD: z.string().optional(),
  PROVIDER_DAILY_QUOTA_UNITS: z.coerce.number().int().positive().default(1_000),
});

const parsedEnv = rawEnvSchema.parse(process.env);

export const env = {
  nodeEnv: parsedEnv.NODE_ENV,
  port: parsedEnv.API_PORT,
  corsOrigins: parsedEnv.CORS_ORIGINS.split(",").map((origin) => origin.trim()),
  demoMode: parsedEnv.DEMO_MODE === "true",
  mongoUri: parsedEnv.MONGODB_URI,
  mongoDatabase: parsedEnv.MONGODB_DATABASE,
  providerFixtureEnabled: parsedEnv.PROVIDER_FIXTURE_ENABLED === "true",
  providerHttpTimeoutMs: parsedEnv.PROVIDER_HTTP_TIMEOUT_MS,
  dataForSeoLogin: parsedEnv.DATAFORSEO_LOGIN,
  dataForSeoPassword: parsedEnv.DATAFORSEO_PASSWORD,
  dataForSeoLocationName: parsedEnv.DATAFORSEO_LOCATION_NAME,
  googleAdsDeveloperToken: parsedEnv.GOOGLE_ADS_DEVELOPER_TOKEN,
  googleAdsClientId: parsedEnv.GOOGLE_ADS_CLIENT_ID,
  googleAdsClientSecret: parsedEnv.GOOGLE_ADS_CLIENT_SECRET,
  googleAdsRefreshToken: parsedEnv.GOOGLE_ADS_REFRESH_TOKEN,
  googleAdsCustomerId: parsedEnv.GOOGLE_ADS_CUSTOMER_ID || undefined,
  googleAdsLoginCustomerId: parsedEnv.GOOGLE_ADS_LOGIN_CUSTOMER_ID || undefined,
  googleAdsApiVersion: parsedEnv.GOOGLE_ADS_API_VERSION,
  googleAdsLanguageConstant: parsedEnv.GOOGLE_ADS_LANGUAGE_CONSTANT,
  googleAdsGeoTargetConstant: parsedEnv.GOOGLE_ADS_GEO_TARGET_CONSTANT,
  googleAdsCurrencyCode: parsedEnv.GOOGLE_ADS_CURRENCY_CODE,
  keywordToolApiKey: parsedEnv.KEYWORD_TOOL_API_KEY,
  keywordToolGuestEnabled: parsedEnv.KEYWORD_TOOL_GUEST_ENABLED === "true",
  keywordToolGuestMcpUrl: parsedEnv.KEYWORD_TOOL_GUEST_MCP_URL,
  keywordToolApiBaseUrl: parsedEnv.KEYWORD_TOOL_API_BASE_URL,
  keywordToolLocationId: parsedEnv.KEYWORD_TOOL_LOCATION_ID,
  keywordToolLanguageCode: parsedEnv.KEYWORD_TOOL_LANGUAGE_CODE,
  keywordsEverywhereApiKey: parsedEnv.KEYWORDS_EVERYWHERE_API_KEY,
  keywordsEverywhereApiBaseUrl: parsedEnv.KEYWORDS_EVERYWHERE_API_BASE_URL,
  semrushApiKey: parsedEnv.SEMRUSH_API_KEY,
  semrushApiBaseUrl: parsedEnv.SEMRUSH_API_BASE_URL,
  semrushMaxKeywordsPerRun: parsedEnv.SEMRUSH_MAX_KEYWORDS_PER_RUN,
  seRankingApiKey: parsedEnv.SERANKING_API_KEY,
  seRankingApiBaseUrl: parsedEnv.SERANKING_API_BASE_URL,
  seRankingMaxKeywordsPerRun: parsedEnv.SERANKING_MAX_KEYWORDS_PER_RUN,
  ahrefsApiKey: parsedEnv.AHREFS_API_KEY,
  ahrefsApiBaseUrl: parsedEnv.AHREFS_API_BASE_URL,
  ahrefsMaxKeywordsPerRun: parsedEnv.AHREFS_MAX_KEYWORDS_PER_RUN,
  gscAccessToken: parsedEnv.GSC_ACCESS_TOKEN,
  gscSiteUrl: parsedEnv.GSC_SITE_URL,
  googleTrendsApiKey: parsedEnv.GOOGLE_TRENDS_API_KEY,
  llmApiUrl: parsedEnv.LLM_API_URL || undefined,
  llmApiKey: parsedEnv.LLM_API_KEY,
  llmModel: parsedEnv.LLM_MODEL,
  wordpressUrl: parsedEnv.WORDPRESS_URL || undefined,
  wordpressUsername: parsedEnv.WORDPRESS_USERNAME,
  wordpressAppPassword: parsedEnv.WORDPRESS_APP_PASSWORD,
  providerDailyQuotaUnits: parsedEnv.PROVIDER_DAILY_QUOTA_UNITS,
} as const;
