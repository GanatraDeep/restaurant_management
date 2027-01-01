import {
  KITCHEN_KEYS,
  KITCHEN_READ_KEYS,
  legacySopPermissions,
  resolveKitchenAccess,
  sessionPermissions,
} from '@nodedr-restaurant/types';

describe('kitchen access', () => {
  it('owner always gets everything, whatever is saved', () => {
    expect(resolveKitchenAccess('OWNER', [], ['kitchen.dishes.view'])).toEqual(
      KITCHEN_KEYS,
    );
  });

  it('with no saved grid, Read / Write SOPs decide', () => {
    expect(resolveKitchenAccess('CHEF', ['sop.manage'], null)).toEqual(
      KITCHEN_KEYS,
    );
    expect(resolveKitchenAccess('CHEF', ['sop.view'], null)).toEqual(
      KITCHEN_READ_KEYS,
    );
    expect(resolveKitchenAccess('CASHIER', [], null)).toEqual([]);
  });

  it('a saved grid wins, and unknown keys are dropped', () => {
    const got = resolveKitchenAccess(
      'CHEF',
      ['sop.manage'],
      ['kitchen.dishes.view', 'kitchen.bogus.view'],
    );
    expect(got).toEqual(['kitchen.dishes.view']);
  });

  it('keeps Read / Write SOPs in step with the grid', () => {
    expect(legacySopPermissions(['kitchen.dishes.view'])).toEqual({
      view: true,
      manage: false,
    });
    expect(
      legacySopPermissions(['kitchen.dishes.view', 'kitchen.cleaning.edit']),
    ).toEqual({ view: true, manage: true });
    expect(legacySopPermissions([])).toEqual({ view: false, manage: false });
  });

  it('session permissions carry the kitchen keys', () => {
    const perms = sessionPermissions({
      name: 'CHEF',
      permissions: [{ permission: { key: 'sop.view' } }],
      kitchenAccess: ['kitchen.checklists.view', 'kitchen.checklists.fill'],
    });
    expect(perms).toEqual(
      expect.arrayContaining(['sop.view', 'kitchen.checklists.fill']),
    );
    expect(perms).not.toContain('kitchen.dishes.cost');
  });
});
