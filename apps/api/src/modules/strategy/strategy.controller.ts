import { sendKeywordsToStrategySchema, type SendKeywordsToStrategyInput } from "@hupuna/contracts";
import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import { DemoAuthGuard } from "../../common/auth/demo-auth.guard";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { StrategyService } from "./strategy.service";

@Controller("strategy")
@UseGuards(DemoAuthGuard)
export class StrategyController {
  constructor(private readonly strategyService: StrategyService) {}

  @Post("keyword-selection")
  @HttpCode(HttpStatus.CREATED)
  dispatch(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(sendKeywordsToStrategySchema)) input: SendKeywordsToStrategyInput,
  ) {
    return this.strategyService.dispatch(user, input);
  }
}
