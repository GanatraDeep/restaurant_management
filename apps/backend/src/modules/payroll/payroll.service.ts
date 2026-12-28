import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHmac } from 'crypto';
import { Prisma } from '@prisma/client';
import type {
  EmpDayDto,
  EmpLedgerDto,
  EmployeeDto,
  PayRunDto,
  PunchEditDto,
  PunchLocation,
  PunchNetwork,
  PunchRule,
  PunchRuleDto,
} from '@nodedr-restaurant/types';
import { localDate, zonedRange } from '../../common/time';
import { BranchTimeService } from '../../common/services/branch-time.service';
import { PrismaService } from '../../prisma/prisma.service';
import { assertPunchPlace, normaliseIp, type PunchPlace } from './punch-place';
import {
  computePay,
  round2,
  type Adjustment,
  type DayKind,
  type OpenLedgerItem,
  type PayComponent,
} from './pay.calc';

const day = (d: string) => new Date(`${d}T00:00:00.000Z`);
const ymd = (d: Date | null | undefined) =>
  d ? d.toISOString().slice(0, 10) : null;
const num = (d: Prisma.Decimal | number | null | undefined) => Number(d ?? 0);
/** A punch left open longer than this is a forgotten punch-out. */
const STALE_PUNCH_HOURS = 18;

type EmployeeRow = Prisma.EmployeeGetPayload<object>;

@Injectable()
export class PayrollService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly time: BranchTimeService,
  ) {}

  // PINs are 4-6 digits, so a slow hash buys nothing; a keyed hash lets the
  // punch screen find the person in one lookup and keeps PINs unique.
  private pinHash(branchId: string, pin: string) {
    return createHmac('sha256', process.env.JWT_SECRET || 'rasoi-pin')
      .update(`${branchId}:${pin}`)
      .digest('hex');
  }

  private async employee(branchId: string, id: string) {
    const e = await this.prisma.employee.findFirst({ where: { id, branchId } });
    if (!e) throw new NotFoundException('Employee not found');
    return e;
  }

  // --- Employees ------------------------------------------------------------

  async listEmployees(branchId: string, all = false) {
    const rows = await this.prisma.employee.findMany({
      where: { branchId, ...(all ? {} : { isActive: true }) },
      include: {
        user: { select: { id: true, name: true, email: true } },
        punches: { where: { outAt: null }, take: 1, orderBy: { inAt: 'desc' } },
      },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });
    const balances = await this.advanceBalances(rows.map((r) => r.id));
    return rows.map(({ pinHash, punches, ...e }) => ({
      ...e,
      hasPin: !!pinHash,
      openPunch: punches[0] ?? null,
      advanceDue: balances.get(e.id) ?? 0,
    }));
  }

  async getEmployee(branchId: string, id: string) {
    const e = await this.prisma.employee.findFirst({
      where: { id, branchId },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    if (!e) throw new NotFoundException('Employee not found');
    const { pinHash, ...rest } = e;
    const [ledger, lines] = await Promise.all([
      this.ledgerFor(id),
      this.prisma.payRunLine.findMany({
        where: { employeeId: id },
        include: {
          run: {
            select: {
              id: true,
              name: true,
              periodStart: true,
              periodEnd: true,
              status: true,
            },
          },
        },
        orderBy: { run: { periodStart: 'desc' } },
        take: 24,
      }),
    ]);
    return {
      ...rest,
      hasPin: !!pinHash,
      ledger,
      advanceDue: ledger.advanceDue,
      payslips: lines.map((l) => ({
        lineId: l.id,
        run: l.run,
        gross: num(l.gross),
        deductions: num(l.deductions),
        net: num(l.net),
      })),
    };
  }

  /** Staff logins in this branch not yet linked to an employee. */
  async linkableUsers(branchId: string) {
    const links = await this.prisma.userBranch.findMany({
      where: { branchId, user: { isActive: true, employeeProfile: null } },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    return links.map((l) => l.user);
  }

  private async employeeData(
    branchId: string,
    dto: EmployeeDto,
    selfId?: string,
  ) {
    if (dto.userId) {
      const link = await this.prisma.userBranch.findFirst({
        where: { branchId, userId: dto.userId },
      });
      if (!link)
        throw new BadRequestException('That login is not in this branch');
      const taken = await this.prisma.employee.findFirst({
        where: { userId: dto.userId, NOT: selfId ? { id: selfId } : undefined },
      });
      if (taken)
        throw new BadRequestException(
          `That login is already linked to ${taken.name}`,
        );
    }
    let pinHash: string | null | undefined;
    if (dto.pin !== undefined) {
      if (dto.pin === '') pinHash = null;
      else {
        pinHash = this.pinHash(branchId, dto.pin);
        const clash = await this.prisma.employee.findFirst({
          where: {
            branchId,
            pinHash,
            NOT: selfId ? { id: selfId } : undefined,
          },
        });
        if (clash)
          throw new BadRequestException(
            'Another employee already uses that PIN',
          );
      }
    }
    if (dto.joinedOn && dto.leftOn && dto.leftOn < dto.joinedOn)
      throw new BadRequestException('Leaving date is before the joining date');
    const { pin: _pin, joinedOn, leftOn, components, ...rest } = dto;
    void _pin;
    return {
      ...rest,
      components: components as unknown as Prisma.InputJsonValue,
      joinedOn: joinedOn ? day(joinedOn) : null,
      leftOn: leftOn ? day(leftOn) : null,
      ...(pinHash !== undefined ? { pinHash } : {}),
    };
  }

  async createEmployee(branchId: string, dto: EmployeeDto) {
    const data = await this.employeeData(branchId, dto);
    const e = await this.prisma.employee.create({
      data: { ...data, branchId },
    });
    return this.getEmployee(branchId, e.id);
  }

  async updateEmployee(branchId: string, id: string, dto: EmployeeDto) {
    await this.employee(branchId, id);
    const data = await this.employeeData(branchId, dto, id);
    await this.prisma.employee.update({ where: { id }, data });
    return this.getEmployee(branchId, id);
  }

  async deleteEmployee(branchId: string, id: string) {
    await this.employee(branchId, id);
    const paid = await this.prisma.payRunLine.count({
      where: { employeeId: id },
    });
    if (paid) {
      // Payslips must keep their person: switch off instead.
      await this.prisma.employee.update({
        where: { id },
        data: { isActive: false },
      });
      return { ok: true, deactivated: true };
    }
    await this.prisma.employee.delete({ where: { id } });
    return { ok: true, deactivated: false };
  }

  // --- Punch in / out -------------------------------------------------------

  async myPunch(branchId: string, userId: string) {
    const [e, place] = await Promise.all([
      this.prisma.employee.findFirst({
        where: { branchId, userId, isActive: true },
      }),
      this.punchPlace(branchId),
    ]);
    // What the punch screen needs to know before punching.
    const rule = { rule: place.rule, needsLocation: place.rule === 'RADIUS' };
    if (!e) return { employee: null, open: null, today: [], rule };
    return {
      employee: { id: e.id, name: e.name, designation: e.designation },
      ...(await this.punchState(branchId, e.id)),
      rule,
    };
  }

  // --- Where staff may punch (owner) ------------------------------------------

  private async punchPlace(branchId: string): Promise<PunchPlace> {
    const b = await this.prisma.branch.findUniqueOrThrow({
      where: { id: branchId },
      select: {
        punchRule: true,
        punchLat: true,
        punchLng: true,
        punchRadiusM: true,
        punchNetworks: true,
      },
    });
    return {
      rule: (['ANY', 'WIFI', 'RADIUS'].includes(b.punchRule)
        ? b.punchRule
        : 'ANY') as PunchRule,
      lat: b.punchLat,
      lng: b.punchLng,
      radiusM: b.punchRadiusM,
      networks: Array.isArray(b.punchNetworks)
        ? (b.punchNetworks as unknown as PunchNetwork[])
        : [],
    };
  }

  /** The rule, plus the address this device is on (to add it as the kitchen Wi-Fi). */
  async getPunchRule(branchId: string, ip: string | null | undefined) {
    const [place, b] = await Promise.all([
      this.punchPlace(branchId),
      this.prisma.branch.findUniqueOrThrow({
        where: { id: branchId },
        select: { geoLat: true, geoLng: true },
      }),
    ]);
    return {
      ...place,
      yourIp: normaliseIp(ip),
      // The QR ordering location, offered as a starting point.
      restaurantLat: b.geoLat,
      restaurantLng: b.geoLng,
    };
  }

  async setPunchRule(branchId: string, dto: PunchRuleDto) {
    const networks: PunchNetwork[] = [];
    for (const n of dto.networks) {
      const ip = normaliseIp(n.ip);
      if (!ip)
        throw new BadRequestException(`"${n.ip}" is not an internet address`);
      if (!networks.some((x) => x.ip === ip))
        networks.push({ ip, ...(n.label ? { label: n.label } : {}) });
    }
    await this.prisma.branch.update({
      where: { id: branchId },
      data: {
        punchRule: dto.rule,
        punchLat: dto.lat ?? null,
        punchLng: dto.lng ?? null,
        punchRadiusM: dto.radiusM,
        punchNetworks: networks,
      },
    });
    return this.getPunchRule(branchId, null);
  }

  private async punchState(branchId: string, employeeId: string) {
    const tz = await this.time.tzForBranch(branchId);
    const today = localDate(new Date(), tz);
    const r = zonedRange(today, today, tz);
    const [open, todays] = await Promise.all([
      this.prisma.empPunch.findFirst({
        where: { employeeId, outAt: null },
        orderBy: { inAt: 'desc' },
      }),
      this.prisma.empPunch.findMany({
        where: { employeeId, inAt: { gte: r.gte, lt: r.lt } },
        orderBy: { inAt: 'asc' },
      }),
    ]);
    return { open, today: todays };
  }

  private async toggle(
    branchId: string,
    e: EmployeeRow,
    source: 'SELF' | 'PIN',
  ) {
    const open = await this.prisma.empPunch.findFirst({
      where: { employeeId: e.id, outAt: null },
      orderBy: { inAt: 'desc' },
    });
    const now = new Date();
    let action: 'IN' | 'OUT';
    let punch: Prisma.EmpPunchGetPayload<object>;
    if (
      open &&
      now.getTime() - open.inAt.getTime() < STALE_PUNCH_HOURS * 3_600_000
    ) {
      punch = await this.prisma.empPunch.update({
        where: { id: open.id },
        data: { outAt: now },
      });
      action = 'OUT';
    } else {
      // A punch left open from an earlier day stays open for the owner to fix.
      punch = await this.prisma.empPunch.create({
        data: { branchId, employeeId: e.id, inAt: now, source },
      });
      action = 'IN';
    }
    return {
      action,
      punch,
      employee: { id: e.id, name: e.name, designation: e.designation },
      forgotten: open && action === 'IN' ? open : null,
    };
  }

  async punchSelf(
    branchId: string,
    userId: string,
    from: { ip?: string | null; location?: PunchLocation },
  ) {
    const e = await this.prisma.employee.findFirst({
      where: { branchId, userId, isActive: true },
    });
    if (!e)
      throw new BadRequestException(
        'Your login is not linked to an employee here yet - ask the owner to link it in Staff',
      );
    assertPunchPlace(await this.punchPlace(branchId), from);
    return this.toggle(branchId, e, 'SELF');
  }

  async punchPin(
    branchId: string,
    pin: string,
    from: { ip?: string | null; location?: PunchLocation },
  ) {
    // Checked before the PIN, so a punch from outside reveals nothing about PINs.
    assertPunchPlace(await this.punchPlace(branchId), from);
    const e = await this.prisma.employee.findFirst({
      where: { branchId, isActive: true, pinHash: this.pinHash(branchId, pin) },
    });
    if (!e) throw new BadRequestException('Wrong PIN');
    return this.toggle(branchId, e, 'PIN');
  }

  // --- Attendance (owner) ---------------------------------------------------

  async attendance(branchId: string, from: string, to: string) {
    const tz = await this.time.tzForBranch(branchId);
    const r = zonedRange(from, to, tz);
    const [employees, punches, days] = await Promise.all([
      this.prisma.employee.findMany({
        where: { branchId, isActive: true },
        select: {
          id: true,
          name: true,
          designation: true,
          weeklyOffs: true,
          shiftHours: true,
        },
        orderBy: { name: 'asc' },
      }),
      this.prisma.empPunch.findMany({
        where: {
          branchId,
          OR: [
            { inAt: { gte: r.gte, lt: r.lt } },
            { outAt: null, inAt: { lt: r.lt } },
          ],
        },
        orderBy: { inAt: 'asc' },
      }),
      this.prisma.empDay.findMany({
        where: {
          employee: { branchId },
          date: { gte: day(from), lte: day(to) },
        },
      }),
    ]);
    return {
      employees,
      punches: punches.map((p) => ({ ...p, date: localDate(p.inAt, tz) })),
      days: days.map((d) => ({ ...d, date: ymd(d.date) })),
    };
  }

  async addPunch(branchId: string, userId: string, dto: PunchEditDto) {
    await this.employee(branchId, dto.employeeId);
    const inAt = new Date(dto.inAt);
    const outAt = dto.outAt ? new Date(dto.outAt) : null;
    this.checkPunch(inAt, outAt);
    return this.prisma.empPunch.create({
      data: {
        branchId,
        employeeId: dto.employeeId,
        inAt,
        outAt,
        note: dto.note,
        source: 'MANUAL',
        editedById: userId,
      },
    });
  }

  async editPunch(
    branchId: string,
    userId: string,
    id: string,
    dto: PunchEditDto,
  ) {
    const p = await this.prisma.empPunch.findFirst({ where: { id, branchId } });
    if (!p) throw new NotFoundException('Punch not found');
    const inAt = new Date(dto.inAt);
    const outAt = dto.outAt ? new Date(dto.outAt) : null;
    this.checkPunch(inAt, outAt);
    return this.prisma.empPunch.update({
      where: { id },
      data: { inAt, outAt, note: dto.note, editedById: userId },
    });
  }

  async deletePunch(branchId: string, id: string) {
    const p = await this.prisma.empPunch.findFirst({ where: { id, branchId } });
    if (!p) throw new NotFoundException('Punch not found');
    await this.prisma.empPunch.delete({ where: { id } });
    return { ok: true };
  }

  private checkPunch(inAt: Date, outAt: Date | null) {
    if (outAt && outAt <= inAt)
      throw new BadRequestException('Punch out must be after punch in');
    if (outAt && outAt.getTime() - inAt.getTime() > 24 * 3_600_000)
      throw new BadRequestException('A punch cannot be longer than 24 hours');
  }

  async setDay(branchId: string, dto: EmpDayDto) {
    await this.employee(branchId, dto.employeeId);
    const where = {
      employeeId_date: { employeeId: dto.employeeId, date: day(dto.date) },
    };
    if (!dto.kind) {
      await this.prisma.empDay.deleteMany({
        where: { employeeId: dto.employeeId, date: day(dto.date) },
      });
      return { ok: true };
    }
    return this.prisma.empDay.upsert({
      where,
      create: {
        employeeId: dto.employeeId,
        date: day(dto.date),
        kind: dto.kind,
        note: dto.note,
      },
      update: { kind: dto.kind, note: dto.note },
    });
  }

  // --- Advances, bonuses, fines, dues ---------------------------------------

  private async advanceBalances(employeeIds: string[]) {
    const out = new Map<string, number>();
    if (!employeeIds.length) return out;
    const rows = await this.prisma.empLedger.groupBy({
      by: ['employeeId', 'type'],
      where: {
        employeeId: { in: employeeIds },
        type: { in: ['ADVANCE', 'RECOVERY'] },
      },
      _sum: { amount: true },
    });
    for (const r of rows) {
      const sign = r.type === 'ADVANCE' ? 1 : -1;
      out.set(
        r.employeeId,
        round2((out.get(r.employeeId) ?? 0) + sign * num(r._sum.amount)),
      );
    }
    return out;
  }

  async ledgerFor(employeeId: string) {
    const rows = await this.prisma.empLedger.findMany({
      where: { employeeId },
      include: { run: { select: { id: true, name: true } } },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 300,
    });
    const recovered = new Map<string, number>();
    for (const r of rows)
      if (r.type === 'RECOVERY' && r.refId)
        recovered.set(
          r.refId,
          round2((recovered.get(r.refId) ?? 0) + num(r.amount)),
        );
    const items = rows.map((r) => ({
      ...r,
      date: ymd(r.date),
      amount: num(r.amount),
      installment: r.installment === null ? null : num(r.installment),
      outstanding:
        r.type === 'ADVANCE'
          ? round2(num(r.amount) - (recovered.get(r.id) ?? 0))
          : undefined,
    }));
    const advanceDue = round2(
      items
        .filter((i) => i.type === 'ADVANCE')
        .reduce((s, i) => s + (i.outstanding ?? 0), 0),
    );
    return { items, advanceDue };
  }

  async addLedger(branchId: string, userId: string, dto: EmpLedgerDto) {
    await this.employee(branchId, dto.employeeId);
    return this.prisma.empLedger.create({
      data: {
        employeeId: dto.employeeId,
        date: day(dto.date),
        type: dto.type,
        amount: dto.amount,
        installment: dto.type === 'ADVANCE' ? (dto.installment ?? null) : null,
        note: dto.note,
        createdById: userId,
      },
    });
  }

  async deleteLedger(branchId: string, id: string) {
    const row = await this.prisma.empLedger.findFirst({
      where: { id, employee: { branchId } },
    });
    if (!row) throw new NotFoundException('Entry not found');
    if (row.runId || row.type === 'RECOVERY')
      throw new BadRequestException(
        'Settled in a payroll - reopen that payroll to change it',
      );
    const recovered = await this.prisma.empLedger.count({
      where: { refId: id },
    });
    if (recovered)
      throw new BadRequestException(
        'Part of this advance is already recovered in a payroll',
      );
    await this.prisma.empLedger.delete({ where: { id } });
    return { ok: true };
  }

  /** Open items that a payroll ending on `periodEnd` should settle. */
  private async openLedger(employeeIds: string[], periodEnd: string) {
    const rows = await this.prisma.empLedger.findMany({
      where: {
        employeeId: { in: employeeIds },
        runId: null,
        type: { not: 'RECOVERY' },
        date: { lte: day(periodEnd) },
      },
      orderBy: { date: 'asc' },
    });
    const advIds = rows.filter((r) => r.type === 'ADVANCE').map((r) => r.id);
    const rec = advIds.length
      ? await this.prisma.empLedger.groupBy({
          by: ['refId'],
          where: { refId: { in: advIds } },
          _sum: { amount: true },
        })
      : [];
    const recovered = new Map(rec.map((r) => [r.refId!, num(r._sum.amount)]));
    const out = new Map<string, OpenLedgerItem[]>();
    for (const r of rows) {
      const amount =
        r.type === 'ADVANCE'
          ? round2(num(r.amount) - (recovered.get(r.id) ?? 0))
          : num(r.amount);
      if (amount <= 0) continue;
      const list = out.get(r.employeeId) ?? [];
      list.push({
        id: r.id,
        type: r.type as OpenLedgerItem['type'],
        date: ymd(r.date)!,
        note: r.note,
        amount,
        installment: r.installment === null ? null : num(r.installment),
      });
      out.set(r.employeeId, list);
    }
    return out;
  }

  // --- Payroll runs ---------------------------------------------------------

  listRuns(branchId: string) {
    return this.prisma.payRun.findMany({
      where: { branchId },
      include: { _count: { select: { lines: true } } },
      orderBy: [{ periodStart: 'desc' }, { createdAt: 'desc' }],
      take: 100,
    });
  }

  async getRun(branchId: string, id: string) {
    const run = await this.prisma.payRun.findFirst({
      where: { id, branchId },
      include: {
        lines: {
          include: {
            employee: {
              select: {
                id: true,
                name: true,
                code: true,
                designation: true,
                bankAccount: true,
                ifsc: true,
                upiId: true,
              },
            },
          },
          orderBy: { employee: { name: 'asc' } },
        },
      },
    });
    if (!run) throw new NotFoundException('Payroll not found');
    return run;
  }

  /** Works out every line from punches, marks, the ledger and pay profiles. */
  private async calculate(
    branchId: string,
    periodStart: string,
    periodEnd: string,
    employees: EmployeeRow[],
    roundNet: boolean,
    adjustments: Map<string, Adjustment[]>,
  ) {
    const tz = await this.time.tzForBranch(branchId);
    const r = zonedRange(periodStart, periodEnd, tz);
    const ids = employees.map((e) => e.id);
    const [punches, days, ledger] = await Promise.all([
      this.prisma.empPunch.findMany({
        where: {
          employeeId: { in: ids },
          inAt: { lt: r.lt },
          OR: [{ outAt: null }, { outAt: { gt: r.gte } }],
        },
      }),
      this.prisma.empDay.findMany({
        where: {
          employeeId: { in: ids },
          date: { gte: day(periodStart), lte: day(periodEnd) },
        },
      }),
      this.openLedger(ids, periodEnd),
    ]);
    return employees.map((e) => {
      const warnings: string[] = [];
      const hoursByDay: Record<string, number> = {};
      for (const p of punches.filter((x) => x.employeeId === e.id)) {
        if (!p.outAt) {
          if (p.inAt < r.gte) continue;
          warnings.push(
            `Punched in ${localDate(p.inAt, tz)} with no punch out - not counted`,
          );
          continue;
        }
        const s = Math.max(p.inAt.getTime(), r.gte.getTime());
        const end = Math.min(p.outAt.getTime(), r.lt.getTime());
        if (end <= s) continue;
        const d = localDate(new Date(s), tz);
        hoursByDay[d] = round2((hoursByDay[d] ?? 0) + (end - s) / 3_600_000);
        if ((end - s) / 3_600_000 > 16)
          warnings.push(`${d}: a punch of over 16 hours`);
      }
      const marks: Record<string, DayKind> = {};
      for (const d of days.filter((x) => x.employeeId === e.id))
        marks[ymd(d.date)!] = d.kind;
      if (!(num(e.rate) > 0)) warnings.push('No pay rate set');
      const result = computePay({
        periodStart,
        periodEnd,
        roundNet,
        hoursByDay,
        marks,
        ledger: ledger.get(e.id) ?? [],
        adjustments: adjustments.get(e.id) ?? [],
        profile: {
          payType: e.payType,
          rate: num(e.rate),
          monthDays: e.monthDays,
          weeklyOffs: e.weeklyOffs,
          deductAbsent: e.deductAbsent,
          shiftHours: num(e.shiftHours),
          overtimeRate: num(e.overtimeRate),
          pfEnabled: e.pfEnabled,
          pfPercent: num(e.pfPercent),
          pfEmployerPercent: num(e.pfEmployerPercent),
          pfWageCap: num(e.pfWageCap),
          esiEnabled: e.esiEnabled,
          esiPercent: num(e.esiPercent),
          esiEmployerPercent: num(e.esiEmployerPercent),
          tdsPercent: num(e.tdsPercent),
          professionalTax: num(e.professionalTax),
          insurance: num(e.insurance),
          components: (e.components as unknown as PayComponent[]) ?? [],
          joinedOn: ymd(e.joinedOn),
          leftOn: ymd(e.leftOn),
        },
      });
      return {
        employee: e,
        result,
        warnings: [...warnings, ...result.warnings],
      };
    });
  }

  private lineData(
    c: Awaited<ReturnType<PayrollService['calculate']>>[number],
    adjustments: Adjustment[],
  ) {
    const { employee: e, result: x, warnings } = c;
    const json = (v: unknown) => v as Prisma.InputJsonValue;
    return {
      employeeId: e.id,
      payType: e.payType,
      rate: e.rate,
      periodDays: x.periodDays,
      payableDays: x.payableDays,
      presentDays: x.presentDays,
      hours: x.hours,
      overtimeHours: x.overtimeHours,
      gross: x.gross,
      deductions: x.deductions,
      net: x.net,
      employerCost: x.employerCost,
      earnings: json(x.earnings),
      deductionItems: json(x.deductionItems),
      employer: json(x.employer),
      attendance: json(x.attendance),
      adjustments: json(adjustments),
      warnings,
    };
  }

  private totals(
    lines: {
      gross: number;
      deductions: number;
      net: number;
      employerCost: number;
    }[],
  ) {
    const sum = (k: 'gross' | 'deductions' | 'net' | 'employerCost') =>
      round2(lines.reduce((s, l) => s + l[k], 0));
    return {
      totalGross: sum('gross'),
      totalDeductions: sum('deductions'),
      totalNet: sum('net'),
      totalEmployerCost: sum('employerCost'),
    };
  }

  async createRun(branchId: string, userId: string, dto: PayRunDto) {
    const employees = await this.prisma.employee.findMany({
      where: {
        branchId,
        isActive: true,
        ...(dto.employeeIds?.length ? { id: { in: dto.employeeIds } } : {}),
        AND: [
          {
            OR: [{ joinedOn: null }, { joinedOn: { lte: day(dto.periodEnd) } }],
          },
          { OR: [{ leftOn: null }, { leftOn: { gte: day(dto.periodStart) } }] },
        ],
      },
      orderBy: { name: 'asc' },
    });
    if (!employees.length)
      throw new BadRequestException(
        'No active employees for these dates - add staff first',
      );
    const already = await this.prisma.payRunLine.findMany({
      where: {
        employeeId: { in: employees.map((e) => e.id) },
        run: {
          branchId,
          periodStart: { lte: day(dto.periodEnd) },
          periodEnd: { gte: day(dto.periodStart) },
        },
      },
      include: {
        employee: { select: { name: true } },
        run: { select: { name: true } },
      },
    });
    if (already.length)
      throw new BadRequestException(
        `Already in a payroll for part of these dates: ${already
          .map((a) => `${a.employee.name} (${a.run.name})`)
          .join(', ')}. Pick other dates or staff, or delete that payroll.`,
      );
    const calc = await this.calculate(
      branchId,
      dto.periodStart,
      dto.periodEnd,
      employees,
      dto.roundNet,
      new Map(),
    );
    const lines = calc.map((c) => this.lineData(c, []));
    const run = await this.prisma.payRun.create({
      data: {
        branchId,
        name:
          dto.name?.trim() || this.defaultName(dto.periodStart, dto.periodEnd),
        periodStart: day(dto.periodStart),
        periodEnd: day(dto.periodEnd),
        roundNet: dto.roundNet,
        note: dto.note,
        createdById: userId,
        ...this.totals(calc.map((c) => c.result)),
        lines: { create: lines },
      },
    });
    return this.getRun(branchId, run.id);
  }

  private defaultName(start: string, end: string) {
    const s = new Date(`${start}T00:00:00Z`);
    const e = new Date(`${end}T00:00:00Z`);
    const lastDay = new Date(
      Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 1, 0),
    ).getUTCDate();
    const fmt = (d: Date, o: Intl.DateTimeFormatOptions) =>
      d.toLocaleDateString('en-IN', { timeZone: 'UTC', ...o });
    if (start === end)
      return `Payroll ${fmt(s, { day: 'numeric', month: 'short', year: 'numeric' })}`;
    if (
      s.getUTCDate() === 1 &&
      e.getUTCDate() === lastDay &&
      s.getUTCMonth() === e.getUTCMonth() &&
      s.getUTCFullYear() === e.getUTCFullYear()
    )
      return `Salary ${fmt(s, { month: 'long', year: 'numeric' })}`;
    return `Payroll ${fmt(s, { day: 'numeric', month: 'short' })} - ${fmt(e, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  }

  /** Recalculates a draft from the latest punches, profiles and ledger. */
  async recalculate(branchId: string, id: string) {
    const run = await this.getRun(branchId, id);
    if (run.status !== 'DRAFT')
      throw new BadRequestException('Reopen the payroll to recalculate it');
    await this.rebuild(run);
    return this.getRun(branchId, id);
  }

  private async rebuild(run: Awaited<ReturnType<PayrollService['getRun']>>) {
    const employees = await this.prisma.employee.findMany({
      where: { id: { in: run.lines.map((l) => l.employeeId) } },
    });
    const adj = new Map(
      run.lines.map((l) => [
        l.employeeId,
        (l.adjustments as unknown as Adjustment[]) ?? [],
      ]),
    );
    const calc = await this.calculate(
      run.branchId,
      ymd(run.periodStart)!,
      ymd(run.periodEnd)!,
      employees,
      run.roundNet,
      adj,
    );
    await this.prisma.$transaction([
      ...calc.map((c) =>
        this.prisma.payRunLine.update({
          where: {
            runId_employeeId: { runId: run.id, employeeId: c.employee.id },
          },
          data: this.lineData(c, adj.get(c.employee.id) ?? []),
        }),
      ),
      this.prisma.payRun.update({
        where: { id: run.id },
        data: this.totals(calc.map((c) => c.result)),
      }),
    ]);
    return calc;
  }

  async setAdjustments(
    branchId: string,
    runId: string,
    lineId: string,
    adjustments: Adjustment[],
  ) {
    const run = await this.getRun(branchId, runId);
    if (run.status !== 'DRAFT')
      throw new BadRequestException('Reopen the payroll to change it');
    const line = run.lines.find((l) => l.id === lineId);
    if (!line) throw new NotFoundException('Payslip not found');
    await this.prisma.payRunLine.update({
      where: { id: lineId },
      data: { adjustments: adjustments as unknown as Prisma.InputJsonValue },
    });
    return this.recalculate(branchId, runId);
  }

  async removeLine(branchId: string, runId: string, lineId: string) {
    const run = await this.getRun(branchId, runId);
    if (run.status !== 'DRAFT')
      throw new BadRequestException('Reopen the payroll to change it');
    if (run.lines.length <= 1)
      throw new BadRequestException('Delete the payroll instead');
    await this.prisma.payRunLine.deleteMany({ where: { id: lineId, runId } });
    return this.recalculate(branchId, runId);
  }

  /** Locks the run: recalculates once more, then settles the ledger. */
  async finalize(branchId: string, id: string) {
    const run = await this.getRun(branchId, id);
    if (run.status !== 'DRAFT')
      throw new BadRequestException('Already finalized');
    const calc = await this.rebuild(run);
    const recoveries: Prisma.EmpLedgerCreateManyInput[] = [];
    const settle: string[] = [];
    const end = run.periodEnd;
    for (const c of calc) {
      for (const item of [...c.result.earnings, ...c.result.deductionItems]) {
        if (!item.ledgerId) continue;
        if (item.code === 'ADVANCE')
          recoveries.push({
            employeeId: c.employee.id,
            date: end,
            type: 'RECOVERY',
            amount: item.amount,
            refId: item.ledgerId,
            runId: id,
            note: `Recovered in ${run.name}`,
          });
        else settle.push(item.ledgerId);
      }
    }
    await this.prisma.$transaction([
      this.prisma.empLedger.createMany({ data: recoveries }),
      this.prisma.empLedger.updateMany({
        where: { id: { in: settle }, runId: null },
        data: { runId: id },
      }),
      this.prisma.payRun.update({
        where: { id },
        data: { status: 'FINALIZED', finalizedAt: new Date() },
      }),
    ]);
    return this.getRun(branchId, id);
  }

  /** Back to draft: undoes the ledger settlement so it can be changed. */
  async reopen(branchId: string, id: string) {
    const run = await this.getRun(branchId, id);
    if (run.status === 'DRAFT') return run;
    await this.prisma.$transaction([
      this.prisma.empLedger.deleteMany({
        where: { runId: id, type: 'RECOVERY' },
      }),
      this.prisma.empLedger.updateMany({
        where: { runId: id },
        data: { runId: null },
      }),
      this.prisma.payRun.update({
        where: { id },
        data: {
          status: 'DRAFT',
          finalizedAt: null,
          paidAt: null,
          paidVia: null,
        },
      }),
    ]);
    return this.getRun(branchId, id);
  }

  async markPaid(
    branchId: string,
    id: string,
    paidVia?: string,
    paidOn?: string,
  ) {
    const run = await this.getRun(branchId, id);
    if (run.status === 'DRAFT')
      throw new BadRequestException('Finalize the payroll first');
    await this.prisma.payRun.update({
      where: { id },
      data: {
        status: 'PAID',
        paidAt: paidOn ? day(paidOn) : new Date(),
        paidVia: paidVia || null,
      },
    });
    return this.getRun(branchId, id);
  }

  async deleteRun(branchId: string, id: string) {
    const run = await this.getRun(branchId, id);
    if (run.status !== 'DRAFT')
      throw new BadRequestException('Reopen the payroll before deleting it');
    await this.prisma.payRun.delete({ where: { id } });
    return { ok: true };
  }

  /** One payslip with everything needed to print it. */
  async payslip(branchId: string, lineId: string) {
    const line = await this.prisma.payRunLine.findFirst({
      where: { id: lineId, run: { branchId } },
      include: {
        run: true,
        employee: true,
      },
    });
    if (!line) throw new NotFoundException('Payslip not found');
    const branch = await this.prisma.branch.findUniqueOrThrow({
      where: { id: branchId },
      include: { restaurant: { select: { name: true, logoUrl: true } } },
    });
    const { pinHash, ...employee } = line.employee;
    void pinHash;
    const ledger = await this.ledgerFor(line.employeeId);
    return {
      ...line,
      employee,
      advanceDueAfter: ledger.advanceDue,
      branch: {
        name: branch.name,
        address: branch.address,
        phone: branch.phone,
        gstNumber: branch.gstNumber,
        restaurantName: branch.restaurant.name,
        logoUrl: branch.restaurant.logoUrl,
      },
    };
  }
}
