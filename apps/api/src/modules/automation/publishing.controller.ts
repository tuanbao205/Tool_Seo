import { publishContentInputSchema, type PublishContentInput } from "@hupuna/contracts";
import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import { DemoAuthGuard } from "../../common/auth/demo-auth.guard";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { PublishingService } from "./publishing.service";

@Controller("publishing/items")
@UseGuards(DemoAuthGuard)
export class PublishingController {
  constructor(private readonly service: PublishingService) {}

  @Post(":id/wordpress")
  @HttpCode(HttpStatus.CREATED)
  publish(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(publishContentInputSchema)) input: PublishContentInput) {
    return this.service.publish(user, id, input);
  }

  @Get(":id/latest")
  latest(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.service.latest(user, id);
  }
}
