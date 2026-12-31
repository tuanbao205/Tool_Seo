import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ContentSourcesController } from './content-sources.controller';
import { ContentSourcesRepository } from './content-sources.repository';
import { ContentSourcesService } from './content-sources.service';

@Module({
  imports: [AuthModule],
  controllers: [ContentSourcesController],
  providers: [ContentSourcesRepository, ContentSourcesService],
  exports: [ContentSourcesService, ContentSourcesRepository],
})
export class ContentSourcesModule {}
