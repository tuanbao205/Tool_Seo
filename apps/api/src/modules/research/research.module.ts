import { Module } from "@nestjs/common";
import { DemoAuthGuard } from "../../common/auth/demo-auth.guard";
import { ProvidersModule } from "../providers/providers.module";
import { MongoResearchRepository } from "./mongo-research.repository";
import { ResearchController } from "./research.controller";
import { RESEARCH_REPOSITORY } from "./research.repository";
import { ResearchService } from "./research.service";

@Module({
  imports: [ProvidersModule],
  controllers: [ResearchController],
  providers: [
    ResearchService,
    DemoAuthGuard,
    { provide: RESEARCH_REPOSITORY, useClass: MongoResearchRepository },
  ],
  exports: [ResearchService],
})
export class ResearchModule {}
