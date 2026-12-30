import {
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateStaffDto, UpdateStaffDto } from '@nodedr-restaurant/types';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';

const SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  isActive: true,
  createdAt: true,
  roleId: true,
  role: { select: { id: true, name: true, label: true } },
  branches: { select: { branch: { select: { id: true, name: true } } } },
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(restaurantId: string) {
    return this.prisma.user.findMany({
      where: { restaurantId },
      select: SELECT,
      orderBy: { createdAt: 'asc' },
    });
  }

  listRoles(restaurantId: string) {
    return this.prisma.role.findMany({
      where: { restaurantId },
      orderBy: { label: 'asc' },
    });
  }

  async create(restaurantId: string, actorId: string, dto: CreateStaffDto) {
    const role = await this.assertRoleInRestaurant(restaurantId, dto.roleId);
    if (role.name === 'OWNER' && !(await this.isOwner(restaurantId, actorId))) {
      throw new ForbiddenException('Only an owner can add another owner');
    }
    await this.assertBranchesInRestaurant(restaurantId, dto.branchIds);

    if (dto.email) {
      const existing = await this.prisma.user.findFirst({
        where: { restaurantId, email: dto.email },
      });
      if (existing) {
        throw new ConflictException(
          'A staff account with this email already exists',
        );
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.prisma.user.create({
      data: {
        restaurantId,
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        roleId: dto.roleId,
        passwordHash,
        branches: {
          create: dto.branchIds.map((branchId) => ({ branchId })),
        },
      },
      select: SELECT,
    });

    await this.audit.record({
      userId: actorId,
      action: 'staff.created',
      entity: 'User',
      entityId: user.id,
      metadata: { name: user.name, email: user.email, roleId: user.roleId },
    });

    return user;
  }

  async update(
    restaurantId: string,
    actorId: string,
    id: string,
    dto: UpdateStaffDto,
  ) {
    const existing = await this.prisma.user.findFirst({
      where: { id, restaurantId },
      include: { role: true },
    });
    if (!existing) {
      throw new NotFoundException('Staff account not found');
    }

    if (
      (dto.isActive === false ||
        (dto.roleId && dto.roleId !== existing.roleId)) &&
      existing.role.name === 'OWNER'
    ) {
      const otherActiveOwners = await this.prisma.user.count({
        where: {
          restaurantId,
          isActive: true,
          id: { not: id },
          role: { name: 'OWNER' },
        },
      });
      if (otherActiveOwners === 0) {
        throw new BadRequestException(
          'Cannot disable or change the role of the last active owner',
        );
      }
    }

    // Setting someone else's password signs in as them, so a manager can
    // reset staff passwords but only an owner can reset an owner's.
    if (dto.password && existing.role.name === 'OWNER' && id !== actorId) {
      if (!(await this.isOwner(restaurantId, actorId))) {
        throw new ForbiddenException(
          "Only an owner can reset an owner's password",
        );
      }
    }

    if (dto.roleId && dto.roleId !== existing.roleId) {
      // Changing your own role would let an admin make themselves owner.
      if (id === actorId) {
        throw new BadRequestException("You can't change your own role");
      }
      const role = await this.assertRoleInRestaurant(restaurantId, dto.roleId);
      // Only an owner makes someone an owner, or changes an owner's role.
      if (
        (role.name === 'OWNER' || existing.role.name === 'OWNER') &&
        !(await this.isOwner(restaurantId, actorId))
      ) {
        throw new ForbiddenException(
          "Only an owner can give or take away the owner's role",
        );
      }
    }
    if (dto.branchIds) {
      await this.assertBranchesInRestaurant(restaurantId, dto.branchIds);
    }

    const passwordHash = dto.password
      ? await bcrypt.hash(dto.password, 12)
      : undefined;

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        roleId: dto.roleId,
        isActive: dto.isActive,
        passwordHash,
        ...(dto.branchIds
          ? {
              branches: {
                deleteMany: {},
                create: dto.branchIds.map((branchId) => ({ branchId })),
              },
            }
          : {}),
      },
      select: SELECT,
    });

    // Never log `dto.password`/`passwordHash` — only the fields it's safe
    // for an owner reviewing history to see. `passwordChanged` is a boolean
    // flag, not the value, so a password rotation is still visible in the
    // trail without the audit log becoming a secondary place secrets leak.
    await this.audit.record({
      userId: actorId,
      action: 'staff.updated',
      entity: 'User',
      entityId: id,
      metadata: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        roleId: dto.roleId,
        isActive: dto.isActive,
        branchIds: dto.branchIds,
        passwordChanged: Boolean(dto.password),
      },
    });

    return updated;
  }

  async remove(restaurantId: string, actorId: string, id: string) {
    if (id === actorId) {
      throw new BadRequestException('You cannot delete your own account');
    }

    const existing = await this.prisma.user.findFirst({
      where: { id, restaurantId },
      include: { role: true },
    });
    if (!existing) {
      throw new NotFoundException('Staff account not found');
    }

    if (existing.role.name === 'OWNER') {
      const otherActiveOwners = await this.prisma.user.count({
        where: {
          restaurantId,
          isActive: true,
          id: { not: id },
          role: { name: 'OWNER' },
        },
      });
      if (otherActiveOwners === 0) {
        throw new BadRequestException('Cannot delete the last active owner');
      }
    }

    try {
      await this.prisma.user.delete({ where: { id } });
    } catch (err) {
      // Order/Refund/PurchaseOrder/... all keep a required, non-cascading
      // reference to the staff member who created them, so history is never
      // silently lost. Once a staffer has touched a real order they can no
      // longer be hard-deleted — disable them instead (`isActive: false`).
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2003'
      ) {
        throw new BadRequestException(
          'This staff account has order, purchase, or inventory history and cannot be deleted. Disable it instead.',
        );
      }
      throw err;
    }

    await this.audit.record({
      userId: actorId,
      action: 'staff.deleted',
      entity: 'User',
      entityId: id,
      metadata: { name: existing.name, email: existing.email },
    });

    return { ok: true };
  }

  private async assertRoleInRestaurant(restaurantId: string, roleId: string) {
    const role = await this.prisma.role.findFirst({
      where: { id: roleId, restaurantId },
    });
    if (!role) {
      throw new BadRequestException('Role not found for this restaurant');
    }
    return role;
  }

  private async isOwner(restaurantId: string, userId: string) {
    const u = await this.prisma.user.findFirst({
      where: { id: userId, restaurantId },
      select: { role: { select: { name: true } } },
    });
    return u?.role.name === 'OWNER';
  }

  private async assertBranchesInRestaurant(
    restaurantId: string,
    branchIds: string[],
  ) {
    const count = await this.prisma.branch.count({
      where: { id: { in: branchIds }, restaurantId },
    });
    if (count !== branchIds.length) {
      throw new BadRequestException('One or more branches are invalid');
    }
  }
}
