import { competitorAnalysisInputSchema, type CompetitorAnalysisInput } from "@hupuna/contracts";
import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import { DemoAuthGuard } from "../../common/auth/demo-auth.guard";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { CompetitorsService } from "./competitors.service";

@Controller("competitors")
@UseGuards(DemoAuthGuard)
export class CompetitorsController {
  constructor(private readonly service: CompetitorsService) {}

  @Post("analyze")
  @HttpCode(HttpStatus.CREATED)
  analyze(@CurrentUser() user: AuthenticatedUser, @Body(new ZodValidationPipe(competitorAnalysisInputSchema)) input: CompetitorAnalysisInput) {
    return this.service.analyze(user, input);
  }

  @Get("latest")
  latest(@CurrentUser() user: AuthenticatedUser) {
    return this.service.latest(user);
  }
}
