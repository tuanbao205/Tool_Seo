import { createResearchRunSchema, type CreateResearchRunInput } from "@hupuna/contracts";
import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import { DemoAuthGuard } from "../../common/auth/demo-auth.guard";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { ResearchService } from "./research.service";

@Controller("research/runs")
@UseGuards(DemoAuthGuard)
export class ResearchController {
  constructor(private readonly researchService: ResearchService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  analyze(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createResearchRunSchema)) input: CreateResearchRunInput,
  ) {
    return this.researchService.analyze(user, input);
  }

  @Get(":id")
  getSnapshot(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.researchService.getSnapshot(user, id);
  }
}
