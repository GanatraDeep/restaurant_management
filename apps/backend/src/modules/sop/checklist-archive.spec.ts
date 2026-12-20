import { SopService, isoWeekKey } from './sop.service';

function serviceCapturingWhere() {
  const calls: { where: Record<string, unknown> }[] = [];
  const prisma = {
    checklistRun: {
      findMany: jest.fn((args: { where: Record<string, unknown> }) => {
        calls.push(args);
        return Promise.resolve([]);
      }),
    },
  };
  return {
    svc: new SopService(prisma as never, {} as never, {} as never),
    calls,
  };
}

describe('checklist archive', () => {
  it('a date returns that day’s daily lists and that week’s weekly lists, however old', async () => {
    const { svc, calls } = serviceCapturingWhere();
    await svc.history('b1', undefined, 14, '2025-03-05');
    expect(calls[0].where).toEqual({
      branchId: 'b1',
      periodKey: { in: ['2025-03-05', isoWeekKey('2025-03-05')] },
    });
  });

  it('without a date it is the last N days', async () => {
    const { svc, calls } = serviceCapturingWhere();
    await svc.history('b1', 't1', 7);
    expect(calls[0].where.templateId).toBe('t1');
    expect(calls[0].where.createdAt).toBeDefined();
    expect(calls[0].where.periodKey).toBeUndefined();
  });
});
