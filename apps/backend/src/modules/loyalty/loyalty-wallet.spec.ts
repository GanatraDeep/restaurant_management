import 'reflect-metadata';
import { WalletService } from '../billing/wallet.service';
import { LoyaltyService } from './loyalty.service';

// Nest injects by the constructor's runtime parameter types. A type-only
// import of WalletService leaves `Function` there, so the optional wallet
// was never injected and loyalty WhatsApp messages were silently skipped.
describe('LoyaltyService injection', () => {
  it('asks Nest for the WhatsApp wallet', () => {
    const params = Reflect.getMetadata(
      'design:paramtypes',
      LoyaltyService,
    ) as unknown[];
    expect(params[1]).toBe(WalletService);
  });
});
