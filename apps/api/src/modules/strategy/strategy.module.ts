import { Module } from "@nestjs/common";
import { DemoAuthGuard } from "../../common/auth/demo-auth.guard";
import { ResearchModule } from "../research/research.module";
import { WorkflowModule } from "../workflow/workflow.module";
import { StrategyController } from "./strategy.controller";
import { StrategyService } from "./strategy.service";

@Module({
  imports: [ResearchModule, WorkflowModule],
  controllers: [StrategyController],
  providers: [StrategyService, DemoAuthGuard],
})
export class StrategyModule {}
