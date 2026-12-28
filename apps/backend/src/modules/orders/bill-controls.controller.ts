import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Patch,
  UsePipes,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  updateBillControlsSchema,
  type SessionUser,
  type UpdateBillControlsDto,
} from '@nodedr-restaurant/types';
import { Auth } from '../../common/decorators/auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuditService } from '../../audit/audit.service';
import { BillControlsService, canApprove } from './bill-controls.service';

@ApiTags('orders')
@Controller('v1/bill-controls')
export class BillControlsController {
  constructor(
    private readonly controls: BillControlsService,
    private readonly audit: AuditService,
  ) {}

  // Any signed-in staff: the till needs to know what it will be asked for.
  @Auth()
  @Get()
  async get(@CurrentUser() user: SessionUser) {
    return {
      ...(await this.controls.get(user.restaurantId)),
      canApprove: canApprove(user),
    };
  }

  // Owner / administrator only, even if a role was given Manage Settings:
  // staff must not be able to switch their own safeguards off.
  @Auth('settings.manage')
  @Patch()
  @UsePipes(new ZodValidationPipe(updateBillControlsSchema))
  async update(@CurrentUser() user: SessionUser, @Body() body: unknown) {
    if (!['OWNER', 'ADMINISTRATOR'].includes(user.roleName)) {
      throw new ForbiddenException(
        'Only the owner or an administrator can change bill controls',
      );
    }
    const next = await this.controls.update(
      user.restaurantId,
      body as UpdateBillControlsDto,
    );
    await this.audit.record({
      userId: user.id,
      action: 'settings.bill_controls',
      entity: 'Restaurant',
      entityId: user.restaurantId,
      metadata: { ...next },
    });
    return { ...next, canApprove: canApprove(user) };
  }

  // Names for the approval dialog (no secrets).
  @Auth('orders.edit')
  @Get('approvers')
  approvers(@CurrentUser() user: SessionUser) {
    return this.controls.approvers(user.restaurantId);
  }
}
