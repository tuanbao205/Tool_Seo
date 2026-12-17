import { Global, Inject, Injectable, Module, type OnApplicationShutdown, type OnModuleInit } from "@nestjs/common";
import { MongoClient, type Db } from "mongodb";
import { env } from "../config/env";
import { MONGO_CLIENT, MONGO_DATABASE } from "./mongo.constants";

@Injectable()
class MongoLifecycle implements OnApplicationShutdown, OnModuleInit {
  constructor(
    @Inject(MONGO_CLIENT) private readonly client: MongoClient,
    @Inject(MONGO_DATABASE) private readonly database: Db,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.database.command({ ping: 1 });
    await Promise.all([
      this.database.collection("content_items").createIndex(
        { workspaceId: 1, updatedAt: -1 },
        { name: "content_workspace_updated" },
      ),
      this.database.collection("content_items").createIndex(
        { workspaceId: 1, primaryKeyword: 1 },
        { name: "content_workspace_keyword" },
      ),
      this.database.collection("research_runs").createIndex(
        { workspaceId: 1, createdAt: -1 },
        { name: "research_workspace_created" },
      ),
      this.database.collection("research_keywords").createIndex(
        { workspaceId: 1, runId: 1, keywordId: 1 },
        { name: "research_workspace_run_keyword", unique: true },
      ),
      this.database.collection("operation_jobs").createIndex({ workspaceId: 1, createdAt: -1 }, { name: "jobs_workspace_created" }),
      this.database.collection("provider_usage").createIndex({ workspaceId: 1, day: 1, provider: 1 }, { name: "usage_workspace_day_provider" }),
      this.database.collection("provider_artifacts").createIndex({ workspaceId: 1, createdAt: -1 }, { name: "artifacts_workspace_created" }),
      this.database.collection("outbox_events").createIndex({ status: 1, createdAt: 1 }, { name: "outbox_status_created" }),
      this.database.collection("competitor_analyses").createIndex({ workspaceId: 1, createdAt: -1 }, { name: "competitors_workspace_created" }),
      this.database.collection("performance_snapshots").createIndex({ workspaceId: 1, createdAt: -1 }, { name: "performance_workspace_created" }),
      this.database.collection("site_audit_runs").createIndex({ workspaceId: 1, createdAt: -1 }, { name: "audit_workspace_created" }),
      this.database.collection("generated_briefs").createIndex({ workspaceId: 1, contentItemId: 1, createdAt: -1 }, { name: "brief_workspace_item_created" }),
      this.database.collection("feedback_records").createIndex({ workspaceId: 1, contentItemId: 1, createdAt: -1 }, { name: "feedback_workspace_item_created" }),
      this.database.collection("publication_runs").createIndex({ workspaceId: 1, contentItemId: 1, createdAt: -1 }, { name: "publication_workspace_item_created" }),
    ]);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.client.close();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: MONGO_CLIENT,
      useFactory: async () => {
        const client = new MongoClient(env.mongoUri, { serverSelectionTimeoutMS: 5_000 });
        await client.connect();
        return client;
      },
    },
    {
      provide: MONGO_DATABASE,
      inject: [MONGO_CLIENT],
      useFactory: (client: MongoClient) => client.db(env.mongoDatabase),
    },
    MongoLifecycle,
  ],
  exports: [MONGO_CLIENT, MONGO_DATABASE],
})
export class MongoModule {}
