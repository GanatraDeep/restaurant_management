"use client";

import { T, dual, tr } from "@/lib/i18n/context";

import { Check, ExternalLink, Lock, NotebookPen, Pencil, Phone, Plus, Save, Shield, Trash2, Users, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  COMMUNITY_MEMBER_STATUSES,
  COMMUNITY_MEMBER_TYPES,
  type CommunityMemberDto,
  type LText,
} from "@nodedr-restaurant/types";
import { Bi, EmptyState, KitchenHeader, useBi } from "@/components/kitchen/kit";
import { NATIVE_SELECT } from "@/components/sop/ltext-field";
import { PhotoList } from "@/components/sop/sop-editor";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useCurrentUser } from "@/hooks/use-auth";
import {
  useCommunity,
  useCommunityActions,
  type CommunityMemberRow,
  type CommunityTopicRow,
} from "@/hooks/use-kitchen";
import { ApiError } from "@/lib/api";
import { COMMUNITY_HERO, COMMUNITY_RULES, INDUSTRY_PULSE, MEMBER_TYPE_LABEL, featuredIndex } from "@/lib/community";
import { BRAND } from "@/lib/kitchen";
import { cn } from "@/lib/utils";

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong");
const topicText = (t: CommunityTopicRow): LText => ({ en: t.title, hi: t.titleHi ?? "" });

const HEADER = {
  back: { href: "/sop", label: "Back to Kitchen" },
  eyebrow: "Owner only",
  title: { en: "Community", hi: "कम्युनिटी", gu: "સમુદાય", mr: "समुदाय" },
  icon: "community",
} as const;

/** First visit: keep the app private, or open the owner's private circle. */
function Choice({ onPick, busy }: { onPick: (m: "PERSONAL" | "COMMUNITY") => void; busy: boolean }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <h2 className="text-base font-bold"><Bi t={{ en: "How do you want to use this space?", hi: "आप इस जगह का इस्तेमाल कैसे करना चाहते हैं?", gu: "તમે આ જગ્યાનો ઉપયોગ કેવી રીતે કરવા માંગો છો?", mr: "तुम्हाला ही जागा कशी वापरायची आहे?" }} /></h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <button type="button" disabled={busy} onClick={() => onPick("PERSONAL")} className="flex flex-col gap-1 rounded-xl border border-border bg-secondary/50 p-4 text-left transition hover:border-[#4A7FA6] disabled:opacity-60">
          <span className="flex items-center gap-2 font-semibold"><Lock className="h-4 w-4 text-[#3b6a8f]" /> <Bi t={{ en: "Personal / internal use only", hi: "केवल व्यक्तिगत / आंतरिक उपयोग", gu: "ફક્ત વ્યક્તિગત / આંતરિક ઉપયોગ", mr: "केवळ वैयक्तिक / अंतर्गत वापर" }} subClassName="text-xs font-normal" /></span>
          <span className="text-sm text-muted-foreground"><T s={"Keep the app private to your own kitchen. Nothing about your SOPs, checklists or data changes."} /></span>
        </button>
        <button type="button" disabled={busy} onClick={() => onPick("COMMUNITY")} className="flex flex-col gap-1 rounded-xl border-2 border-[#4A7FA6] bg-[#E8F0F6] p-4 text-left transition hover:bg-[#dde9f3] disabled:opacity-60 dark:bg-[#17283a]">
          <span className="flex items-center gap-2 font-semibold"><Users className="h-4 w-4 text-[#3b6a8f]" /> <Bi t={{ en: "Join the private community", hi: "प्राइवेट कम्युनिटी से जुड़ें", gu: "ખાનગી સમુદાયમાં જોડાઓ", mr: "खाजगी समुदायात सामील व्हा" }} subClassName="text-xs font-normal" /></span>
          <span className="text-sm text-muted-foreground"><T s={"A close-knit circle of fellow F&B founders, brand owners, chefs and experts — curated by you, one real person at a time."} /></span>
        </button>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        <T s={"Only you (the owner) can see this. It is your own list of people you know — it does not connect to other restaurants' apps."} />
      </p>
    </div>
  );
}

function MemberDialog({ member, onClose }: { member?: CommunityMemberRow; onClose: () => void }) {
  const { saveMember, deleteMember } = useCommunityActions();
  const [f, setF] = useState<CommunityMemberDto>({
    name: member?.name ?? "",
    nameHi: member?.nameHi ?? "",
    type: member?.type ?? "FOUNDER",
    business: member?.business ?? "",
    city: member?.city ?? "",
    phone: member?.phone ?? "",
    website: member?.website ?? "",
    status: member?.status ?? "MEMBER",
    notes: member?.notes ?? "",
    photoUrl: member?.photoUrl ?? null,
  });
  const set = (k: keyof CommunityMemberDto) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target.value });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>{member ? "Edit member" : "Add member"}</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5"><Label htmlFor="cm-name"><T s={"Name"} /></Label><Input id="cm-name" value={f.name} onChange={set("name")} placeholder={tr("Rohan Mehta")} /></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="cm-name-hi"><T s={"Name (Hindi)"} /></Label><Input id="cm-name-hi" value={f.nameHi} onChange={set("nameHi")} /></div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1.5 text-sm">
              <T s={"Type"} />
              <select className={NATIVE_SELECT} value={f.type} onChange={set("type")}>
                {COMMUNITY_MEMBER_TYPES.map((t) => <option key={t} value={t}>{MEMBER_TYPE_LABEL[t].en}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <T s={"Status"} />
              <select className={NATIVE_SELECT} value={f.status} onChange={set("status")}>
                {COMMUNITY_MEMBER_STATUSES.map((s) => <option key={s} value={s}>{s === "MEMBER" ? "Member (confirmed)" : "Interested (not yet confirmed)"}</option>)}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5"><Label htmlFor="cm-biz"><T s={"Business / brand"} /></Label><Input id="cm-biz" value={f.business} onChange={set("business")} /></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="cm-city"><T s={"City"} /></Label><Input id="cm-city" value={f.city} onChange={set("city")} /></div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5"><Label htmlFor="cm-phone"><T s={"Phone"} /></Label><Input id="cm-phone" inputMode="tel" value={f.phone} onChange={set("phone")} /></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="cm-web"><T s={"Website"} /></Label><Input id="cm-web" value={f.website} onChange={set("website")} placeholder="https://" /></div>
          </div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="cm-notes"><T s={"Notes"} /></Label><Textarea id="cm-notes" rows={3} value={f.notes} onChange={set("notes")} placeholder={tr("How you know them, what they specialise in…")} /></div>
          <PhotoList label={tr("Photo")} photos={f.photoUrl ? [f.photoUrl] : []} onChange={(p) => setF({ ...f, photoUrl: p[p.length - 1] ?? null })} max={1} />
          <div className="flex justify-end gap-2">
            {member && (
              <Button variant="outline" className="mr-auto gap-1.5 text-destructive" onClick={() => confirm(`Delete ${member.name}?`) && deleteMember.mutate(member.id, { onSuccess: onClose, onError: (e) => toast.error(errMsg(e)) })}>
                <Trash2 className="h-4 w-4" />{" "}<T s={"Delete"} />
              </Button>
            )}
            <Button variant="outline" onClick={onClose}><T s={"Cancel"} /></Button>
            <Button className={cn("gap-1.5", BRAND)} disabled={saveMember.isPending || !f.name.trim()} onClick={() => saveMember.mutate({ id: member?.id, dto: f }, { onSuccess: () => { toast.success(tr("Member saved")); onClose(); }, onError: (e) => toast.error(errMsg(e)) })}>
              <Save className="h-4 w-4" />{" "}<T s={"Save"} />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TopicDialog({ topic, onClose }: { topic?: CommunityTopicRow; onClose: () => void }) {
  const { saveTopic } = useCommunityActions();
  const [title, setTitle] = useState(topic?.title ?? "");
  const [titleHi, setTitleHi] = useState(topic?.titleHi ?? "");
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{topic ? "Edit topic" : "Add topic"}</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5"><Label htmlFor="ct-title"><T s={"Question or topic"} /></Label><Textarea id="ct-title" rows={3} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr("What's one thing you wish you'd known…")} /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="ct-title-hi"><T s={"In Hindi (optional)"} /></Label><Textarea id="ct-title-hi" rows={2} value={titleHi} onChange={(e) => setTitleHi(e.target.value)} /></div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}><T s={"Cancel"} /></Button>
            <Button className={cn("gap-1.5", BRAND)} disabled={saveTopic.isPending || !title.trim()} onClick={() => saveTopic.mutate({ id: topic?.id, dto: { title, titleHi, notes: topic?.notes ?? "" } }, { onSuccess: onClose, onError: (e) => toast.error(errMsg(e)) })}>
              <Save className="h-4 w-4" />{" "}<T s={"Save"} />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TopicCard({ topic, onEdit }: { topic: CommunityTopicRow; onEdit: () => void }) {
  const { saveTopic, deleteTopic } = useCommunityActions();
  const [noting, setNoting] = useState(false);
  const [note, setNote] = useState(topic.notes ?? "");
  const saveNote = () =>
    saveTopic.mutate(
      { id: topic.id, dto: { title: topic.title, titleHi: topic.titleHi ?? "", notes: note } },
      { onSuccess: () => setNoting(false), onError: (e) => toast.error(errMsg(e)) },
    );
  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold"><Bi t={topicText(topic)} subClassName="text-xs font-normal" /></p>
          {topic.notes && !noting && <p className="mt-1.5 flex gap-1.5 text-sm text-muted-foreground"><NotebookPen className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {topic.notes}</p>}
        </div>
        <div className="flex shrink-0 gap-0.5">
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={tr("Your take")} onClick={() => setNoting((v) => !v)}><NotebookPen className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={tr("Edit topic")} onClick={onEdit}><Pencil className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" aria-label={tr("Delete topic")} onClick={() => confirm(tr("Delete this topic?")) && deleteTopic.mutate(topic.id)}><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>
      {noting && (
        <div className="mt-2 flex gap-1.5">
          <Input autoFocus value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === "Enter" && saveNote()} placeholder={tr("Your take, reflection, or answer…")} />
          <Button size="icon" className={cn("shrink-0", BRAND)} aria-label={tr("Save note")} onClick={saveNote}><Check className="h-4 w-4" /></Button>
          <Button size="icon" variant="ghost" className="shrink-0" aria-label={tr("Cancel")} onClick={() => { setNote(topic.notes ?? ""); setNoting(false); }}><X className="h-4 w-4" /></Button>
        </div>
      )}
    </div>
  );
}

function MemberCard({ m, onEdit }: { m: CommunityMemberRow; onEdit: () => void }) {
  const { main } = useBi();
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
      <button type="button" onClick={onEdit} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        {m.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={m.photoUrl} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
        ) : (
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#E8F0F6] text-lg font-bold text-[#4A7FA6] dark:bg-[#17283a]">{m.name[0]?.toUpperCase()}</span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="truncate font-semibold">{m.name}</span>
            {m.status === "INTERESTED" ? (
              <span className="rounded-full bg-[#FBF0DC] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#6b4a0e] dark:bg-[#3a2e14] dark:text-[#f2cd7a]"><T s={"Interested"} /></span>
            ) : (
              <span className="rounded-full bg-[#E7F3E8] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#2f7139] dark:bg-[#17301b] dark:text-[#8fd49a]"><T s={"Member"} /></span>
            )}
          </span>
          <span className="block truncate text-xs text-muted-foreground">{[m.business, main(MEMBER_TYPE_LABEL[m.type]), m.city].filter(Boolean).join(" · ")}</span>
        </span>
      </button>
      <div className="flex shrink-0 gap-1">
        {m.phone && <a href={`tel:${m.phone}`} aria-label={`Call ${m.name}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-[#3D8B49] text-white"><Phone className="h-4 w-4" /></a>}
        {m.website && <a href={m.website} target="_blank" rel="noopener noreferrer" aria-label={`${m.name} website`} className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-secondary"><ExternalLink className="h-4 w-4" /></a>}
      </div>
    </div>
  );
}

function SectionTitle({ t }: { t: LText }) {
  return <h2 className="mt-2 text-base font-bold"><Bi t={t} subClassName="text-xs font-normal" /></h2>;
}

function Circle({ topics, members }: { topics: CommunityTopicRow[]; members: CommunityMemberRow[] }) {
  const [member, setMember] = useState<CommunityMemberRow | "new" | null>(null);
  const [topic, setTopic] = useState<CommunityTopicRow | "new" | null>(null);
  const featured = topics[featuredIndex(topics.length)];
  const confirmed = members.filter((m) => m.status === "MEMBER").length;
  return (
    <>
      <div className="rounded-2xl border border-[#4A7FA6]/50 bg-[linear-gradient(135deg,#E8F0F6,transparent)] p-5 dark:bg-[linear-gradient(135deg,#17283a,transparent)]">
        <p className="text-base font-extrabold text-[#3b6a8f] dark:text-[#a5c8e6]"><Bi t={COMMUNITY_HERO.title} subClassName="text-xs font-semibold" /></p>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground"><Bi t={COMMUNITY_HERO.body} subClassName="mt-2 text-sm" /></p>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="flex items-center gap-2 text-sm font-bold"><Shield className="h-4 w-4 text-[#3b6a8f]" /> <Bi t={{ en: "The ground rules", hi: "नियम", gu: "જમીન નિયમો", mr: "ग्राउंड नियम" }} subClassName="text-xs font-normal" /></p>
        <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
          {COMMUNITY_RULES.map((r) => <li key={r.en}><Bi t={r} subClassName="text-xs" /></li>)}
        </ul>
      </div>

      {featured && (
        <div className="rounded-2xl bg-[#3b6a8f] p-5 text-white dark:bg-[#24435c]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-white/80">{dual("This week's question", "इस हफ्ते का सवाल", " · ")}</p>
          <p className="mt-2 text-lg font-bold leading-snug">{featured.title}</p>
          {featured.titleHi && <p className="mt-1 text-sm text-white/85">{featured.titleHi}</p>}
        </div>
      )}

      <SectionTitle t={{ en: "Industry Pulse", hi: "इंडस्ट्री पल्स", gu: "ઉદ્યોગ પલ્સ", mr: "उद्योग पल्स" }} />
      <div className="grid gap-3 md:grid-cols-2">
        {INDUSTRY_PULSE.map((p) => (
          <article key={p.id} className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4">
            <h3 className="font-bold"><Bi t={p.title} subClassName="text-xs font-semibold" /></h3>
            <p className="text-sm text-muted-foreground"><Bi t={p.body} subClassName="mt-1 text-sm" /></p>
            <p className="flex gap-2 rounded-lg bg-[#E8F0F6] p-2.5 text-sm text-[#3b6a8f] dark:bg-[#17283a] dark:text-[#a5c8e6]">
              <Users className="mt-0.5 h-4 w-4 shrink-0" /> <span><Bi t={p.angle} subClassName="mt-1 text-xs" /></span>
            </p>
          </article>
        ))}
      </div>

      <div className="mt-2 flex items-end justify-between gap-2">
        <SectionTitle t={{ en: "Unheard voices — topics", hi: "अनसुनी आवाज़ें — विषय", gu: "ન સાંભળેલા અવાજો - વિષયો", mr: "न ऐकलेले आवाज - विषय" }} />
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setTopic("new")}><Plus className="h-4 w-4" />{" "}<T s={"Add topic"} /></Button>
      </div>
      {topics.length ? (
        <div className="flex flex-col gap-2">{topics.map((t) => <TopicCard key={t.id} topic={t} onEdit={() => setTopic(t)} />)}</div>
      ) : (
        <EmptyState title={tr("No topics yet")} sub={tr("Add the questions you want to think through with your circle. One is picked as this week's question.")} />
      )}

      <div className="mt-2 flex items-end justify-between gap-2">
        <div>
          <SectionTitle t={{ en: "Members", hi: "सदस्य", gu: "સભ્યો", mr: "सदस्य" }} />
          {members.length > 0 && <p className="text-xs text-muted-foreground">{confirmed} member{confirmed === 1 ? "" : "s"} · {members.length - confirmed} interested</p>}
        </div>
        <Button size="sm" className={cn("gap-1.5", BRAND)} onClick={() => setMember("new")}><Plus className="h-4 w-4" />{" "}<T s={"Add member"} /></Button>
      </div>
      {members.length ? (
        <div className="grid gap-2 md:grid-cols-2">{members.map((m) => <MemberCard key={m.id} m={m} onEdit={() => setMember(m)} />)}</div>
      ) : (
        <EmptyState title={tr("No members yet")} sub={tr("Add the founders, chefs and experts you personally know.")} />
      )}

      {member && <MemberDialog member={member === "new" ? undefined : member} onClose={() => setMember(null)} />}
      {topic && <TopicDialog topic={topic === "new" ? undefined : topic} onClose={() => setTopic(null)} />}
    </>
  );
}

export default function CommunityPage() {
  const { data: me } = useCurrentUser();
  const isOwner = me?.user?.roleName === "OWNER";
  const { data, isLoading } = useCommunity(isOwner);
  const { setMode } = useCommunityActions();
  const pick = (mode: "PERSONAL" | "COMMUNITY" | null) => setMode.mutate(mode, { onError: (e) => toast.error(errMsg(e)) });

  if (me && !isOwner) {
    return (
      <div className="flex flex-col gap-5">
        <KitchenHeader {...HEADER} />
        <EmptyState title={tr("Owner access only")} sub={tr("Community is the owner's private space.")} />
      </div>
    );
  }
  const mode = data?.mode ?? null;
  return (
    <div className="flex flex-col gap-4">
      <KitchenHeader
        {...HEADER}
        sub={mode === "COMMUNITY" ? { en: "Your private circle of people you know", hi: "आपके जानने वालों का प्राइवेट सर्कल", gu: "તમે જાણો છો તે લોકોનું તમારું ખાનગી વર્તુળ", mr: "तुमच्या ओळखीच्या लोकांचे तुमचे खाजगी मंडळ" } : undefined}
        actions={mode ? <Button size="sm" variant="outline" disabled={setMode.isPending} onClick={() => pick(null)}><T s={"Change my choice"} /></Button> : undefined}
      />
      {isLoading || !me ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : !mode ? (
        <Choice onPick={pick} busy={setMode.isPending} />
      ) : mode === "PERSONAL" ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-center">
          <p className="font-bold"><Bi t={{ en: "You're set to personal / internal use.", hi: "आप वर्तमान में केवल व्यक्तिगत उपयोग पर हैं।", gu: "તમે વ્યક્તિગત / આંતરિક ઉપયોગ માટે સેટ છો.", mr: "तुम्ही वैयक्तिक / अंतर्गत वापरासाठी सेट आहात." }} subClassName="text-xs font-normal" /></p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground"><T s={"The app stays private to your kitchen. You can explore the community anytime — nothing is lost by switching."} /></p>
          <Button className={cn("mt-4", BRAND)} disabled={setMode.isPending} onClick={() => pick("COMMUNITY")}><T s={"Explore the community instead"} /></Button>
        </div>
      ) : (
        <Circle topics={data?.topics ?? []} members={data?.members ?? []} />
      )}
    </div>
  );
}
