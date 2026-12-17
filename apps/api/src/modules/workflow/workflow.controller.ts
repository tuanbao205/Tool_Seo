import {
  createContentItemSchema,
  transitionWorkflowSchema,
  type CreateContentItemInput,
  type TransitionWorkflowInput,
} from "@hupuna/contracts";
import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import { DemoAuthGuard } from "../../common/auth/demo-auth.guard";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { WorkflowService } from "./workflow.service";

@Controller("workflow/items")
@UseGuards(DemoAuthGuard)
export class WorkflowController {
  constructor(private readonly workflowService: WorkflowService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query("pageSize", new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
  ) {
    const safePage = Math.max(1, page);
    const safePageSize = Math.min(100, Math.max(1, pageSize));
    return this.workflowService.list(user, safePage, safePageSize);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createContentItemSchema)) input: CreateContentItemInput,
  ) {
    return this.workflowService.create(user, input);
  }

  @Post(":id/transition")
  transition(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(transitionWorkflowSchema)) input: TransitionWorkflowInput,
  ) {
    return this.workflowService.transition(user, id, input);
  }
}

