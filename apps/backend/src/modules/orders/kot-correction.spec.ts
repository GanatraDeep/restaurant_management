import { correctionKotHtml } from './kot-print.service';

const order = {
  orderNumber: 'A-0042',
  type: 'DINE_IN',
  table: { name: null, number: '4' },
  branch: { name: 'Main', restaurant: { timezone: 'Asia/Kolkata' } },
};
const text = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');

describe('correctionKotHtml', () => {
  it('says which KOT, the dish, the change and was / now', () => {
    const t = text(
      correctionKotHtml(order, {
        itemName: 'Butter Chicken',
        note: 'Extra butter',
        from: 2,
        to: 1,
        kotNo: 23,
        stationName: 'Tandoor',
      }),
    );
    expect(t).toContain('CORRECTION · KOT - 23');
    expect(t).toContain('Tandoor');
    expect(t).toContain('Butter Chicken');
    expect(t).toContain('Extra butter · Was 2, now 1');
    expect(t).toMatch(/now 1 -1 /);
  });

  it('marks a removed dish as cancelled', () => {
    const t = text(
      correctionKotHtml(order, {
        itemName: 'Naan',
        note: null,
        from: 3,
        to: 0,
        kotNo: null,
        stationName: null,
      }),
    );
    expect(t).toContain('CORRECTION');
    expect(t).not.toContain('KOT -');
    expect(t).toContain('CANCEL (was 3)');
    expect(t).toMatch(/-3 /);
  });
});
