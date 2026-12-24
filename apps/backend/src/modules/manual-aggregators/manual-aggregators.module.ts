import { Module } from '@nestjs/common';
import { BranchAccessService } from '../../common/services/branch-access.service';
import { BranchTimeService } from '../../common/services/branch-time.service';
import { ManualAggregatorsController } from './manual-aggregators.controller';
import { ManualAggregatorsService } from './manual-aggregators.service';

/** Food apps (Zomato, Swiggy...) entered by hand until they are integrated. */
@Module({
  controllers: [ManualAggregatorsController],
  providers: [ManualAggregatorsService, BranchAccessService, BranchTimeService],
})
export class ManualAggregatorsModule {}
