import { Module } from "@nestjs/common";
import { DemoAuthGuard } from "../../common/auth/demo-auth.guard";
import { MongoWorkflowRepository } from "./mongo-workflow.repository";
import { WorkflowController } from "./workflow.controller";
import { WORKFLOW_REPOSITORY } from "./workflow.repository";
import { WorkflowService } from "./workflow.service";

@Module({
  controllers: [WorkflowController],
  providers: [
    WorkflowService,
    DemoAuthGuard,
    { provide: WORKFLOW_REPOSITORY, useClass: MongoWorkflowRepository },
  ],
  exports: [WorkflowService],
})
export class WorkflowModule {}

