import { Controller, Get, UseGuards } from "@nestjs/common";
import type { AuthenticatedUser } from "../../common/auth/authenticated-user";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import { DemoAuthGuard } from "../../common/auth/demo-auth.guard";
import { OperationsLedgerService } from "./operations-ledger.service";

@Controller("operations")
@UseGuards(DemoAuthGuard)
export class OperationsController {
  constructor(private readonly ledger: OperationsLedgerService) {}

  @Get()
  getSnapshot(@CurrentUser() user: AuthenticatedUser) {
    return this.ledger.snapshot(user.workspaceId);
  }
}
