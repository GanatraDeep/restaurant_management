import {
  storefrontTerms,
  termChoices,
  termEnd,
  termLabel,
} from './storefront-pricing';

describe('storefront pricing', () => {
  it('prices terms at the monthly price unless a term has its own price', () => {
    const terms = storefrontTerms(
      [{ months: 12, priceMinor: 600000 }, { months: 6 }],
      59900,
    );
    expect(terms).toEqual([
      {
        months: 6,
        priceMinor: 359400,
        perMonthMinor: 59900,
        label: '6 months',
      },
      { months: 12, priceMinor: 600000, perMonthMinor: 50000, label: '1 year' },
    ]);
  });

  it('falls back to 6 months and 1 year, and drops bad or repeated entries', () => {
    expect(storefrontTerms(null, 59900).map((t) => t.months)).toEqual([6, 12]);
    expect(
      storefrontTerms(
        [{ months: 0 }, { months: 'x' }, { months: 6 }, { months: 6 }, null],
        59900,
      ).map((t) => t.months),
    ).toEqual([6]);
    // Nothing to charge: no term on sale.
    expect(storefrontTerms([{ months: 6 }], 0)).toEqual([]);
  });

  it('names terms for people', () => {
    expect(termLabel(1)).toBe('1 month');
    expect(termLabel(24)).toBe('2 years');
    expect(termChoices([{ months: 6 }, { months: 12 }])).toBe(
      'a 6-month or 1-year plan',
    );
    expect(termChoices([])).toBe('a paid plan');
  });

  it('starts a bought term after the paid period or the free trial', () => {
    const now = new Date('2026-12-14T00:00:00Z');
    expect(termEnd(now, 6, null, null).toISOString()).toBe(
      '2027-06-14T00:00:00.000Z',
    );
    const trialEnd = new Date('2027-01-13T00:00:00Z');
    expect(termEnd(now, 12, null, trialEnd).toISOString()).toBe(
      '2028-01-13T00:00:00.000Z',
    );
    const paid = new Date('2027-03-01T00:00:00Z');
    expect(termEnd(now, 6, paid, trialEnd).toISOString()).toBe(
      '2027-09-01T00:00:00.000Z',
    );
  });
});
