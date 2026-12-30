import { Module } from '@nestjs/common';
import { CatalogModule } from '../../core/catalog/catalog.module';
import { WordpressController } from './wordpress.controller';
import { WordpressService } from './wordpress.service';

@Module({
  imports: [CatalogModule],
  controllers: [WordpressController],
  providers: [WordpressService],
  exports: [WordpressService],
})
export class WordpressModule {}
