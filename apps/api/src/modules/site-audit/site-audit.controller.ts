import { siteAuditInputSchema, type SiteAuditInput } from "@hupuna/contracts";
import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import { DemoAuthGuard } from "../../common/auth/demo-auth.guard";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { SiteAuditService } from "./site-audit.service";

@Controller("site-audit")
@UseGuards(DemoAuthGuard)
export class SiteAuditController {
  constructor(private readonly service: SiteAuditService) {}

  @Post("runs")
  @HttpCode(HttpStatus.CREATED)
  run(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(siteAuditInputSchema)) input: SiteAuditInput) {
    return this.service.run(user, input);
  }

  @Get("latest")
  latest(@CurrentUser() user: AuthenticatedUser) {
    return this.service.latest(user);
  }
}
