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
  ForbiddenException,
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

/** The kitchen keys are in the session's permission list. */
const can = (u: SessionUser, key: string) => u.permissions.includes(key);

/** Cleaning / storage / hygiene / party pages each have their own access. */
function guideAccess(u: SessionUser, section: string, action: string) {
  if (!can(u, `kitchen.${section.toLowerCase()}.${action}`))
    throw new ForbiddenException(
      `You can't ${action} ${section.toLowerCase()} pages`,
    );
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

  @Auth('kitchen.dishes.view')
  @Get('categories')
  categories(@CurrentUser() u: SessionUser) {
    return this.kitchen.listCategories(u.restaurantId, u);
  }

  @Auth('kitchen.dishes.edit')
  @Post('categories')
  createCategory(@CurrentUser() u: SessionUser, @Body() body: unknown) {
    return this.kitchen.createCategory(
      u.restaurantId,
      parse(sopCategorySchema, body),
    );
  }

  @Auth('kitchen.dishes.edit')
  @Post('categories/import')
  importCategories(@CurrentUser() u: SessionUser) {
    return this.kitchen.importStarterCategories(u.restaurantId);
  }

  @Auth('kitchen.dishes.edit')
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

  @Auth('kitchen.dishes.delete')
  @Delete('categories/:id')
  deleteCategory(@CurrentUser() u: SessionUser, @Param('id') id: string) {
    return this.kitchen.deleteCategory(u.restaurantId, id);
  }

  // --------------------------------------------------------------- Costing

  @Auth('kitchen.costing.view')
  @Get('costing')
  costing(@CurrentUser() u: SessionUser) {
    return this.kitchen.costOverview(u.restaurantId);
  }

  @Auth('kitchen.costing.view')
  @Get('costing/settings')
  costSettings(@CurrentUser() u: SessionUser) {
    return this.kitchen.costSettings(u.restaurantId);
  }

  @Auth('kitchen.costing.edit')
  @Put('costing/settings')
  saveCostSettings(@CurrentUser() u: SessionUser, @Body() body: unknown) {
    return this.kitchen.saveCostSettings(
      u.restaurantId,
      parse(sopCostSettingsSchema, body),
    );
  }

  @Auth('kitchen.costing.edit')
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

  @Auth('kitchen.tools.menulink', 'menu.view')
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
  @Auth('kitchen.tools.menulink', 'menu.manage')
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

  @Auth('kitchen.tools.menulink', 'menu.manage')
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

  @Auth('kitchen.costing.view')
  @Get('rates')
  rateBook(@CurrentUser() u: SessionUser) {
    return this.rates.list(u.restaurantId);
  }

  @Auth('kitchen.costing.view')
  @Get('rates/history')
  rateHistory(@CurrentUser() u: SessionUser, @Query('name') name?: string) {
    if (!name?.trim()) throw new BadRequestException('name is required');
    return this.rates.history(u.restaurantId, name);
  }

  // One ingredient's rate in every dish, and/or the vendor it comes from.
  @Auth('kitchen.costing.edit')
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
    if (section) guideAccess(u, section, 'view');
    const allowed = GUIDE_SECTIONS.filter((s) =>
      can(u, `kitchen.${s.toLowerCase()}.view`),
    );
    return this.kitchen.listGuides(u.restaurantId, section, allowed);
  }

  @Auth('sop.view')
  @Post('guides')
  createGuide(@CurrentUser() u: SessionUser, @Body() body: unknown) {
    const dto = parse(kitchenGuideSchema, body);
    guideAccess(u, dto.section, 'add');
    return this.kitchen.createGuide(u.restaurantId, u, dto);
  }

  @Auth('sop.view')
  @Post('guides/import')
  importGuides(
    @CurrentUser() u: SessionUser,
    @Query('section') section?: string,
  ) {
    for (const s of section ? [section] : GUIDE_SECTIONS)
      guideAccess(u, s, 'add');
    return this.kitchen.importStarterGuides(
      u.restaurantId,
      u,
      section || undefined,
    );
  }

  @Auth('sop.view')
  @Patch('guides/:id')
  async updateGuide(
    @CurrentUser() u: SessionUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const dto = parse(kitchenGuideSchema, body);
    guideAccess(u, await this.kitchen.guideSection(u.restaurantId, id), 'edit');
    guideAccess(u, dto.section, 'edit');
    return this.kitchen.updateGuide(u.restaurantId, u, id, dto);
  }

  @Auth('sop.view')
  @Delete('guides/:id')
  async deleteGuide(@CurrentUser() u: SessionUser, @Param('id') id: string) {
    guideAccess(
      u,
      await this.kitchen.guideSection(u.restaurantId, id),
      'delete',
    );
    return this.kitchen.deleteGuide(u.restaurantId, id);
  }

  // ------------------------------------------------------------------ Logs

  @Auth('kitchen.logs.view')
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
  @Auth('kitchen.logs.add')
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
  @Auth('kitchen.logs.delete')
  @Delete('logs/:id')
  async deleteLog(
    @CurrentUser() u: SessionUser,
    @Query('branchId') branchId: string,
    @Param('id') id: string,
  ) {
    return this.kitchen.deleteLog(await this.branch(u, branchId), id);
  }

  // ------------------------------------------------------------- Directory

  @Auth('kitchen.directory.view')
  @Get('vendors')
  vendors(@CurrentUser() u: SessionUser) {
    return this.kitchen.listVendors(u.restaurantId);
  }

  @Auth('kitchen.directory.add')
  @Post('vendors')
  createVendor(@CurrentUser() u: SessionUser, @Body() body: unknown) {
    return this.kitchen.createVendor(u.restaurantId, parse(vendorSchema, body));
  }

  @Auth('kitchen.directory.edit')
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

  @Auth('kitchen.directory.delete')
  @Delete('vendors/:id')
  deleteVendor(@CurrentUser() u: SessionUser, @Param('id') id: string) {
    return this.kitchen.deleteVendor(u.restaurantId, id);
  }

  // ------------------------------------------------------------- Photo log

  // A chef sends a plated photo from the dish page.
  @Auth('kitchen.dishes.photo')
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

  @Auth('kitchen.photos.view')
  @Get('photos')
  photos(@CurrentUser() u: SessionUser, @Query('sopId') sopId?: string) {
    return this.kitchen.listPhotos(u.restaurantId, sopId || undefined);
  }

  @Auth('kitchen.photos.delete')
  @Delete('photos/:id')
  deletePhoto(@CurrentUser() u: SessionUser, @Param('id') id: string) {
    return this.kitchen.deletePhoto(u.restaurantId, id);
  }

  // ---------------------------------------------------------------- Import

  // A RasoiOS bundle (.json) or a Kitchen SOP file (.html), up to 25 MB.
  @Auth('kitchen.tools.import')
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
  @Auth('kitchen.tools.import')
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

  @Auth('kitchen.tools.import')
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
  @Auth('kitchen.tools.import')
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
