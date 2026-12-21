import { cleanChannelPrices, priceFor } from '@nodedr-restaurant/types';
import { readKitchenRows } from './kitchen-sheets';

// The client's Mexican Sizzler: ₹550 walk-in, Jain ₹650, ₹620 on Zomato.
const sizzler = {
  menuPrice: '550.00',
  channelPrices: [
    { channel: 'Zomato', variant: '', price: 620 },
    { channel: '', variant: 'JAIN', price: 650 },
    { channel: 'zomato', variant: 'JAIN', price: 725 },
  ],
};

describe('channel prices', () => {
  it('falls back channel + version → channel → version → menu price', () => {
    expect(priceFor(sizzler)).toBe(550);
    expect(priceFor(sizzler, 'Walk-in')).toBe(550);
    expect(priceFor(sizzler, 'Zomato')).toBe(620);
    expect(priceFor(sizzler, '', 'JAIN')).toBe(650);
    expect(priceFor(sizzler, 'Swiggy', 'JAIN')).toBe(650);
    expect(priceFor(sizzler, 'ZOMATO', 'JAIN')).toBe(725);
    expect(priceFor({ menuPrice: null })).toBeNull();
    expect(
      priceFor(
        { menuPrice: null, channelPrices: sizzler.channelPrices },
        'Zomato',
      ),
    ).toBe(620);
  });

  it('cleans the list: one per channel + version, no menu-price row', () => {
    expect(
      cleanChannelPrices([
        { channel: ' Zomato ', variant: '', price: 600 },
        { channel: 'zomato', variant: '', price: 620.456 },
        { channel: '', variant: '', price: 550 },
        { channel: '', variant: 'jain', price: 650 },
      ]),
    ).toEqual([
      { channel: 'zomato', variant: '', price: 620.46 },
      { channel: '', variant: 'JAIN', price: 650 },
    ]);
  });

  it('reads the Channel Prices sheet', () => {
    const row = (n: number, r: Record<string, string>) =>
      ({ _row: String(n), ...r }) as never;
    const { data, errors } = readKitchenRows({
      prices: [
        row(2, { dish: 'Mexican Sizzler', channel: 'Zomato', price: '620' }),
        row(3, {
          dish: 'mexican sizzler',
          channel: 'Menu',
          version: 'Jain',
          price: '650',
        }),
        row(4, { dish: 'Mexican Sizzler', channel: 'Menu', price: '550' }),
        row(5, {
          dish: 'Mexican Sizzler',
          channel: 'Swiggy',
          version: 'Vegan',
          price: '1',
        }),
        row(6, { dish: 'Mexican Sizzler', channel: 'Swiggy' }),
      ],
    });
    expect(data.prices.get('mexican sizzler')?.list).toEqual([
      { row: 2, channel: 'Zomato', variant: '', price: 620 },
      { row: 3, channel: '', variant: 'JAIN', price: 650 },
    ]);
    expect(errors.map((e) => [e.row, e.message])).toEqual([
      [4, 'The regular menu price goes in Menu price on the Dishes sheet'],
      [5, 'Version must be Regular or Jain'],
      [6, 'Price ₹ is empty'],
    ]);
  });
});
