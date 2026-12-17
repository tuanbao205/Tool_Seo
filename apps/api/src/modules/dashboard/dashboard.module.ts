import { Module } from "@nestjs/common";
import { DemoAuthGuard } from "../../common/auth/demo-auth.guard";
import { DashboardController } from "./dashboard.controller";
import { DashboardService } from "./dashboard.service";

@Module({ controllers: [DashboardController], providers: [DemoAuthGuard, DashboardService] })
export class DashboardModule {}

