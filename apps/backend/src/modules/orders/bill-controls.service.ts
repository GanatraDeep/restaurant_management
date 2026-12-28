import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Optional,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import {
  billControlsSchema,
  DEFAULT_BILL_CONTROLS,
  type BillApprovalDto,
  type BillControls,
  type SessionUser,
  type UpdateBillControlsDto,
} from '@nodedr-restaurant/types';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';

export const APPROVE_PERMISSION = 'orders.approve';

/** Who signs off: the owner / administrator, or a role given orders.approve. */
export function canApprove(user: {
  roleName: string;
  permissions: readonly string[];
}) {
  return (
    ['OWNER', 'ADMINISTRATOR'].includes(user.roleName) ||
    user.permissions.includes(APPROVE_PERMISSION)
  );
}

/** Settings saved on the restaurant, with anything missing switched off. */
export function readControls(raw: unknown): BillControls {
  const parsed = billControlsSchema
    .partial()
    .safeParse(raw && typeof raw === 'object' ? raw : {});
  return { ...DEFAULT_BILL_CONTROLS, ...(parsed.success ? parsed.data : {}) };
}

export interface Approver {
  id: string;
  name: string;
  /** Someone else's PIN / password was used (not the person at the till). */
  onBehalf: boolean;
}

/**
 * Per-restaurant safeguards on bills (Settings > Bill controls): a dish
 * removed after its KOT, a bill closed at ₹0, a discount above a limit. Off
 * unless the restaurant switches them on. When one applies, the person at the
 * till needs orders.approve, or an approver's PIN / password on the spot.
 */
@Injectable()
export class BillControlsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async get(restaurantId: string): Promise<BillControls> {
    const r = await this.prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { billControls: true },
    });
    return readControls(r?.billControls);
  }

  async forBranch(branchId: string): Promise<BillControls> {
    const b = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { restaurant: { select: { billControls: true } } },
    });
    return readControls(b?.restaurant.billControls);
  }

  async update(restaurantId: string, dto: UpdateBillControlsDto) {
    const next = { ...(await this.get(restaurantId)), ...dto };
    await this.prisma.restaurant.update({
      where: { id: restaurantId },
      data: { billControls: next },
    });
    return next;
  }

  /** People who can approve at this restaurant (for the PIN dialog). */
  async approvers(restaurantId: string) {
    const users = await this.prisma.user.findMany({
      where: {
        restaurantId,
        isActive: true,
        OR: [
          { role: { name: { in: ['OWNER', 'ADMINISTRATOR'] } } },
          {
            role: {
              permissions: {
                some: { permission: { key: APPROVE_PERMISSION } },
              },
            },
          },
        ],
      },
      select: { id: true, name: true, email: true, pinHash: true },
      orderBy: { name: 'asc' },
    });
    return users.map((u) => ({
      id: u.id,
      name: u.name || u.email || 'Staff',
      hasPin: !!u.pinHash,
    }));
  }

  /**
   * A reason when removing / lowering a dish, if the restaurant asks for one.
   * "staff" leaves out the owner and anyone who can approve.
   */
  requireReason(
    controls: BillControls,
    actor: SessionUser,
    reason: string | undefined,
  ) {
    if (reason?.trim()) return;
    const needed =
      controls.reasonFor === 'everyone' ||
      (controls.reasonFor === 'staff' && !canApprove(actor));
    if (needed) {
      throw new BadRequestException({
        message: 'Give a reason for removing or reducing this item',
        code: 'REASON_REQUIRED',
      });
    }
  }

  /**
   * `needs` lists what the restaurant holds back here (empty = nothing).
   * Returns who approved (the actor themself when they may), or throws
   * APPROVAL_REQUIRED so the till can ask for a PIN and send it again.
   */
  async authorize(
    actor: SessionUser,
    needs: string[],
    approval?: BillApprovalDto,
  ): Promise<Approver | null> {
    if (needs.length === 0) return null;
    if (canApprove(actor)) {
      return { id: actor.id, name: actor.name, onBehalf: false };
    }
    if (!approval) {
      throw new ForbiddenException({
        message: `Needs approval from the owner or a manager: ${needs.join('; ')}`,
        code: 'APPROVAL_REQUIRED',
        needs,
      });
    }
    const user = await this.prisma.user.findFirst({
      where: {
        id: approval.userId,
        restaurantId: actor.restaurantId,
        isActive: true,
      },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
      },
    });
    const perms = user?.role.permissions.map((p) => p.permission.key) ?? [];
    const ok =
      !!user &&
      canApprove({ roleName: user.role.name, permissions: perms }) &&
      ((!!user.pinHash &&
        /^\d{4,8}$/.test(approval.secret) &&
        (await bcrypt.compare(approval.secret, user.pinHash))) ||
        (!!user.passwordHash &&
          (await bcrypt.compare(approval.secret, user.passwordHash))));
    if (!ok || !user) {
      throw new ForbiddenException({
        message: 'Wrong PIN or password - not approved',
        code: 'APPROVAL_FAILED',
        needs,
      });
    }
    return {
      id: user.id,
      name: user.name || user.email || 'Approver',
      onBehalf: true,
    };
  }

  /** Bell notification to the owner and approvers, if switched on. */
  async notify(
    controls: BillControls,
    branchId: string,
    title: string,
    body: string,
    orderId: string,
  ) {
    if (!controls.notifyOwner || !this.notifications) return;
    try {
      await this.notifications.notifyByPermission(
        branchId,
        APPROVE_PERMISSION,
        {
          type: 'order.control',
          title,
          body,
          entity: 'Order',
          entityId: orderId,
        },
      );
    } catch {
      // A notification must never undo the change it reports.
    }
  }
}
