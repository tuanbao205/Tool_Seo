import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { CATALOG_QUEUE } from '../jobs/queues';
import { CatalogController } from './catalog.controller';
import { CatalogProcessor } from './catalog.processor';
import { CatalogService } from './catalog.service';
import { SiteLinksService } from './site-links.service';

@Module({
  imports: [BullModule.registerQueue({ name: CATALOG_QUEUE })],
  controllers: [CatalogController],
  providers: [CatalogService, CatalogProcessor, SiteLinksService],
  exports: [CatalogService, SiteLinksService],
})
export class CatalogModule {}
