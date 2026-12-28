import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { ProductUpdateDto, SessionUser } from '@nodedr-restaurant/types';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../../realtime/realtime.gateway';

const OWNER_ROLES = ['OWNER', 'ADMINISTRATOR'];

/**
 * "What's new" notes to every restaurant. A super admin writes one when
 * releasing a version (or later, for one already live). It goes out when the
 * version is live: a bell notification per person in its audience, and a
 * popup the next time they open F Cartel.
 */
@Injectable()
export class ProductUpdatesService {
  private readonly logger = new Logger(ProductUpdatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  /** Save (or replace) the note for a release. Published notes are final. */
  async saveForRelease(
    releaseId: string,
    dto: ProductUpdateDto,
    userId: string,
  ) {
    const existing = await this.prisma.productUpdate.findUnique({
      where: { releaseId },
    });
    if (existing?.publishedAt) {
      throw new BadRequestException(
        'The note for this version was already sent to restaurants',
      );
    }
    return this.prisma.productUpdate.upsert({
      where: { releaseId },
      create: { releaseId, ...dto, createdById: userId },
      update: { ...dto, createdById: userId },
    });
  }

  async removeForRelease(releaseId: string) {
    const existing = await this.prisma.productUpdate.findUnique({
      where: { releaseId },
    });
    if (!existing) throw new NotFoundException('No note for this version');
    if (existing.publishedAt) {
      throw new BadRequestException('Already sent - it cannot be taken back');
    }
    await this.prisma.productUpdate.delete({ where: { id: existing.id } });
    return { removed: true };
  }

  /** Send the notes of releases that are now live (called on boot / reconcile). */
  async publishLive(liveTags: string[]) {
    if (liveTags.length === 0) return;
    const due = await this.prisma.productUpdate.findMany({
      where: { publishedAt: null, release: { tag: { in: liveTags } } },
    });
    for (const u of due) {
      await this.publish(u.id).catch((err) =>
        this.logger.warn(`product update ${u.id} not sent: ${String(err)}`),
      );
    }
  }

  /** Marks it live and drops a bell notification on everyone it is for. */
  async publish(id: string) {
    const claimed = await this.prisma.productUpdate.updateMany({
      where: { id, publishedAt: null },
      data: { publishedAt: new Date() },
    });
    if (claimed.count === 0) return;
    const u = await this.prisma.productUpdate.findUniqueOrThrow({
      where: { id },
    });
    const users = await this.prisma.user.findMany({
      where: {
        isActive: true,
        ...(u.audience === 'OWNERS'
          ? { role: { name: { in: OWNER_ROLES } } }
          : {}),
      },
      select: { id: true, branches: { select: { branchId: true }, take: 1 } },
    });
    const rows = users
      .filter((x) => x.branches[0])
      .map((x) => ({
        branchId: x.branches[0].branchId,
        recipientUserId: x.id,
        type: 'product.update',
        title: `What's new: ${u.title}`.slice(0, 200),
        body: u.body.split('\n')[0].slice(0, 300),
        entity: 'ProductUpdate',
        entityId: u.id,
      }));
    for (let i = 0; i < rows.length; i += 500) {
      await this.prisma.notification.createMany({
        data: rows.slice(i, i + 500),
      });
    }
    this.realtime.emitToUsers(
      rows.map((r) => r.recipientUserId),
      'notification.created',
      { type: 'product.update', title: rows[0]?.title ?? '', body: '' },
    );
    this.logger.log(`"${u.title}" sent to ${rows.length} people`);
  }

  private audienceFor(user: SessionUser) {
    return OWNER_ROLES.includes(user.roleName)
      ? (['OWNERS', 'EVERYONE'] as const)
      : (['EVERYONE'] as const);
  }

  /** Notes this person has not seen yet (newest first), for the popup. */
  async unread(user: SessionUser) {
    const me = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { createdAt: true },
    });
    return this.prisma.productUpdate.findMany({
      where: {
        publishedAt: { not: null, gte: me?.createdAt ?? new Date(0) },
        audience: { in: [...this.audienceFor(user)] },
        reads: { none: { userId: user.id } },
      },
      select: { id: true, title: true, body: true, publishedAt: true },
      orderBy: { publishedAt: 'desc' },
      take: 5,
    });
  }

  /** Every note sent, for the What's new page. */
  list(user: SessionUser) {
    return this.prisma.productUpdate.findMany({
      where: {
        publishedAt: { not: null },
        audience: { in: [...this.audienceFor(user)] },
      },
      select: { id: true, title: true, body: true, publishedAt: true },
      orderBy: { publishedAt: 'desc' },
      take: 100,
    });
  }

  async markRead(user: SessionUser, ids: string[]) {
    await this.prisma.productUpdateRead.createMany({
      data: ids.slice(0, 20).map((updateId) => ({ updateId, userId: user.id })),
      skipDuplicates: true,
    });
    return { ok: true };
  }
}
