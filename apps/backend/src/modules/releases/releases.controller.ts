import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
  type RawBodyRequest,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  productUpdateSchema,
  releaseAnnounceSchema,
  releaseDeploySchema,
  type ProductUpdateDto,
  type ReleaseAnnounceDto,
  type ReleaseDeployDto,
  type SessionUser,
} from '@nodedr-restaurant/types';
import type { Request } from 'express';
import { Auth } from '../../common/decorators/auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { SkipSubscription } from '../billing/skip-subscription.decorator';
import { SuperAdminGuard } from '../billing/super-admin.guard';
import { ReleasesService } from './releases.service';
import { ProductUpdatesService } from './product-updates.service';
import { z } from 'zod';

// Admin → Releases: nothing reaches production until a super admin deploys it.
@ApiTags('admin')
@Controller('v1/admin/releases')
// Above @Auth() on purpose (class decorators apply bottom-up): runs after
// JwtAuthGuard has set request.user. See AdminController.
@UseGuards(SuperAdminGuard)
@Auth()
@SkipSubscription()
export class AdminReleasesController {
  constructor(private readonly releases: ReleasesService) {}

  @Get()
  overview() {
    return this.releases.overview();
  }

  @Post()
  add(
    @Body(new ZodValidationPipe(releaseAnnounceSchema))
    body: ReleaseAnnounceDto,
  ) {
    return this.releases.addManually(body);
  }

  // Optionally with a "What's new" note for restaurants (sent once live).
  @Post(':id/deploy')
  deploy(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(releaseDeploySchema)) body: ReleaseDeployDto,
  ) {
    return this.releases.deploy(id, user.id, body);
  }

  @Post(':id/announcement')
  announce(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(productUpdateSchema)) body: ProductUpdateDto,
  ) {
    return this.releases.saveAnnouncement(id, user.id, body);
  }

  @Delete(':id/announcement')
  removeAnnouncement(@Param('id') id: string) {
    return this.releases.removeAnnouncement(id);
  }

  @Post(':id/skip')
  skip(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.releases.skip(id, user.id);
  }
}

// CI → server, after the images for a commit are published. Authenticated
// by an X-FCartel-Signature HMAC (RELEASE_WEBHOOK_SECRET), not a session.
@ApiTags('releases')
@Controller('v1/releases')
export class ReleaseAnnounceController {
  constructor(private readonly releases: ReleasesService) {}

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('announce')
  @HttpCode(200)
  announce(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-fcartel-signature') signature?: string,
  ) {
    return this.releases.announce(req.rawBody, signature);
  }
}

const productUpdateReadSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(20),
});

// Restaurants: the "What's new" notes (popup, bell, What's new page).
@ApiTags('releases')
@Controller('v1/product-updates')
@Auth()
@SkipSubscription()
export class ProductUpdatesController {
  constructor(private readonly updates: ProductUpdatesService) {}

  @Get('unread')
  unread(@CurrentUser() user: SessionUser) {
    return this.updates.unread(user);
  }

  @Get()
  list(@CurrentUser() user: SessionUser) {
    return this.updates.list(user);
  }

  @Post('read')
  @HttpCode(200)
  read(
    @CurrentUser() user: SessionUser,
    @Body(new ZodValidationPipe(productUpdateReadSchema))
    body: { ids: string[] },
  ) {
    return this.updates.markRead(user, body.ids);
  }
}
