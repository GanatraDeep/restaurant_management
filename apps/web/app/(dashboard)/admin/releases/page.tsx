"use client";

import { RELEASE_TAG_RE } from "@nodedr-restaurant/types";
import { CheckCircle2, ExternalLink, Loader2, Megaphone, Rocket, RotateCcw, ServerCog, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useReleaseActions, useReleases, type AppRelease, type ProductUpdateNote } from "@/hooks/use-admin";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong");

const STATUS: Record<AppRelease["status"], { label: string; variant: "secondary" | "outline" | "destructive" | "default" }> = {
  AVAILABLE: { label: "Waiting for approval", variant: "default" },
  DEPLOYING: { label: "Deploying…", variant: "secondary" },
  DEPLOYED: { label: "Was live", variant: "secondary" },
  FAILED: { label: "Failed — rolled back", variant: "destructive" },
  SKIPPED: { label: "Skipped", variant: "outline" },
};

function when(iso: string | null) {
  return iso
    ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : "";
}

type Note = Omit<ProductUpdateNote, "publishedAt">;
const EMPTY_NOTE: Note = { title: "", body: "", audience: "OWNERS" };
const noteOk = (n: Note) => n.title.trim().length >= 3 && n.body.trim().length >= 10;

/** Title, "what changed and how to use it", and who should see it. */
function NoteFields({ note, onChange }: { note: Note; onChange: (n: Note) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="note-title">Title</Label>
        <Input
          id="note-title"
          maxLength={120}
          placeholder="e.g. Bill controls: stop ₹0 bills"
          value={note.title}
          onChange={(e) => onChange({ ...note, title: e.target.value })}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="note-body">What&rsquo;s new and how to use it</Label>
        <Textarea
          id="note-body"
          rows={7}
          maxLength={5000}
          placeholder={"What it does, then the steps:\n1. Go to Settings > Bill controls\n2. Switch on ..."}
          value={note.body}
          onChange={(e) => onChange({ ...note, body: e.target.value })}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Show it to</Label>
        <div className="flex gap-2" role="radiogroup" aria-label="Show it to">
          {(
            [
              ["OWNERS", "Owners & administrators"],
              ["EVERYONE", "All staff"],
            ] as const
          ).map(([v, label]) => (
            <Button
              key={v}
              type="button"
              size="sm"
              role="radio"
              aria-checked={note.audience === v}
              variant={note.audience === v ? "default" : "outline"}
              onClick={() => onChange({ ...note, audience: v })}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}

function ReleaseRow({
  r,
  current,
  busy,
  onDeploy,
  onSkip,
  onNote,
}: {
  r: AppRelease;
  current: boolean;
  busy: boolean;
  onDeploy: (r: AppRelease) => void;
  onSkip: (r: AppRelease) => void;
  onNote: (r: AppRelease) => void;
}) {
  const [title, ...rest] = (r.message ?? "").split("\n");
  const s = STATUS[r.status];
  return (
    <li className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-semibold text-foreground">{r.tag}</span>
          {current ? (
            <Badge className="bg-success/15 text-success">Live now</Badge>
          ) : (
            <Badge variant={s.variant}>{s.label}</Badge>
          )}
          {r.url && (
            <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              commit <ExternalLink className="size-3" />
            </a>
          )}
        </div>
        {title && <p className="mt-1 text-sm break-words text-foreground">{title}</p>}
        {rest.join("\n").trim() && (
          <p className="mt-1 line-clamp-3 text-xs whitespace-pre-line text-muted-foreground">{rest.join("\n").trim()}</p>
        )}
        <p className="mt-1 text-xs text-muted-foreground">
          {[r.author, `published ${when(r.createdAt)}`, r.deployedAt && `deployed ${when(r.deployedAt)}`].filter(Boolean).join(" · ")}
        </p>
        {r.status === "FAILED" && r.error && <p className="mt-1 text-xs break-words text-destructive">{r.error}</p>}
        {r.announcement && (
          <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Megaphone className="size-3.5 text-primary" />
            What&rsquo;s new &ldquo;{r.announcement.title}&rdquo; —{" "}
            {r.announcement.publishedAt ? `sent to restaurants ${when(r.announcement.publishedAt)}` : "sends to restaurants when this version is live"}
          </p>
        )}
      </div>
      {r.status !== "SKIPPED" && !r.announcement?.publishedAt && (
        <Button size="sm" variant="ghost" className="shrink-0" onClick={() => onNote(r)}>
          <Megaphone className="size-3.5" data-icon="inline-start" />
          {r.announcement ? "Edit what's new" : current ? "Tell restaurants" : "Add what's new"}
        </Button>
      )}
      {!current && r.status !== "DEPLOYING" && (
        <div className="flex shrink-0 gap-2">
          <Button size="sm" disabled={busy} onClick={() => onDeploy(r)} variant={r.status === "AVAILABLE" ? "default" : "outline"}>
            {r.status === "AVAILABLE" ? (
              <>
                <Rocket className="size-3.5" data-icon="inline-start" />
                Deploy to production
              </>
            ) : (
              <>
                <RotateCcw className="size-3.5" data-icon="inline-start" />
                Deploy this version
              </>
            )}
          </Button>
          {(r.status === "AVAILABLE" || r.status === "FAILED") && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => onSkip(r)}>
              Skip
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

export default function AdminReleasesPage() {
  const { data, isLoading, isError } = useReleases();
  const { deploy, skip, add, announce, removeAnnouncement } = useReleaseActions();
  const [confirm, setConfirmRaw] = useState<AppRelease | null>(null);
  // "Tell restaurants about this update" in the deploy dialog.
  const [tell, setTell] = useState(false);
  const [note, setNote] = useState<Note>(EMPTY_NOTE);
  const [noteFor, setNoteFor] = useState<AppRelease | null>(null);
  const setConfirm = (r: AppRelease | null) => {
    setConfirmRaw(r);
    if (r) {
      setTell(!!r.announcement);
      setNote(r.announcement ? { title: r.announcement.title, body: r.announcement.body, audience: r.announcement.audience } : EMPTY_NOTE);
    }
  };
  const openNote = (r: AppRelease) => {
    setNote(r.announcement ? { title: r.announcement.title, body: r.announcement.body, audience: r.announcement.audience } : EMPTY_NOTE);
    setNoteFor(r);
  };
  const [manualTag, setManualTag] = useState("");

  const releases = data?.releases ?? [];
  const deploying = releases.find((r) => r.status === "DEPLOYING");
  const waiting = releases.filter((r) => r.status === "AVAILABLE" && r.tag !== data?.currentVersion);
  const history = releases.filter((r) => !(r.status === "AVAILABLE" && r.tag !== data?.currentVersion));
  const canDeploy = !!data?.updaterConfigured && !deploying;

  const doDeploy = (r: AppRelease) =>
    deploy.mutate({ id: r.id, announce: tell ? note : undefined }, {
      onSuccess: () => toast.success(`Deploying ${r.tag} — the app may be unavailable for a few seconds`),
      onError: (e) => toast.error(errMsg(e)),
    });

  if (isLoading) return <Skeleton className="h-64 rounded-xl" />;

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-3 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ServerCog className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-foreground">Production</h2>
            <p className="text-sm text-muted-foreground">
              Running <span className="font-mono font-medium text-foreground">{data?.currentVersion ?? "…"}</span>. New
              versions appear below after every push to <span className="font-mono">master</span>; nothing goes live
              until you deploy it.
            </p>
          </div>
        </div>
        {deploying && (
          <div className="flex items-start gap-2 rounded-lg bg-secondary p-3 text-sm">
            <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary" />
            <span>
              Deploying <span className="font-mono">{deploying.tag}</span>
              {data?.updater?.step ? ` — ${data.updater.step}` : ""}. If anything fails health checks, the current version
              is restored automatically.
            </span>
          </div>
        )}
        {isError && (
          <div className="flex items-start gap-2 rounded-lg bg-secondary p-3 text-sm">
            <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" />
            The server is restarting into the new version — this page reconnects by itself.
          </div>
        )}
        {data && !data.updaterConfigured && (
          <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
            This server has no updater, so it can&rsquo;t deploy itself (normal for local or development installs). Production
            servers set up with deploy/README.md have one.
          </div>
        )}
        {data?.updaterConfigured && !data.updaterReachable && !isError && (
          <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
            The updater isn&rsquo;t answering. On the server run: docker compose -f docker-compose.prod.yml up -d updater
          </div>
        )}
      </Card>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-foreground">Waiting for your decision</h2>
        {waiting.length === 0 ? (
          <Card className="flex items-center gap-2 p-5 text-sm text-muted-foreground">
            <CheckCircle2 className="size-4 text-success" /> Production is up to date with every announced version.
          </Card>
        ) : (
          <Card className="p-0">
            <ul className="divide-y divide-border">
              {waiting.map((r) => (
                <ReleaseRow key={r.id} r={r} current={false} busy={!canDeploy || deploy.isPending} onDeploy={setConfirm} onSkip={(x) => skip.mutate(x.id, { onError: (e) => toast.error(errMsg(e)) })} onNote={openNote} />
              ))}
            </ul>
          </Card>
        )}
      </section>

      {history.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-foreground">History</h2>
          <p className="text-sm text-muted-foreground">
            &ldquo;Deploy this version&rdquo; rolls production back (or forward) to any earlier version.
          </p>
          <Card className="p-0">
            <ul className="divide-y divide-border">
              {history.map((r) => (
                <ReleaseRow key={r.id} r={r} current={r.tag === data?.currentVersion} busy={!canDeploy || deploy.isPending} onDeploy={setConfirm} onSkip={(x) => skip.mutate(x.id, { onError: (e) => toast.error(errMsg(e)) })} onNote={openNote} />
              ))}
            </ul>
          </Card>
        </section>
      )}

      <Card className="flex flex-col gap-3 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-foreground">Add a version by tag</h2>
        <p className="text-sm text-muted-foreground">
          For an image that was published but not announced (e.g. the server was unreachable). Tags look like{" "}
          <span className="font-mono">sha-1a2b3c4</span>.
        </p>
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            const tag = manualTag.trim();
            if (!RELEASE_TAG_RE.test(tag)) return toast.error("Tag must look like sha-1a2b3c4 or 1.2.3");
            add.mutate(
              { tag },
              { onSuccess: () => { setManualTag(""); toast.success(`${tag} added`); }, onError: (err) => toast.error(errMsg(err)) },
            );
          }}
        >
          <Input value={manualTag} onChange={(e) => setManualTag(e.target.value)} placeholder="sha-1a2b3c4" className="font-mono sm:max-w-xs" aria-label="Image tag" />
          <Button type="submit" variant="outline" disabled={add.isPending}>
            Add version
          </Button>
        </form>
      </Card>

      <Dialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Deploy {confirm?.tag} to production?</DialogTitle>
            <DialogDescription>
              F Cartel restarts on this version — usually under a minute, during which the app may briefly not respond.
              Database changes in the new version are applied automatically. If the new version fails its health
              checks, the current version ({data?.currentVersion}) is restored.
            </DialogDescription>
          </DialogHeader>
          {confirm?.message && <p className="rounded-lg bg-secondary p-3 text-sm whitespace-pre-line">{confirm.message.split("\n")[0]}</p>}
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={tell} onChange={(e) => setTell(e.target.checked)} />
            <span>
              <span className="font-medium text-foreground">Tell all restaurants about this update</span>
              <span className="block text-xs text-muted-foreground">
                Sent once this version is live: a bell notification and a &ldquo;What&rsquo;s new&rdquo; popup the next time they open F Cartel.
              </span>
            </span>
          </label>
          {tell && <NoteFields note={note} onChange={setNote} />}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button
              disabled={tell && !noteOk(note)}
              onClick={() => {
                if (confirm) doDeploy(confirm);
                setConfirm(null);
              }}
            >
              <Rocket className="size-4" data-icon="inline-start" />
              Deploy
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!noteFor} onOpenChange={(o) => !o && setNoteFor(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>What&rsquo;s new in {noteFor?.tag}</DialogTitle>
            <DialogDescription>
              {noteFor?.tag === data?.currentVersion
                ? "This version is live: restaurants get it straight away (bell notification and a popup the next time they open F Cartel)."
                : "Saved now and sent to every restaurant once this version is live."}
            </DialogDescription>
          </DialogHeader>
          <NoteFields note={note} onChange={setNote} />
          <DialogFooter className="gap-2">
            {noteFor?.announcement && (
              <Button
                variant="ghost"
                className="mr-auto text-destructive"
                onClick={() =>
                  noteFor &&
                  removeAnnouncement.mutate(noteFor.id, {
                    onSuccess: () => {
                      toast.success("Note removed");
                      setNoteFor(null);
                    },
                    onError: (e) => toast.error(errMsg(e)),
                  })
                }
              >
                Remove
              </Button>
            )}
            <Button variant="outline" onClick={() => setNoteFor(null)}>
              Cancel
            </Button>
            <Button
              disabled={!noteOk(note) || announce.isPending}
              onClick={() =>
                noteFor &&
                announce.mutate(
                  { id: noteFor.id, note },
                  {
                    onSuccess: () => {
                      toast.success(noteFor.tag === data?.currentVersion ? "Sent to all restaurants" : "Saved - it goes out when this version is live");
                      setNoteFor(null);
                    },
                    onError: (e) => toast.error(errMsg(e)),
                  },
                )
              }
            >
              <Megaphone className="size-4" data-icon="inline-start" />
              {noteFor?.tag === data?.currentVersion ? "Send to restaurants" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
