import { sameName } from './test-data.service';

describe('clear test data confirmation', () => {
  it('accepts the branch name in any case and spacing', () => {
    expect(sameName('  main   branch ', 'Main Branch')).toBe(true);
  });
  it('rejects anything else', () => {
    expect(sameName('', 'Main Branch')).toBe(false);
    expect(sameName('Main', 'Main Branch')).toBe(false);
  });
});
