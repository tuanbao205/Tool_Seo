import { Module } from "@nestjs/common";
import { CompetitorsController } from "./competitors.controller";
import { CompetitorsService } from "./competitors.service";
import { DataForSeoSerpProvider } from "./dataforseo-serp.provider";

@Module({ controllers: [CompetitorsController], providers: [CompetitorsService, DataForSeoSerpProvider] })
export class CompetitorsModule {}
