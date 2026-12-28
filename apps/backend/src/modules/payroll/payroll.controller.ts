import {
  Body,
  Controller,
  Delete,
  Get,
  Ip,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  empDaySchema,
  empLedgerSchema,
  employeeSchema,
  payAdjustmentsSchema,
  payRunPaidSchema,
  payRunSchema,
  punchEditSchema,
  punchPinSchema,
  punchRuleSchema,
  punchSelfSchema,
  type EmpDayDto,
  type EmpLedgerDto,
  type EmployeeDto,
  type PayRunDto,
  type PunchEditDto,
  type PunchLocation,
  type PunchRuleDto,
  type SessionUser,
} from '@nodedr-restaurant/types';
import { z } from 'zod';
import { AuditAction } from '../../audit/audit-action';
import { Auth } from '../../common/decorators/auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { BranchAccessService } from '../../common/services/branch-access.service';
import { PayrollService } from './payroll.service';

const ymd = /^\d{4}-\d{2}-\d{2}$/;

@ApiTags('payroll')
@Controller('v1/payroll')
export class PayrollController {
  constructor(
    private readonly payroll: PayrollService,
    private readonly branchAccess: BranchAccessService,
  ) {}

  private access(u: SessionUser, branchId: string) {
    return this.branchAccess.assertAccess(u.restaurantId, branchId);
  }

  // --- Punch in / out (any signed-in staff) ---

  @Auth()
  @Get('punch/me')
  async myPunch(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
  ) {
    await this.access(u, branchId);
    return this.payroll.myPunch(branchId, u.id);
  }

  @Auth()
  @Post('punch/me')
  async punchSelf(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Ip() ip: string,
    @Body(new ZodValidationPipe(punchSelfSchema))
    dto: { location?: PunchLocation },
  ) {
    await this.access(u, branchId);
    return this.payroll.punchSelf(branchId, u.id, {
      ip,
      location: dto?.location,
    });
  }

  /** The shared punch screen (a tablet at the door): any staff login, then a PIN. */
  @Auth()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('punch/pin')
  async punchPin(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Ip() ip: string,
    @Body(new ZodValidationPipe(punchPinSchema))
    dto: { pin: string; location?: PunchLocation },
  ) {
    await this.access(u, branchId);
    return this.payroll.punchPin(branchId, dto.pin, {
      ip,
      location: dto.location,
    });
  }

  // --- Where staff may punch (owner) ---

  @Auth('payroll.manage')
  @Get('punch-rule')
  async punchRule(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Ip() ip: string,
  ) {
    await this.access(u, branchId);
    return this.payroll.getPunchRule(branchId, ip);
  }

  @Auth('payroll.manage')
  @Put('punch-rule')
  async setPunchRule(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(punchRuleSchema)) dto: PunchRuleDto,
  ) {
    await this.access(u, branchId);
    return this.payroll.setPunchRule(branchId, dto);
  }

  // --- Employees ---

  @Auth('payroll.manage')
  @Get('employees')
  async employees(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Query('all') all?: string,
  ) {
    await this.access(u, branchId);
    return this.payroll.listEmployees(branchId, all === '1');
  }

  @Auth('payroll.manage')
  @Get('employees/linkable-users')
  async linkable(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
  ) {
    await this.access(u, branchId);
    return this.payroll.linkableUsers(branchId);
  }

  @Auth('payroll.manage')
  @Get('employees/:id')
  async employee(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.access(u, branchId);
    return this.payroll.getEmployee(branchId, id);
  }

  @Auth('payroll.manage')
  @AuditAction('payroll.employee_created', 'Employee')
  @Post('employees')
  async createEmployee(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(employeeSchema)) dto: EmployeeDto,
  ) {
    await this.access(u, branchId);
    return this.payroll.createEmployee(branchId, dto);
  }

  @Auth('payroll.manage')
  @AuditAction('payroll.employee_updated', 'Employee')
  @Put('employees/:id')
  async updateEmployee(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(employeeSchema)) dto: EmployeeDto,
  ) {
    await this.access(u, branchId);
    return this.payroll.updateEmployee(branchId, id, dto);
  }

  @Auth('payroll.manage')
  @AuditAction('payroll.employee_deleted', 'Employee')
  @Delete('employees/:id')
  async deleteEmployee(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.access(u, branchId);
    return this.payroll.deleteEmployee(branchId, id);
  }

  // --- Attendance ---

  @Auth('payroll.manage')
  @Get('attendance')
  async attendance(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    await this.access(u, branchId);
    const q = z
      .object({ from: z.string().regex(ymd), to: z.string().regex(ymd) })
      .refine(
        (v) =>
          v.to >= v.from &&
          Date.parse(v.to) - Date.parse(v.from) <= 62 * 86_400_000,
        'Pick up to two months',
      )
      .parse({ from, to });
    return this.payroll.attendance(branchId, q.from, q.to);
  }

  @Auth('payroll.manage')
  @AuditAction('payroll.punch_added', 'EmpPunch')
  @Post('punches')
  async addPunch(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(punchEditSchema)) dto: PunchEditDto,
  ) {
    await this.access(u, branchId);
    return this.payroll.addPunch(branchId, u.id, dto);
  }

  @Auth('payroll.manage')
  @AuditAction('payroll.punch_edited', 'EmpPunch')
  @Put('punches/:id')
  async editPunch(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(punchEditSchema)) dto: PunchEditDto,
  ) {
    await this.access(u, branchId);
    return this.payroll.editPunch(branchId, u.id, id, dto);
  }

  @Auth('payroll.manage')
  @AuditAction('payroll.punch_deleted', 'EmpPunch')
  @Delete('punches/:id')
  async deletePunch(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.access(u, branchId);
    return this.payroll.deletePunch(branchId, id);
  }

  @Auth('payroll.manage')
  @Put('days')
  async setDay(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(empDaySchema)) dto: EmpDayDto,
  ) {
    await this.access(u, branchId);
    return this.payroll.setDay(branchId, dto);
  }

  // --- Advances, bonuses, fines, dues ---

  @Auth('payroll.manage')
  @AuditAction('payroll.ledger_added', 'EmpLedger')
  @Post('ledger')
  async addLedger(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(empLedgerSchema)) dto: EmpLedgerDto,
  ) {
    await this.access(u, branchId);
    return this.payroll.addLedger(branchId, u.id, dto);
  }

  @Auth('payroll.manage')
  @AuditAction('payroll.ledger_deleted', 'EmpLedger')
  @Delete('ledger/:id')
  async deleteLedger(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.access(u, branchId);
    return this.payroll.deleteLedger(branchId, id);
  }

  // --- Payroll runs ---

  @Auth('payroll.manage')
  @Get('runs')
  async runs(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
  ) {
    await this.access(u, branchId);
    return this.payroll.listRuns(branchId);
  }

  @Auth('payroll.manage')
  @Get('runs/:id')
  async run(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.access(u, branchId);
    return this.payroll.getRun(branchId, id);
  }

  @Auth('payroll.manage')
  @AuditAction('payroll.run_created', 'PayRun')
  @Post('runs')
  async createRun(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body(new ZodValidationPipe(payRunSchema)) dto: PayRunDto,
  ) {
    await this.access(u, branchId);
    return this.payroll.createRun(branchId, u.id, dto);
  }

  @Auth('payroll.manage')
  @Post('runs/:id/recalculate')
  async recalc(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.access(u, branchId);
    return this.payroll.recalculate(branchId, id);
  }

  @Auth('payroll.manage')
  @Put('runs/:id/lines/:lineId/adjustments')
  async adjust(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Param('lineId') lineId: string,
    @Body(new ZodValidationPipe(payAdjustmentsSchema))
    dto: z.infer<typeof payAdjustmentsSchema>,
  ) {
    await this.access(u, branchId);
    return this.payroll.setAdjustments(branchId, id, lineId, dto.adjustments);
  }

  @Auth('payroll.manage')
  @Delete('runs/:id/lines/:lineId')
  async removeLine(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Param('lineId') lineId: string,
  ) {
    await this.access(u, branchId);
    return this.payroll.removeLine(branchId, id, lineId);
  }

  @Auth('payroll.manage')
  @AuditAction('payroll.run_finalized', 'PayRun')
  @Post('runs/:id/finalize')
  async finalize(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.access(u, branchId);
    return this.payroll.finalize(branchId, id);
  }

  @Auth('payroll.manage')
  @AuditAction('payroll.run_reopened', 'PayRun')
  @Post('runs/:id/reopen')
  async reopen(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.access(u, branchId);
    return this.payroll.reopen(branchId, id);
  }

  @Auth('payroll.manage')
  @AuditAction('payroll.run_paid', 'PayRun')
  @Post('runs/:id/paid')
  async paid(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(payRunPaidSchema))
    dto: z.infer<typeof payRunPaidSchema>,
  ) {
    await this.access(u, branchId);
    return this.payroll.markPaid(branchId, id, dto.paidVia, dto.paidOn);
  }

  @Auth('payroll.manage')
  @AuditAction('payroll.run_deleted', 'PayRun')
  @Delete('runs/:id')
  async deleteRun(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    await this.access(u, branchId);
    return this.payroll.deleteRun(branchId, id);
  }

  @Auth('payroll.manage')
  @Get('payslips/:lineId')
  async payslip(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('lineId') lineId: string,
  ) {
    await this.access(u, branchId);
    return this.payroll.payslip(branchId, lineId);
  }
}
