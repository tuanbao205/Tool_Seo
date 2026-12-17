import { performanceSyncInputSchema, type PerformanceSyncInput } from "@hupuna/contracts";
import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import { DemoAuthGuard } from "../../common/auth/demo-auth.guard";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { PerformanceService } from "./performance.service";

@Controller("performance")
@UseGuards(DemoAuthGuard)
export class PerformanceController {
  constructor(private readonly service: PerformanceService) {}

  @Post("sync")
  @HttpCode(HttpStatus.CREATED)
  sync(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(performanceSyncInputSchema)) input: PerformanceSyncInput) {
    return this.service.sync(user, input);
  }

  @Get("latest")
  latest(@CurrentUser() user: AuthenticatedUser) {
    return this.service.latest(user);
  }
}
