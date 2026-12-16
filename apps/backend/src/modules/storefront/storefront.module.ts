import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { NotificationsModule } from '../../notifications/notifications.module';
import { MarketingModule } from '../marketing/marketing.module';
import { OrdersModule } from '../orders/orders.module';
import { PublicModule } from '../public/public.module';
import { ReservationsModule } from '../reservations/reservations.module';
import { StorefrontPublicController } from './storefront-public.controller';
import { StorefrontPublicService } from './storefront-public.service';
import { StorefrontController } from './storefront.controller';
import { StorefrontService } from './storefront.service';

@Module({
  imports: [
    OrdersModule,
    MarketingModule,
    PublicModule,
    ReservationsModule,
    NotificationsModule,
    // Shopper tokens, signed with the app secret.
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
      }),
    }),
  ],
  controllers: [StorefrontController, StorefrontPublicController],
  providers: [StorefrontService, StorefrontPublicService],
})
export class StorefrontModule {}
