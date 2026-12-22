import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import {
  kitchenGuideSchema,
  kitchenLogSchema,
  sopCategorySchema,
  sopCostPatchSchema,
  sopCostSettingsSchema,
  sopPhotoSchema,
  vendorSchema,
  ingredientRateSchema,
  GUIDE_SECTIONS,
  KITCHEN_LOG_KINDS,
  type SessionUser,
} from '@nodedr-restaurant/types';
import type { ZodType } from 'zod';
import { Auth } from '../../common/decorators/auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { BranchAccessService } from '../../common/services/branch-access.service';
import { KitchenService } from './kitchen.service';
import { KitchenSheetsService } from './kitchen-sheets.service';
import { RatesService } from './rates.service';
import { MenuLinkService } from './menu-link.service';

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function sendXlsx(res: Response, body: Buffer, name: string) {
  res.setHeader('Content-Type', XLSX_MIME);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
  );
  res.send(body);
}

function parse<T>(schema: ZodType<T>, body: unknown): T {
  const r = schema.safeParse(body);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new BadRequestException(
      `${i.path.length ? `${i.path.join('.')}: ` : ''}${i.message}`,
    );
  }
  return r.data;
}

/** RasoiOS — sections, costing, guides, logs, directory, photo log, import. */
@ApiTags('sop')
@Controller('v1/sop')
export class KitchenController {
  constructor(
    private readonly kitchen: KitchenService,
    private readonly sheets: KitchenSheetsService,
    private readonly branchAccess: BranchAccessService,
    private readonly rates: RatesService,
    private readonly menuLink: MenuLinkService,
  ) {}

  private async branch(u: SessionUser, branchId: string | undefined) {
    if (!branchId) throw new BadRequestException('branchId is required');
    await this.branchAccess.assertAccess(u.restaurantId, branchId);
    return branchId;
  }

  // ------------------------------------------------------------ Categories

  @Auth('sop.view')
  @Get('categories')
  categories(@CurrentUser() u: SessionUser) {
    return this.kitchen.listCategories(u.restaurantId, u);
  }

  @Auth('sop.manage')
  @Post('categories')
  createCategory(@CurrentUser() u: SessionUser, @Body() body: unknown) {
    return this.kitchen.createCategory(
      u.restaurantId,
      parse(sopCategorySchema, body),
    );
  }

  @Auth('sop.manage')
  @Post('categories/import')
  importCategories(@CurrentUser() u: SessionUser) {
    return this.kitchen.importStarterCategories(u.restaurantId);
  }

  @Auth('sop.manage')
  @Patch('categories/:id')
  updateCategory(
    @CurrentUser() u: SessionUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.kitchen.updateCategory(
      u.restaurantId,
      id,
      parse(sopCategorySchema, body),
    );
  }

  @Auth('sop.manage')
  @Delete('categories/:id')
  deleteCategory(@CurrentUser() u: SessionUser, @Param('id') id: string) {
    return this.kitchen.deleteCategory(u.restaurantId, id);
  }

  // --------------------------------------------------------------- Costing

  @Auth('sop.manage')
  @Get('costing')
  costing(@CurrentUser() u: SessionUser) {
    return this.kitchen.costOverview(u.restaurantId);
  }

  @Auth('sop.manage')
  @Get('costing/settings')
  costSettings(@CurrentUser() u: SessionUser) {
    return this.kitchen.costSettings(u.restaurantId);
  }

  @Auth('sop.manage')
  @Put('costing/settings')
  saveCostSettings(@CurrentUser() u: SessionUser, @Body() body: unknown) {
    return this.kitchen.saveCostSettings(
      u.restaurantId,
      parse(sopCostSettingsSchema, body),
    );
  }

  @Auth('sop.manage')
  @Patch('sops/:id/cost')
  async patchCost(
    @CurrentUser() u: SessionUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const out = await this.kitchen.patchCost(
      u.restaurantId,
      id,
      parse(sopCostPatchSchema, body),
    );
    await this.rates.record(u.restaurantId, 'DISH', u.name);
    return out;
  }

  // ------------------------------------------------- Dishes ↔ POS menu items

  @Auth('sop.manage', 'menu.view')
  @Get('menu-link')
  async menuLinks(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId?: string,
  ) {
    return this.menuLink.overview(
      u.restaurantId,
      await this.branch(u, branchId),
    );
  }

  /** Preview (apply: false) or link every dish by name / add the rest. */
  @Auth('sop.manage', 'menu.manage')
  @Post('menu-link/sync')
  async syncMenuLinks(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string | undefined,
    @Body() body: unknown,
  ) {
    const b = (body ?? {}) as Record<string, unknown>;
    const veg =
      b.veg && typeof b.veg === 'object'
        ? Object.fromEntries(
            Object.entries(b.veg as Record<string, unknown>).map(([k, v]) => [
              k,
              v === true,
            ]),
          )
        : undefined;
    return this.menuLink.sync(u.restaurantId, await this.branch(u, branchId), {
      create: b.create === true,
      apply: b.apply === true,
      veg,
    });
  }

  @Auth('sop.manage', 'menu.manage')
  @Put('sops/:id/menu-item')
  async linkMenuItem(
    @CurrentUser() u: SessionUser,
    @Param('id') id: string,
    @Query('branchId') branchId: string | undefined,
    @Body() body: unknown,
  ) {
    const m = (body as { menuItemId?: unknown } | null)?.menuItemId;
    if (m !== null && typeof m !== 'string')
      throw new BadRequestException('menuItemId: a menu item id or null');
    return this.menuLink.link(
      u.restaurantId,
      await this.branch(u, branchId),
      id,
      m,
    );
  }

  // ------------------------------------------------------------- Rate book

  @Auth('sop.manage')
  @Get('rates')
  rateBook(@CurrentUser() u: SessionUser) {
    return this.rates.list(u.restaurantId);
  }

  @Auth('sop.manage')
  @Get('rates/history')
  rateHistory(@CurrentUser() u: SessionUser, @Query('name') name?: string) {
    if (!name?.trim()) throw new BadRequestException('name is required');
    return this.rates.history(u.restaurantId, name);
  }

  // One ingredient's rate in every dish, and/or the vendor it comes from.
  @Auth('sop.manage')
  @Put('rates')
  setRate(@CurrentUser() u: SessionUser, @Body() body: unknown) {
    return this.rates.set(
      u.restaurantId,
      parse(ingredientRateSchema, body),
      u.name,
    );
  }

  // ---------------------------------------------------------------- Guides

  @Auth('sop.view')
  @Get('guides')
  guides(@CurrentUser() u: SessionUser, @Query('section') section?: string) {
    if (section && !(GUIDE_SECTIONS as readonly string[]).includes(section))
      throw new BadRequestException('Unknown section');
    return this.kitchen.listGuides(u.restaurantId, section);
  }

  @Auth('sop.manage')
  @Post('guides')
  createGuide(@CurrentUser() u: SessionUser, @Body() body: unknown) {
    return this.kitchen.createGuide(
      u.restaurantId,
      u,
      parse(kitchenGuideSchema, body),
    );
  }

  @Auth('sop.manage')
  @Post('guides/import')
  importGuides(
    @CurrentUser() u: SessionUser,
    @Query('section') section?: string,
  ) {
    return this.kitchen.importStarterGuides(
      u.restaurantId,
      u,
      section || undefined,
    );
  }

  @Auth('sop.manage')
  @Patch('guides/:id')
  updateGuide(
    @CurrentUser() u: SessionUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.kitchen.updateGuide(
      u.restaurantId,
      u,
      id,
      parse(kitchenGuideSchema, body),
    );
  }

  @Auth('sop.manage')
  @Delete('guides/:id')
  deleteGuide(@CurrentUser() u: SessionUser, @Param('id') id: string) {
    return this.kitchen.deleteGuide(u.restaurantId, id);
  }

  // ------------------------------------------------------------------ Logs

  @Auth('sop.view')
  @Get('logs')
  async logs(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Query('kind') kind: string,
    @Query('days') days?: string,
  ) {
    if (!(KITCHEN_LOG_KINDS as readonly string[]).includes(kind))
      throw new BadRequestException('Unknown log');
    return this.kitchen.listLogs(
      await this.branch(u, branchId),
      kind,
      Number(days) || 30,
    );
  }

  // Staff can add to a log …
  @Auth('sop.view')
  @Post('logs')
  async addLog(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Body() body: unknown,
  ) {
    return this.kitchen.addLog(
      await this.branch(u, branchId),
      u,
      parse(kitchenLogSchema, body),
    );
  }

  // … only managers take a line out.
  @Auth('sop.manage')
  @Delete('logs/:id')
  async deleteLog(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    return this.kitchen.deleteLog(await this.branch(u, branchId), id);
  }

  // ------------------------------------------------------------- Directory

  @Auth('sop.view')
  @Get('vendors')
  vendors(@CurrentUser() u: SessionUser) {
    return this.kitchen.listVendors(u.restaurantId);
  }

  @Auth('sop.manage')
  @Post('vendors')
  createVendor(@CurrentUser() u: SessionUser, @Body() body: unknown) {
    return this.kitchen.createVendor(u.restaurantId, parse(vendorSchema, body));
  }

  @Auth('sop.manage')
  @Patch('vendors/:id')
  updateVendor(
    @CurrentUser() u: SessionUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.kitchen.updateVendor(
      u.restaurantId,
      id,
      parse(vendorSchema, body),
    );
  }

  @Auth('sop.manage')
  @Delete('vendors/:id')
  deleteVendor(@CurrentUser() u: SessionUser, @Param('id') id: string) {
    return this.kitchen.deleteVendor(u.restaurantId, id);
  }

  // ------------------------------------------------------------- Photo log

  // A chef sends a plated photo from the dish page.
  @Auth('sop.view')
  @Post('sops/:id/photos')
  async addPhoto(
    @CurrentUser() u: SessionUser,
    @Param('id') id: string,
    @Query('branchId') branchId: string | undefined,
    @Body() body: unknown,
  ) {
    const branch = branchId ? await this.branch(u, branchId) : null;
    return this.kitchen.addPhoto(
      u.restaurantId,
      branch,
      u,
      id,
      parse(sopPhotoSchema, body),
    );
  }

  @Auth('sop.manage')
  @Get('photos')
  photos(@CurrentUser() u: SessionUser, @Query('sopId') sopId?: string) {
    return this.kitchen.listPhotos(u.restaurantId, sopId || undefined);
  }

  @Auth('sop.manage')
  @Delete('photos/:id')
  deletePhoto(@CurrentUser() u: SessionUser, @Param('id') id: string) {
    return this.kitchen.deletePhoto(u.restaurantId, id);
  }

  // ---------------------------------------------------------------- Import

  // A RasoiOS bundle (.json) or a Kitchen SOP file (.html), up to 25 MB.
  @Auth('sop.manage')
  @Post('import')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 25 * 1024 * 1024 },
    }),
  )
  async importFile(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string | undefined,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file)
      throw new BadRequestException(
        'Choose a .json bundle or .html Kitchen SOP file (max 25 MB)',
      );
    if (!/\.(json|html?)$/i.test(file.originalname))
      throw new BadRequestException('Only .json or .html files');
    const branch = branchId ? await this.branch(u, branchId) : null;
    return this.kitchen.importFile(
      u.restaurantId,
      branch,
      u,
      file.originalname,
      file.buffer,
    );
  }

  // ----------------------------------------------------------- Excel sheets

  // scope = all | dishes | costing | cleaning | storage | hygiene | party |
  // delivery | checklists | amc | directory (which sheets the file has).
  @Auth('sop.manage')
  @Get('sheets/template')
  async sheetTemplate(
    @CurrentUser() u: SessionUser,
    @Query('scope') scope = 'all',
    @Query('branchId') branchId: string | undefined,
    @Res() res: Response,
  ) {
    const branch = branchId ? await this.branch(u, branchId) : null;
    const body = await this.sheets.template(u.restaurantId, branch, scope);
    sendXlsx(
      res,
      body,
      `rasoi-os-${scope === 'all' ? 'kitchen' : scope}-template.xlsx`,
    );
  }

  @Auth('sop.manage')
  @Get('sheets/export')
  async sheetExport(
    @CurrentUser() u: SessionUser,
    @Query('scope') scope = 'all',
    @Query('branchId') branchId: string | undefined,
    @Res() res: Response,
  ) {
    const branch = branchId ? await this.branch(u, branchId) : null;
    const body = await this.sheets.export(u.restaurantId, branch, scope);
    sendXlsx(
      res,
      body,
      `rasoi-os-${scope === 'all' ? 'kitchen' : scope}-${new Date().toISOString().slice(0, 10)}.xlsx`,
    );
  }

  // Without apply=true nothing is saved: the answer says what would change.
  @Auth('sop.manage')
  @Post('sheets/import')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  async sheetImport(
    @CurrentUser() u: SessionUser,
    @Query('scope') scope = 'all',
    @Query('branchId') branchId: string | undefined,
    @Query('apply') apply: string | undefined,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file)
      throw new BadRequestException('Choose an Excel file (.xlsx, max 10 MB)');
    if (!/\.(xlsx|csv)$/i.test(file.originalname))
      throw new BadRequestException(
        'Upload an .xlsx file (or .csv) — older .xls files need to be saved as .xlsx first',
      );
    const branch = branchId ? await this.branch(u, branchId) : null;
    const out = await this.sheets.import(
      u.restaurantId,
      branch,
      u,
      file,
      scope,
      apply === 'true',
    );
    if (apply === 'true')
      await this.rates.record(u.restaurantId, 'EXCEL', u.name);
    return out;
  }
}
