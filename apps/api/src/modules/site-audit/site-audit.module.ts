import { Module } from "@nestjs/common";
import { SiteAuditController } from "./site-audit.controller";
import { SiteAuditCrawler } from "./site-audit.crawler";
import { SiteAuditService } from "./site-audit.service";

@Module({ controllers: [SiteAuditController], providers: [SiteAuditService, SiteAuditCrawler] })
export class SiteAuditModule {}
