import { Module } from "@nestjs/common";
import { GscProvider } from "./gsc.provider";
import { PerformanceController } from "./performance.controller";
import { PerformanceService } from "./performance.service";

@Module({ controllers: [PerformanceController], providers: [PerformanceService, GscProvider] })
export class PerformanceModule {}
