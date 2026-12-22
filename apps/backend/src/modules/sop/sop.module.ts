import { Module } from '@nestjs/common';
import { BranchAccessService } from '../../common/services/branch-access.service';
import { BranchTimeService } from '../../common/services/branch-time.service';
import { NotificationsModule } from '../../notifications/notifications.module';
import { PublicSopController, SopController } from './sop.controller';
import { SopService } from './sop.service';
import { CommunityController } from './community.controller';
import { CommunityService } from './community.service';
import { KitchenController } from './kitchen.controller';
import { KitchenService } from './kitchen.service';
import { KitchenSheetsService } from './kitchen-sheets.service';
import { RatesService } from './rates.service';
import { MenuLinkService } from './menu-link.service';

@Module({
  imports: [NotificationsModule],
  controllers: [
    CommunityController,
    SopController,
    KitchenController,
    PublicSopController,
  ],
  providers: [
    SopService,
    KitchenService,
    KitchenSheetsService,
    CommunityService,
    RatesService,
    MenuLinkService,
    BranchAccessService,
    BranchTimeService,
  ],
  exports: [SopService, KitchenService],
})
export class SopModule {}
