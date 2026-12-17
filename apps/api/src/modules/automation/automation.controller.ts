import { feedbackInputSchema, generateBriefInputSchema, type FeedbackInput, type GenerateBriefInput } from "@hupuna/contracts";
import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import { DemoAuthGuard } from "../../common/auth/demo-auth.guard";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { AutomationService } from "./automation.service";

@Controller("automation/content")
@UseGuards(DemoAuthGuard)
export class AutomationController {
  constructor(private readonly service: AutomationService) {}

  @Post(":id/briefs")
  @HttpCode(HttpStatus.CREATED)
  generate(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(generateBriefInputSchema)) input: GenerateBriefInput) {
    return this.service.generateBrief(user, id, input);
  }

  @Get(":id/briefs/latest")
  latest(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.service.latestBrief(user, id);
  }

  @Post(":id/feedback")
  @HttpCode(HttpStatus.CREATED)
  feedback(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(feedbackInputSchema)) input: FeedbackInput) {
    return this.service.addFeedback(user, id, input);
  }
}
