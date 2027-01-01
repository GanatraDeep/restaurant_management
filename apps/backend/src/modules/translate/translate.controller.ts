import { Controller, Get, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { SessionUser } from '@nodedr-restaurant/types';
import { Auth } from '../../common/decorators/auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { TranslateService } from './translate.service';

/** Kitchen content into Hindi / Gujarati / Marathi (see TranslateService). */
@ApiTags('sop')
@Controller('v1/sop/translate')
export class TranslateController {
  constructor(private readonly translate: TranslateService) {}

  @Auth('kitchen.tools.translate')
  @Get('status')
  status(@CurrentUser() u: SessionUser) {
    return this.translate.status(u.restaurantId);
  }

  @Auth('kitchen.tools.translate')
  @Post('all')
  all(@CurrentUser() u: SessionUser) {
    return this.translate.queueRestaurant(u.restaurantId);
  }
}
