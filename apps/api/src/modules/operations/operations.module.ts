import { Global, Module } from "@nestjs/common";
import { OperationsController } from "./operations.controller";
import { OperationsLedgerService } from "./operations-ledger.service";

@Global()
@Module({ controllers: [OperationsController], providers: [OperationsLedgerService], exports: [OperationsLedgerService] })
export class OperationsModule {}
