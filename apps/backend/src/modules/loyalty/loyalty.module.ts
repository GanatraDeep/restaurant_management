import { Global, Module } from '@nestjs/common';
import { BranchAccessService } from '../../common/services/branch-access.service';
import { LoyaltyController } from './loyalty.controller';
import { LoyaltyService } from './loyalty.service';

// Global: checkout, customers, the QR menu and the storefront all earn or
// spend points through the same service.
@Global()
@Module({
  controllers: [LoyaltyController],
  providers: [LoyaltyService, BranchAccessService],
  exports: [LoyaltyService],
})
export class LoyaltyModule {}
