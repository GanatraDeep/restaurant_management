import { Module } from '@nestjs/common';
import { NotificationsModule } from '../../notifications/notifications.module';
import {
  AdminReleasesController,
  ProductUpdatesController,
  ReleaseAnnounceController,
} from './releases.controller';
import { ProductUpdatesService } from './product-updates.service';
import { ReleasesService } from './releases.service';

@Module({
  imports: [NotificationsModule],
  controllers: [
    AdminReleasesController,
    ReleaseAnnounceController,
    ProductUpdatesController,
  ],
  providers: [ReleasesService, ProductUpdatesService],
})
export class ReleasesModule {}
