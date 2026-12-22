import { Module } from '@nestjs/common';
import { AuditModule } from '../../audit/audit.module';
import { BranchAccessService } from '../../common/services/branch-access.service';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { TestDataService } from './test-data.service';

@Module({
  imports: [AuditModule],
  controllers: [SettingsController],
  providers: [SettingsService, TestDataService, BranchAccessService],
})
export class SettingsModule {}
