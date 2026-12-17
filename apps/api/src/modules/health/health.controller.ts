import { Controller, Get, Inject } from "@nestjs/common";
import type { Db } from "mongodb";
import { env } from "../../config/env";
import { MONGO_DATABASE } from "../../database/mongo.constants";

@Controller("health")
export class HealthController {
  constructor(@Inject(MONGO_DATABASE) private readonly database: Db) {}

  @Get()
  async getHealth() {
    await this.database.command({ ping: 1 });
    return {
      status: "ok",
      identityMode: env.demoMode ? "local-demo" : "external-auth",
      providerFixtureFallback: env.providerFixtureEnabled
        ? "enabled"
        : "disabled",
      checks: {
        api: "up",
        persistence: "mongodb",
        database: env.mongoDatabase,
      },
      uptime: Math.round(process.uptime()),
    } as const;
  }
}
