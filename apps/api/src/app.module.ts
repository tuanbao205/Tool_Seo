import { Module } from "@nestjs/common";
import { MongoModule } from "./database/mongo.module";
import { AutomationModule } from "./modules/automation/automation.module";
import { CompetitorsModule } from "./modules/competitors/competitors.module";
import { DashboardModule } from "./modules/dashboard/dashboard.module";
import { HealthModule } from "./modules/health/health.module";
import { OperationsModule } from "./modules/operations/operations.module";
import { PerformanceModule } from "./modules/performance/performance.module";
import { ResearchModule } from "./modules/research/research.module";
import { SiteAuditModule } from "./modules/site-audit/site-audit.module";
import { StrategyModule } from "./modules/strategy/strategy.module";
import { WorkflowModule } from "./modules/workflow/workflow.module";

@Module({ imports: [MongoModule, OperationsModule, HealthModule, DashboardModule, ResearchModule, WorkflowModule, StrategyModule, CompetitorsModule, PerformanceModule, SiteAuditModule, AutomationModule] })
export class AppModule {}

