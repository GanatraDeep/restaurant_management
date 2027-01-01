import { createHash } from 'node:crypto';
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  TARGET_LANGS,
  collectLTexts,
  needsTranslation,
  type TargetLang,
} from './ltext-walk';

/**
 * Machine translation of kitchen content (English → Hindi, Gujarati,
 * Marathi) through Google Translate's free web endpoint.
 *
 * That endpoint is unofficial and throttles: requests are paced, several
 * lines go in one request, every result is cached by its English, and when
 * Google refuses we pause for a while and pick the work up again. Until a
 * line is translated, screens show the English (as before).
 *
 * Work arrives two ways: a sweep every 30 s picks up whatever was saved
 * since the last sweep (dish, page, checklist, playbook, section), and
 * "Translate all" queues a whole kitchen.
 */

const ENDPOINT =
  'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&dt=t';
const SEP = '\n|||\n';
const MAX_CHARS = 3500;
const PACE_MS = 1200;
const PAUSE_MS = 15 * 60_000;
const SWEEP_MS = 30_000;

type Model =
  'sop' | 'kitchenGuide' | 'sopCategory' | 'playbook' | 'checklistTemplate';

/** JSON columns that hold text a cook reads. */
const FIELDS: Record<Model, string[]> = {
  sop: [
    'title',
    'ingredients',
    'steps',
    'packaging',
    'accompaniments',
    'plating',
    'quiz',
    'description',
    'servingFormat',
    'doList',
    'dontList',
    'packingNotes',
    'allergenNotes',
    'variantMedia',
  ],
  kitchenGuide: [
    'title',
    'frequency',
    'target',
    'points',
    'rows',
    'groups',
    'doList',
    'dontList',
  ],
  sopCategory: ['name'],
  playbook: ['title', 'sections'],
  checklistTemplate: ['name', 'items'],
};
const MODELS = Object.keys(FIELDS) as Model[];

const hash = (s: string) => createHash('sha256').update(s).digest('hex');

class Blocked extends Error {}

@Injectable()
export class TranslateService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(TranslateService.name);
  private readonly enabled = process.env.TRANSLATE !== 'off';
  private queue: { model: Model; id: string }[] = [];
  private queued = new Set<string>();
  private running = false;
  private pausedUntil = 0;
  private lastRequest = 0;
  private lastError: string | null = null;
  private timer?: NodeJS.Timeout;
  private since = new Date();
  /** Translated lines per restaurant since the server started (for the status line). */
  private done = new Map<string, number>();
  private owner = new Map<string, string>();

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (!this.enabled) return;
    this.timer = setInterval(() => void this.sweep(), SWEEP_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  // ------------------------------------------------------------- queueing

  private push(model: Model, id: string, restaurantId?: string) {
    const k = `${model}:${id}`;
    if (restaurantId) this.owner.set(k, restaurantId);
    if (this.queued.has(k)) return;
    this.queued.add(k);
    this.queue.push({ model, id });
    void this.run();
  }

  /** Whatever was saved since the last sweep. */
  private async sweep() {
    const from = this.since;
    this.since = new Date();
    try {
      for (const model of MODELS) {
        const rows = await this.delegate(model).findMany({
          where: { updatedAt: { gte: from } },
          select: { id: true },
        });
        rows.forEach((r: { id: string }) => this.push(model, r.id));
      }
    } catch (e) {
      this.log.warn(`sweep failed: ${(e as Error).message}`);
    }
  }

  /** "Translate all": every piece of one restaurant's kitchen content. */
  async queueRestaurant(restaurantId: string) {
    const where = (m: Model) =>
      m === 'checklistTemplate'
        ? { branch: { restaurantId } }
        : { restaurantId };
    let n = 0;
    for (const model of MODELS) {
      const rows = await this.delegate(model).findMany({
        where: where(model),
        select: { id: true },
      });
      rows.forEach((r: { id: string }) => this.push(model, r.id, restaurantId));
      n += rows.length;
    }
    return { queued: n };
  }

  status(restaurantId: string) {
    const mine = [...this.queued].filter(
      (k) => this.owner.get(k) === restaurantId,
    ).length;
    return {
      enabled: this.enabled,
      waiting: mine,
      waitingAll: this.queue.length,
      translatedLines: this.done.get(restaurantId) ?? 0,
      pausedUntil:
        this.pausedUntil > Date.now()
          ? new Date(this.pausedUntil).toISOString()
          : null,
      lastError: this.lastError,
    };
  }

  // ------------------------------------------------------------- the work

  private async run() {
    if (this.running || !this.enabled) return;
    this.running = true;
    try {
      while (this.queue.length) {
        const wait = this.pausedUntil - Date.now();
        if (wait > 0) {
          // Google said no: come back later, keep the queue.
          setTimeout(() => void this.run(), wait).unref?.();
          return;
        }
        const job = this.queue[0];
        try {
          await this.translateRecord(job.model, job.id);
          this.queue.shift();
          this.queued.delete(`${job.model}:${job.id}`);
          this.owner.delete(`${job.model}:${job.id}`);
        } catch (e) {
          if (e instanceof Blocked) {
            this.pausedUntil = Date.now() + PAUSE_MS;
            this.lastError =
              'Google Translate is busy — trying again in 15 minutes';
            this.log.warn(this.lastError);
            continue;
          }
          // A record we can't handle: drop it rather than stall the queue.
          this.log.warn(
            `translate ${job.model} ${job.id}: ${(e as Error).message}`,
          );
          this.queue.shift();
          this.queued.delete(`${job.model}:${job.id}`);
        }
      }
      this.lastError = null;
    } finally {
      this.running = false;
    }
  }

  private delegate(model: Model) {
    // All five delegates share findMany / findUnique / update.
    return this.prisma[model] as unknown as {
      findMany: (a: object) => Promise<{ id: string }[]>;
      findUnique: (a: object) => Promise<Record<string, unknown> | null>;
      update: (a: object) => Promise<unknown>;
    };
  }

  private async translateRecord(model: Model, id: string) {
    const fields = FIELDS[model];
    const select = Object.fromEntries([...fields, 'id'].map((f) => [f, true]));
    if (model !== 'checklistTemplate') select.restaurantId = true;
    const row = await this.delegate(model).findUnique({
      where: { id },
      select,
    });
    if (!row) return;

    const texts = fields.flatMap((f) => collectLTexts(row[f]));
    if (!texts.length) return;

    let changed = 0;
    for (const lang of TARGET_LANGS) {
      const machine = await this.machineSources(
        lang,
        texts.map((t) => t[lang]).filter((v): v is string => !!v?.trim()),
      );
      const todo = texts.filter((t) =>
        needsTranslation(t.en!, t[lang], (x) => machine.get(x.trim())),
      );
      if (!todo.length) continue;
      const out = await this.translateMany(
        [...new Set(todo.map((t) => t.en!.trim()))],
        lang,
      );
      for (const t of todo) {
        const v = out.get(t.en!.trim());
        if (v) {
          t[lang] = v;
          changed++;
        }
      }
    }
    if (!changed) return;

    // The objects in `texts` are inside `row`, so the row now holds the translations.
    await this.delegate(model).update({
      where: { id },
      data: Object.fromEntries(
        fields.map((f) => [
          f,
          (row[f] ?? Prisma.DbNull) as Prisma.InputJsonValue,
        ]),
      ),
    });
    const rid =
      (row.restaurantId as string | undefined) ??
      this.owner.get(`${model}:${id}`);
    if (rid) this.done.set(rid, (this.done.get(rid) ?? 0) + changed);
  }

  /** For texts in a language: the English each machine translation came from. */
  private async machineSources(lang: TargetLang, texts: string[]) {
    const map = new Map<string, string>();
    if (!texts.length) return map;
    const byHash = new Map(texts.map((t) => [hash(t.trim()), t.trim()]));
    const rows = await this.prisma.translationCache.findMany({
      where: { lang, resultHash: { in: [...byHash.keys()] } },
      select: { resultHash: true, source: true },
    });
    for (const r of rows) {
      const t = byHash.get(r.resultHash);
      if (t) map.set(t, r.source);
    }
    return map;
  }

  /** English → lang for many lines: from the cache, the rest from Google. */
  async translateMany(sources: string[], lang: TargetLang) {
    const out = new Map<string, string>();
    const cached = await this.prisma.translationCache.findMany({
      where: { lang, sourceHash: { in: sources.map(hash) } },
      select: { source: true, result: true },
    });
    cached.forEach((c) => out.set(c.source, c.result));
    const missing = sources.filter((s) => !out.has(s));

    // Several lines per request, split back on the separator.
    const batches: string[][] = [];
    let cur: string[] = [];
    let len = 0;
    for (const s of missing) {
      if (cur.length && len + s.length + SEP.length > MAX_CHARS) {
        batches.push(cur);
        cur = [];
        len = 0;
      }
      cur.push(s);
      len += s.length + SEP.length;
    }
    if (cur.length) batches.push(cur);

    for (const batch of batches) {
      let parts = (await this.google(batch.join(SEP), lang)).split(SEP.trim());
      if (parts.length !== batch.length) {
        // The separator got mangled: one line at a time.
        parts = [];
        for (const s of batch) parts.push(await this.google(s, lang));
      }
      const rows = batch.map((source, i) => ({
        source,
        result: parts[i].trim(),
      }));
      // The content schema allows 2000 characters per language.
      for (const r of rows) if (r.result.length > 2000) r.result = '';
      for (const r of rows) if (r.result) out.set(r.source, r.result);
      await this.prisma.translationCache.createMany({
        data: rows
          .filter((r) => r.result)
          .map((r) => ({
            lang,
            source: r.source,
            sourceHash: hash(r.source),
            result: r.result,
            resultHash: hash(r.result),
          })),
        skipDuplicates: true,
      });
    }
    return out;
  }

  private async google(q: string, lang: TargetLang): Promise<string> {
    const wait = this.lastRequest + PACE_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this.lastRequest = Date.now();
    let res: Response;
    try {
      res = await fetch(`${ENDPOINT}&tl=${lang}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded;charset=UTF-8',
        },
        body: new URLSearchParams({ q }).toString(),
        redirect: 'manual',
        signal: AbortSignal.timeout(20_000),
      });
    } catch (e) {
      throw new Blocked((e as Error).message);
    }
    // A redirect to google.com/sorry or a 429 means "too many requests".
    if (
      res.status === 429 ||
      (res.status >= 300 && res.status < 400) ||
      res.status >= 500
    )
      throw new Blocked(`HTTP ${res.status}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as [[string | null, ...unknown[]][] | null];
    return (data?.[0] ?? []).map((seg) => seg?.[0] ?? '').join('');
  }
}
