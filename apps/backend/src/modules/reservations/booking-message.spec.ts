import { bookingMessage } from './reservations.service';

describe('bookingMessage', () => {
  const r = {
    customerName: 'Asha Patel',
    guestCount: 4,
    reservedAt: new Date('2026-12-17T14:30:00Z'),
    table: { number: '7', name: null },
  };
  const place = {
    name: 'Bistro',
    phone: '+91 98765 43210',
    address: 'MG Road',
  };

  it('confirms with the local time, table and address', () => {
    const text = bookingMessage('confirmed', r, place, 'Asia/Kolkata');
    expect(text).toContain('Hi Asha, your table at Bistro is confirmed.');
    expect(text).toMatch(/17 Dec/);
    expect(text).toMatch(/8:00\s?pm/i);
    expect(text).toContain('4 guests');
    expect(text).toContain('\nTable 7\n');
    expect(text).toContain('MG Road');
    expect(text).toContain('Call us: +91 98765 43210');
  });

  it('tells the guest when the booking is declined', () => {
    const text = bookingMessage(
      'declined',
      { ...r, guestCount: 1, table: null },
      { name: 'Bistro' },
      'Asia/Kolkata',
    );
    expect(text).toContain("Bistro can't take your table booking");
    expect(text).toContain('1 guest)');
    expect(text).not.toContain('Call us');
  });
});
