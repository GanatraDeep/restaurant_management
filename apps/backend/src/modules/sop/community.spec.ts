import { ForbiddenException } from '@nestjs/common';
import type { SessionUser } from '@nodedr-restaurant/types';
import { CommunityController } from './community.controller';
import {
  CommunityService,
  STARTER_COMMUNITY_TOPICS,
} from './community.service';

function fakePrisma(mode: string | null, topicCount: number) {
  const restaurant = { communityMode: mode };
  return {
    restaurant: {
      findUnique: jest.fn(() => Promise.resolve({ ...restaurant })),
      update: jest.fn(
        ({ data }: { data: { communityMode: string | null } }) => {
          restaurant.communityMode = data.communityMode;
          return Promise.resolve(restaurant);
        },
      ),
    },
    communityMember: { findMany: jest.fn(() => Promise.resolve([])) },
    communityTopic: {
      findMany: jest.fn(() => Promise.resolve([])),
      count: jest.fn(() => Promise.resolve(topicCount)),
      createMany: jest.fn(() => Promise.resolve({ count: 6 })),
    },
  };
}

describe('Community', () => {
  it('adds the starter topics the first time the owner opens the circle', async () => {
    const prisma = fakePrisma(null, 0);
    const svc = new CommunityService(prisma as never);
    const res = await svc.setMode('r1', { mode: 'COMMUNITY' });
    expect(res.mode).toBe('COMMUNITY');
    expect(prisma.communityTopic.createMany).toHaveBeenCalledTimes(1);
    const arg = prisma.communityTopic.createMany.mock.calls[0] as unknown as [
      { data: { restaurantId: string }[] },
    ];
    expect(arg[0].data).toHaveLength(STARTER_COMMUNITY_TOPICS.length);
    expect(arg[0].data[0].restaurantId).toBe('r1');
  });

  it('never re-adds topics the owner already has or deleted', async () => {
    const has = fakePrisma('PERSONAL', 2);
    await new CommunityService(has as never).setMode('r1', {
      mode: 'COMMUNITY',
    });
    expect(has.communityTopic.createMany).not.toHaveBeenCalled();

    const already = fakePrisma('COMMUNITY', 0);
    await new CommunityService(already as never).setMode('r1', {
      mode: 'COMMUNITY',
    });
    expect(already.communityTopic.createMany).not.toHaveBeenCalled();
  });

  it('choosing personal use adds nothing', async () => {
    const prisma = fakePrisma(null, 0);
    const res = await new CommunityService(prisma as never).setMode('r1', {
      mode: 'PERSONAL',
    });
    expect(res.mode).toBe('PERSONAL');
    expect(prisma.communityTopic.createMany).not.toHaveBeenCalled();
  });

  it('is for the owner only', () => {
    const ctl = new CommunityController({
      get: jest.fn(),
    } as unknown as CommunityService);
    const user = (roleName: string) =>
      ({ id: 'u', restaurantId: 'r1', roleName }) as SessionUser;
    expect(() => ctl.get(user('RESTAURANT_MANAGER'))).toThrow(
      ForbiddenException,
    );
    expect(() => ctl.get(user('OWNER'))).not.toThrow();
  });
});
