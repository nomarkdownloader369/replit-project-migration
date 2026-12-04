import { useState } from "react";
import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MessageSquare, Plus, History, Workflow, Cable, ShieldCheck, CloudOff, CalendarClock, Film, CircleCheck, CircleX, RefreshCw, Loader2, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { createAssistantThread, getAssistantThreads, getAssistantActivity, getAssistantProviderStatus, getAssistantTasks, getAssistantAutomations, manageAssistantThread } from "@/lib/assistant.functions";
import { CloudFamCenter } from "@/components/site/assistant/ControlCenterPanels";
import { useStore } from "@/lib/store";

export function AssistantWorkspace() {
  const { lang } = useI18n();
  const { user } = useAuth();
  const ar = lang === "ar";
  const [tab, setTab] = useState("chat");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [threadQuery, setThreadQuery] = useState("");
  const [editingThread, setEditingThread] = useState<{ id: string; title: string } | null>(null);
  const [deletingThread, setDeletingThread] = useState<{ id: string; title: string } | null>(null);
  const [threadActionBusy, setThreadActionBusy] = useState(false);
  const [threadActionError, setThreadActionError] = useState("");
  const navigate = useNavigate();
  const client = useQueryClient();
  const create = useServerFn(createAssistantThread);
  const list = useServerFn(getAssistantThreads);
  const providerStatusFn = useServerFn(getAssistantProviderStatus);
  const threads = useQuery({ queryKey: ["assistant-threads", user?.id], queryFn: () => list(), enabled: user?.isAdmin === true });
  const providerStatus = useQuery({ queryKey: ["assistant-provider-status", user?.id], queryFn: () => providerStatusFn(), enabled: user?.isAdmin === true });
  const manageThread = useServerFn(manageAssistantThread);
  const visibleThreads = (threads.data ?? []).filter((thread) => thread.title.toLocaleLowerCase().includes(threadQuery.trim().toLocaleLowerCase()));
  async function saveThreadChange(action: "rename" | "delete") {
    const target = action === "rename" ? editingThread : deletingThread;
    if (!target || threadActionBusy) return;
    setThreadActionBusy(true); setThreadActionError("");
    try {
      await manageThread({ data: { threadId: target.id, action, title: action === "rename" ? editingThread?.title.trim() ?? "" : "", confirmed: true } });
      await Promise.all([
        client.invalidateQueries({ queryKey: ["assistant-threads", user?.id] }),
        client.invalidateQueries({ queryKey: ["assistant-activity", user?.id] }),
        client.invalidateQueries({ queryKey: ["assistant-conversation"] }),
      ]);
      if (action === "rename") setEditingThread(null);
      else {
        setDeletingThread(null);
        if (window.location.pathname.includes(target.id)) await navigate({ to: "/admin/assistant" });
      }
    } catch {
      setThreadActionError(ar ? "تعذر حفظ تغيير المحادثة." : "Could not save the conversation change.");
    } finally { setThreadActionBusy(false); }
  }
  async function newChat() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const thread = await create();
      await client.invalidateQueries({ queryKey: ["assistant-threads"] });
      setTab("chat");
      await navigate({ to: "/admin/assistant/$threadId", params: { threadId: thread.id } });
    } catch { setError(ar ? "تعذر إنشاء المحادثة. حاول مرة أخرى." : "Could not create a conversation. Please try again."); }
    finally { setBusy(false); }
  }
  const history = <>
    {threads.isPending && <Loader2 className="mx-auto my-4 size-4 animate-spin text-muted-foreground" />}
    {threads.isError && <p role="alert" className="p-3 text-sm text-destructive">{ar ? "تعذر تحميل المحادثات." : "Could not load history."}<Button variant="ghost" size="sm" onClick={() => threads.refetch()}><RefreshCw />{ar ? "إعادة المحاولة" : "Retry"}</Button></p>}
    <Input aria-label={ar ? "البحث في المحادثات" : "Search conversations"} value={threadQuery} onChange={(event) => setThreadQuery(event.target.value)} placeholder={ar ? "بحث…" : "Search…"} className="mb-2 h-9" />
    {threads.data?.length === 0 && <p className="px-3 py-6 text-sm text-muted-foreground">{ar ? "لا توجد محادثات محفوظة." : "No saved conversations."}</p>}
    {threads.data?.length && !visibleThreads.length ? <p className="px-3 py-6 text-sm text-muted-foreground">{ar ? "لا توجد محادثة مطابقة." : "No matching conversations."}</p> : null}
    {visibleThreads.map((thread) => <div key={thread.id} className="group flex min-w-0 items-center gap-1 rounded-md hover:bg-surface-2">
      <Link to="/admin/assistant/$threadId" params={{ threadId: thread.id }} onClick={() => setTab("chat")} activeProps={{ className: "bg-surface-2 text-foreground" }} className="flex min-w-0 flex-1 items-start gap-2 rounded-md px-3 py-3">
        <MessageSquare className="mt-0.5 size-4 shrink-0 text-muted-foreground" /><span className="min-w-0 text-start"><span dir="auto" className="block truncate text-sm">{thread.title === "New chat" && ar ? "محادثة جديدة" : thread.title}</span><time dateTime={thread.updated_at} className="block text-xs font-normal text-muted-foreground">{new Date(thread.updated_at).toLocaleDateString(ar ? "ar" : "en", { month: "short", day: "numeric" })}</time></span>
      </Link>
      <Button variant="ghost" size="icon" aria-label={ar ? "إعادة تسمية المحادثة" : "Rename conversation"} title={ar ? "إعادة تسمية المحادثة" : "Rename conversation"} disabled={threadActionBusy} onClick={() => { setThreadActionError(""); setEditingThread({ id: thread.id, title: thread.title === "New chat" ? "" : thread.title }); }}><Pencil className="size-4" /></Button>
      <Button variant="ghost" size="icon" aria-label={ar ? "حذف المحادثة" : "Delete conversation"} title={ar ? "حذف المحادثة" : "Delete conversation"} disabled={threadActionBusy} onClick={() => { setThreadActionError(""); setDeletingThread({ id: thread.id, title: thread.title }); }}><Trash2 className="size-4 text-destructive" /></Button>
    </div>)}
  </>;
  return <div className="min-w-0">
    <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0"><div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground"><ShieldCheck className="size-3.5 text-primary" />{ar ? "خاص بالمسؤول" : "Administrator workspace"}</div><h1 className="font-display text-2xl font-bold uppercase">{ar ? "المساعد الذكي" : "AI Assistant"}</h1></div>
      <span className="flex items-center gap-2 rounded-md border px-3 py-2 text-xs text-muted-foreground"><span className={`size-1.5 rounded-full ${providerStatus.data?.configured ? "bg-success" : "bg-muted-foreground"}`} />{providerStatus.isPending ? (ar ? "جارٍ التحقق…" : "Checking Gemini…") : providerStatus.data?.configured ? (ar ? "Gemini مُهيأ" : "Gemini configured") : (ar ? "مفتاح Gemini غير مُعدّ" : "Gemini key not configured")}</span>
    </header>
    <Tabs dir={ar ? "rtl" : "ltr"} value={tab} onValueChange={setTab} className="mb-4 min-w-0"><div className="-mx-3 overflow-x-auto px-3 md:mx-0 md:px-0 [scrollbar-width:none]"><TabsList className="h-auto w-max min-w-full justify-start gap-1 bg-transparent p-0">
      <TabsTrigger value="chat" className="shrink-0 gap-2"><MessageSquare className="size-4" />{ar ? "المحادثات" : "Chat"}</TabsTrigger>
      <TabsTrigger value="automation" className="shrink-0 gap-2"><Workflow className="size-4" />{ar ? "الأتمتة" : "Automation"}</TabsTrigger>
      <TabsTrigger value="integrations" className="shrink-0 gap-2"><Cable className="size-4" />{ar ? "الاتصالات" : "Integrations"}</TabsTrigger>
    </TabsList></div></Tabs>
    {error && <p role="alert" className="mb-3 text-sm text-destructive">{error}</p>}
    {tab === "chat" && <div className="grid min-w-0 border-y lg:grid-cols-[190px_minmax(0,1fr)]">
      <aside className="min-w-0 border-b py-3 lg:border-e lg:border-b-0 lg:pe-3">
        <Button className="mb-3 w-full" variant="outline" disabled={busy} onClick={newChat}>{busy ? <Loader2 className="animate-spin" /> : <Plus />}{ar ? "محادثة جديدة" : "New chat"}</Button>
        <details className="lg:hidden"><summary className="flex cursor-pointer items-center gap-2 py-1 text-sm text-muted-foreground"><History className="size-4" />{ar ? "سجل المحادثات" : "Conversation history"} ({threads.data?.length ?? 0})</summary><nav aria-label="Conversation history" className="max-h-48 overflow-y-auto">{history}</nav></details>
        <div className="hidden lg:block"><h2 className="mb-2 px-3 text-xs font-semibold uppercase text-muted-foreground">{ar ? "المحادثات" : "Conversations"}</h2><nav aria-label="Conversation history" className="max-h-[550px] overflow-y-auto">{history}</nav></div>
      </aside>
      <div className="min-w-0"><Outlet /></div>
    </div>}
    {tab === "automation" && <AssistantAutomation onOpenIntegrations={() => setTab("integrations")} />}
    {tab === "integrations" && <div className="space-y-6">
      <section className="flex flex-wrap items-start justify-between gap-4 border-y py-5">
        <div className="flex items-start gap-3"><ShieldCheck className={`mt-0.5 size-5 ${providerStatus.data?.configured ? "text-success" : "text-muted-foreground"}`} /><div><h2 className="font-semibold">Google Gemini</h2><p className="mt-1 text-sm text-muted-foreground">{providerStatus.data?.configured ? `${providerStatus.data.model} · ${ar ? "يستخدم مفتاحك المحفوظ على الخادم" : "uses your server-side API key"}` : (ar ? "أضف GEMINI_API_KEY في إعدادات المشروع ← الأسرار." : "Add GEMINI_API_KEY in Project Settings → Secrets.")}</p></div></div>
        <span className="text-xs text-muted-foreground">{providerStatus.data?.configured ? (ar ? "الردود تُطلب يدويًا فقط" : "Responses are requested manually") : (ar ? "غير مُهيأ" : "Not configured")}</span>
      </section>
      <p className="rounded-md border bg-surface px-3 py-3 text-xs leading-relaxed text-muted-foreground">{ar ? "تُرسل رسائل المساعد وملاحظات إنشاء البيانات إلى Google. بحسب الأسعار الحالية: المستوى المجاني بلا رسوم، مع حدود استخدام وقد تُستخدم المدخلات لتحسين المنتجات؛ السعر القياسي المدفوع 0.30 دولار لكل مليون رمز إدخال و2.50 دولار لكل مليون رمز إخراج. قد تتغير الأسعار. لا يقرأ Gemini بيانات PureXDark ولا ينفذ إجراءات." : "Assistant messages and metadata notes are sent to Google. Current listed pricing: the free tier has no token charge but has usage limits and may use inputs to improve products; paid Standard is $0.30 per million input tokens and $2.50 per million output tokens. Prices can change. Gemini cannot read PureXDark data or execute actions."}</p>
      <CloudFamCenter />
      <p className="flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="size-4 shrink-0" />{ar ? "النشر والتغييرات الحساسة تتطلب تأكيدًا إداريًا منفصلًا." : "Publishing and sensitive changes still require separate administrator confirmation."}</p>
    </div>}
    <Dialog open={Boolean(editingThread)} onOpenChange={(open) => { if (!open && !threadActionBusy) { setEditingThread(null); setThreadActionError(""); } }}>
      <DialogContent><DialogHeader><DialogTitle>{ar ? "إعادة تسمية المحادثة" : "Rename conversation"}</DialogTitle><DialogDescription>{ar ? "سيُحفظ الاسم في سجل المحادثة." : "The new name is saved with conversation history."}</DialogDescription></DialogHeader>
        <Input autoFocus maxLength={120} value={editingThread?.title ?? ""} onChange={(event) => setEditingThread((current) => current ? { ...current, title: event.target.value } : current)} aria-label={ar ? "اسم المحادثة" : "Conversation title"} />
        {threadActionError && <p role="alert" className="text-sm text-destructive">{threadActionError}</p>}
        <DialogFooter><Button variant="outline" disabled={threadActionBusy} onClick={() => setEditingThread(null)}>{ar ? "إلغاء" : "Cancel"}</Button><Button disabled={threadActionBusy || !editingThread?.title.trim()} onClick={() => void saveThreadChange("rename")}>{threadActionBusy ? <Loader2 className="animate-spin" /> : <Pencil />}{ar ? "حفظ الاسم" : "Save name"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
    <AlertDialog open={Boolean(deletingThread)} onOpenChange={(open) => { if (!open && !threadActionBusy) { setDeletingThread(null); setThreadActionError(""); } }}>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{ar ? "حذف المحادثة؟" : "Delete this conversation?"}</AlertDialogTitle><AlertDialogDescription>{ar ? `سيتم حذف جميع رسائل «${deletingThread?.title}» نهائيًا.` : `All messages in “${deletingThread?.title}” will be permanently deleted.`}</AlertDialogDescription></AlertDialogHeader>
        {threadActionError && <p role="alert" className="text-sm text-destructive">{threadActionError}</p>}
        <AlertDialogFooter><AlertDialogCancel disabled={threadActionBusy}>{ar ? "إلغاء" : "Cancel"}</AlertDialogCancel><AlertDialogAction disabled={threadActionBusy} onClick={(event) => { event.preventDefault(); void saveThreadChange("delete"); }}>{threadActionBusy ? <Loader2 className="animate-spin" /> : <Trash2 />}{ar ? "حذف المحادثة" : "Delete conversation"}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>;
}

function AssistantAutomation({ onOpenIntegrations }: { onOpenIntegrations: () => void }) {
  const { lang } = useI18n(); const ar = lang === "ar";
  const { user } = useAuth();
  const fetchActivity = useServerFn(getAssistantActivity);
  const activity = useQuery({ queryKey: ["assistant-activity", user?.id], queryFn: () => fetchActivity(), enabled: user?.isAdmin === true });
  const fetchTasks = useServerFn(getAssistantTasks);
  const fetchAutomations = useServerFn(getAssistantAutomations);
  const tasks = useQuery({ queryKey: ["assistant-tasks", user?.id], queryFn: () => fetchTasks(), enabled: user?.isAdmin === true });
  const automations = useQuery({ queryKey: ["assistant-automations", user?.id], queryFn: () => fetchAutomations(), enabled: user?.isAdmin === true });
  const { videos, catalogReady } = useStore();
  const cloudfamCheck = activity.data?.find((item) => item.action.startsWith("cloudfam_"));
  const activityLabels: Record<string, string> = ar ? { conversation_cleared: "تم مسح المحادثة", conversation_renamed: "تم تغيير اسم المحادثة", conversation_deleted: "تم حذف المحادثة", assistant_message_replied: "تم حفظ رد المساعد", cloudfam_connection_checked: "تم التحقق من اتصال CloudFam", cloudfam_connection_failed: "فشل اتصال CloudFam", cloudfam_files_listed: "تم عرض ملفات CloudFam", cloudfam_file_queued: "أُضيف ملف للمراجعة", video_published: "نُشر فيديو", video_unpublished: "أُلغي نشر فيديو" } : { conversation_cleared: "Conversation cleared", conversation_renamed: "Conversation renamed", conversation_deleted: "Conversation deleted", assistant_message_replied: "Assistant reply saved", cloudfam_connection_checked: "CloudFam connection checked", cloudfam_connection_failed: "CloudFam connection failed", cloudfam_files_listed: "CloudFam files listed", cloudfam_file_queued: "CloudFam file queued for review", video_published: "Video published", video_unpublished: "Video unpublished" };
  const stats = [
    { label: ar ? "الفيديوهات المعلقة" : "Pending videos", icon: Film, value: catalogReady ? videos.filter((video) => video.status === "pending").length : undefined },
    { label: ar ? "المهام المكتملة" : "Completed tasks", icon: CircleCheck, value: tasks.data?.filter((task) => task.status === "completed").length },
    { label: ar ? "المهام الفاشلة" : "Failed tasks", icon: CircleX, value: tasks.data?.filter((task) => task.status === "failed").length },
    { label: ar ? "مسودات الجدولة" : "Schedule drafts", icon: CalendarClock, value: automations.data?.length },
  ];
  return <div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-y py-4"><div className="flex items-center gap-3"><Workflow className="size-5 text-primary" /><div><h2 className="font-semibold">{ar ? "المجدول غير متصل" : "Scheduler disconnected"}</h2><p className="text-sm text-muted-foreground">{ar ? "تعمل المهام يدويًا فقط؛ لا توجد عمليات مجدولة." : "Tasks are manual only; no scheduled executions are running."}</p></div></div><Button variant="outline" onClick={onOpenIntegrations}><Cable />{ar ? "فتح الاتصالات" : "Open integrations"}</Button></div>
    <dl className="grid grid-cols-1 gap-4 py-6 min-[400px]:grid-cols-2 sm:grid-cols-4">{stats.map(({ label, icon: Icon, value }) => <div key={label} className="border-s-2 ps-3"><dt className="flex items-center gap-2 text-xs text-muted-foreground"><Icon className="size-3.5" />{label}</dt><dd className="mt-2 font-display text-3xl">{value ?? "—"}</dd></div>)}</dl>
    <div className="flex flex-wrap justify-between gap-2 border-y py-3 text-sm"><span className="text-muted-foreground">{ar ? "آخر نشاط CloudFam" : "Latest CloudFam activity"}</span><span>{cloudfamCheck ? new Date(cloudfamCheck.created_at).toLocaleString(ar ? "ar" : "en") : ar ? "لم يتم الاتصال" : "Not checked"}</span></div>
    <section className="py-5"><h2 className="mb-4 font-display text-lg uppercase">{ar ? "المهام المجدولة" : "Scheduled jobs"}</h2><p className="text-sm text-muted-foreground">{automations.data?.length ? (ar ? "تم حفظ المسودات، لكنها غير مفعّلة حتى يتوفر مجدول." : "Drafts are saved, but remain disabled until a scheduler is available.") : (ar ? "لا توجد مسودات جدولة. المجدول غير متصل." : "No schedule drafts. Scheduler is not connected.")}</p></section>
    <section className="border-t py-5"><h2 className="mb-4 font-display text-lg uppercase">{ar ? "سجل التنفيذ والنشاط" : "Execution & activity history"}</h2>
      {activity.isPending ? <Loader2 className="size-4 animate-spin" /> : activity.isError ? <p role="alert" className="text-sm text-destructive">{ar ? "تعذر تحميل النشاط." : "Could not load activity."}<Button variant="ghost" size="sm" onClick={() => activity.refetch()}><RefreshCw />Retry</Button></p> : activity.data?.length ? <ul className="divide-y">{activity.data.map((a) => <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><span>{activityLabels[a.action] ?? a.action}</span><time className="text-xs text-muted-foreground" dateTime={a.created_at}>{new Date(a.created_at).toLocaleString(ar ? "ar" : "en")}</time></li>)}</ul> : <p className="text-sm text-muted-foreground">{ar ? "لا يوجد نشاط مسجل. لم تُنفّذ أي مهام." : "No recorded activity. No tasks have been executed."}</p>}
    </section>
  </div>;
}