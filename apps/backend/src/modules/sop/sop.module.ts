import { Module } from '@nestjs/common';
import { BranchAccessService } from '../../common/services/branch-access.service';
import { BranchTimeService } from '../../common/services/branch-time.service';
import { NotificationsModule } from '../../notifications/notifications.module';
import { PublicSopController, SopController } from './sop.controller';
import { SopService } from './sop.service';
import { KitchenController } from './kitchen.controller';
import { KitchenService } from './kitchen.service';
import { KitchenSheetsService } from './kitchen-sheets.service';

@Module({
  imports: [NotificationsModule],
  controllers: [SopController, KitchenController, PublicSopController],
  providers: [
    SopService,
    KitchenService,
    KitchenSheetsService,
    BranchAccessService,
    BranchTimeService,
  ],
  exports: [SopService, KitchenService],
})
export class SopModule {}
