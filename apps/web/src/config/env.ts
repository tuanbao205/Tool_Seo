import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_API_URL: z.url().default("http://localhost:4100/api/v1"),
  NEXT_PUBLIC_DEMO_MODE: z.enum(["true", "false"]).default("false"),
});

const publicEnv = publicEnvSchema.parse({
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  NEXT_PUBLIC_DEMO_MODE: process.env.NEXT_PUBLIC_DEMO_MODE,
});

export const env = {
  apiUrl: publicEnv.NEXT_PUBLIC_API_URL,
  demoMode: publicEnv.NEXT_PUBLIC_DEMO_MODE === "true",
} as const;

