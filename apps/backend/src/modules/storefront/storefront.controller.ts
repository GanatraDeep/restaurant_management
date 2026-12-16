import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import {
  buyStorefrontSchema,
  storefrontBranchSchema,
  storefrontSettingsSchema,
  type SessionUser,
  type StorefrontBranchDto,
  type StorefrontSettingsDto,
} from '@nodedr-restaurant/types';
import { Auth } from '../../common/decorators/auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import {
  assertValidImageSignature,
  imageUploadOptions,
} from '../../common/upload/image-upload.config';
import { PrismaService } from '../../prisma/prisma.service';
import { BillingService } from '../billing/billing.service';
import { StorefrontPublicService } from './storefront-public.service';
import { StorefrontService } from './storefront.service';

const OWNER_ROLES = ['OWNER', 'ADMINISTRATOR'];

/** The owner's storefront editor (Settings → Online store). */
@ApiTags('storefront')
@Controller('v1/storefront')
export class StorefrontController {
  constructor(
    private readonly storefront: StorefrontService,
    private readonly publicStore: StorefrontPublicService,
    private readonly billing: BillingService,
    private readonly prisma: PrismaService,
  ) {}

  @Auth('settings.manage')
  @Get()
  get(@CurrentUser() user: SessionUser) {
    return this.storefront.get(user.restaurantId);
  }

  @Auth('settings.manage')
  @Put()
  update(
    @CurrentUser() user: SessionUser,
    @Body(new ZodValidationPipe(storefrontSettingsSchema))
    body: StorefrontSettingsDto,
  ) {
    return this.storefront.update(user.restaurantId, body);
  }

  @Auth('settings.manage')
  @Get('slug-check')
  slugCheck(@CurrentUser() user: SessionUser, @Query('slug') slug: string) {
    return this.storefront.slugAvailable(user.restaurantId, slug ?? '');
  }

  @Auth('settings.manage')
  @Patch('branches/:id')
  updateBranch(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(storefrontBranchSchema))
    body: StorefrontBranchDto,
  ) {
    return this.storefront.updateBranch(user.restaurantId, id, body);
  }

  @Auth('settings.manage')
  @Get('stats')
  stats(@CurrentUser() user: SessionUser) {
    return this.storefront.stats(user.restaurantId);
  }

  /** The owner's own store as the public would see it, published or not. */
  @Auth('settings.manage')
  @Get('preview')
  async preview(@CurrentUser() user: SessionUser) {
    const { slug } = await this.storefront.get(user.restaurantId);
    return this.publicStore.info(slug, true);
  }

  @Auth('settings.manage')
  @Get('preview/menu/:branchId')
  async previewMenu(
    @CurrentUser() user: SessionUser,
    @Param('branchId') branchId: string,
  ) {
    const { slug } = await this.storefront.get(user.restaurantId);
    return this.publicStore.branchMenu(slug, branchId, true);
  }

  @Auth('settings.manage')
  @Get('preview/floor-plan/:branchId')
  async previewFloorPlan(
    @CurrentUser() user: SessionUser,
    @Param('branchId') branchId: string,
    @Query('date') date: string,
    @Query('time') time: string,
    @Query('guests') guests: string,
  ) {
    const { slug } = await this.storefront.get(user.restaurantId);
    return this.publicStore.floorPlan(
      slug,
      branchId,
      {
        date: String(date ?? ''),
        time: String(time ?? ''),
        guests: Number(guests),
      },
      true,
    );
  }

  @Auth('settings.manage')
  @Get('preview/booking-slots/:branchId')
  async previewBookingSlots(
    @CurrentUser() user: SessionUser,
    @Param('branchId') branchId: string,
    @Query('date') date: string,
  ) {
    const { slug } = await this.storefront.get(user.restaurantId);
    return this.publicStore.bookingSlots(
      slug,
      branchId,
      String(date ?? ''),
      true,
    );
  }

  /** Banner / gallery photo for the store. */
  @Auth('settings.manage')
  @Post('upload-image')
  @UseInterceptors(FileInterceptor('file', imageUploadOptions))
  uploadImage(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file uploaded');
    assertValidImageSignature(file.path);
    return { url: `/api/uploads/${file.filename}` };
  }

  @Auth('settings.manage')
  @Post('buy')
  async buy(@CurrentUser() user: SessionUser, @Body() body: unknown) {
    this.assertOwner(user);
    const { months } = buyStorefrontSchema.parse(body ?? {});
    const me = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { email: true },
    });
    return this.billing.buyStorefront(
      user.restaurantId,
      { name: user.name, email: me?.email ?? null },
      months,
    );
  }

  /** Start the free trial (once per restaurant). */
  @Auth('settings.manage')
  @Post('trial')
  claimTrial(@CurrentUser() user: SessionUser) {
    this.assertOwner(user);
    return this.billing.claimStorefrontTrial(user.restaurantId);
  }

  @Auth('settings.manage')
  @Post('request')
  request(@CurrentUser() user: SessionUser, @Body() body: { note?: string }) {
    this.assertOwner(user);
    return this.billing.requestStorefront(
      user.restaurantId,
      user.id,
      typeof body?.note === 'string' ? body.note.slice(0, 300) : undefined,
    );
  }

  private assertOwner(user: SessionUser) {
    if (!OWNER_ROLES.includes(user.roleName) && !user.isSuperAdmin) {
      throw new ForbiddenException('Only the owner can buy the storefront');
    }
  }
}
