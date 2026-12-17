import { Module } from "@nestjs/common";
import { WorkflowModule } from "../workflow/workflow.module";
import { AutomationController } from "./automation.controller";
import { AutomationService } from "./automation.service";
import { LlmBriefProvider } from "./llm-brief.provider";
import { PublishingController } from "./publishing.controller";
import { PublishingService } from "./publishing.service";
import { WordPressProvider } from "./wordpress.provider";

@Module({ imports: [WorkflowModule], controllers: [AutomationController, PublishingController], providers: [AutomationService, PublishingService, LlmBriefProvider, WordPressProvider] })
export class AutomationModule {}
