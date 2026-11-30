import { checkBlockedTechs } from "@/lib/unavailability";
import { useBlockedLookup } from "@/hooks/useBlockedOn";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/DashboardLayout";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DataPagination } from "@/components/ui/data-pagination";
import { formatDateTime } from "@/lib/formatDate";
import { DaysOpenBadge } from "@/components/work-orders/DaysOpenBadge";
import { Search, UserX, PackageX, Eye, Loader2, UserPlus, Pencil, CalendarIcon } from "lucide-react";
import { EditWorkOrderDialog } from "@/components/work-orders/EditWorkOrderDialog";
import { SlotDateTimePicker } from "@/components/work-orders/SlotDateTimePicker";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getLisbonDateKey, getSlot } from "@/lib/employeeAvailability";

interface Row {
  id: string;
  reference: string | null;
  title: string;
  status: string;
  priority: string;
  scheduled_date: string | null;
  created_at: string;
  client_name: string;
  missing_material_since: string | null;
  missing_material_note: string | null;
}

const PER_PAGE = 10;
const STATUS: Record<string, string> = { pending: "Pendente", approved: "Aprovada", in_progress: "Em progresso" };

/** "changed" = data gravada, "unchanged" = já estava igual, "error" = falhou */
type DateResult = "changed" | "unchanged" | "error";

export default function UnassignedWorkOrders() {
  const { blockedOn, labelFor, data: unavailabilities } = useBlockedLookup();
  const [rows, setRows] = useState<Row[]>([]);
  const [employees, setEmployees] = useState<{ id: string; name: string }[]>([]);
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("recent");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Row | null>(null);
  const [dateTarget, setDateTarget] = useState<Row | null>(null);
  const [dates, setDates] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("work_orders")
      .select("id, reference, title, status, priority, scheduled_date, created_at, missing_material_since, missing_material_note, profiles!work_orders_client_id_fkey ( name, company_name )")
      .in("status", ["pending", "approved", "in_progress"])
      .order("created_at", { ascending: false });
    const ids = (data || []).map((o: any) => o.id);
    let assigned = new Set<string>();
    if (ids.length) {
      const { data: a } = await supabase.from("work_order_assignments").select("work_order_id").in("work_order_id", ids);
      assigned = new Set((a || []).map((x: any) => x.work_order_id));
    }
    setRows(
      (data || [])
        .filter((o: any) => !assigned.has(o.id))
        .map((o: any) => ({ ...o, client_name: o.profiles?.company_name || o.profiles?.name || "N/A" })),
    );

    const { data: roles } = await supabase.from("user_roles").select("user_id").eq("role", "employee").eq("approved", true);
    const empIds = (roles || []).map((r: any) => r.user_id);
    if (empIds.length) {
      const { data: profs } = await supabase.from("profiles").select("id, name").in("id", empIds).order("name");
      setEmployees(profs || []);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);
  useEffect(() => setPage(1), [search, sortBy]);

  const filtered = useMemo(() => {
    const t = search.trim().toLowerCase();
    const list = rows.filter((r) => !t || [r.reference, r.title, r.client_name].filter(Boolean).join(" ").toLowerCase().includes(t));
    return [...list].sort((a, b) => {
      if (sortBy === "client") return a.client_name.localeCompare(b.client_name, "pt");
      if (sortBy === "scheduled") {
        const da = a.scheduled_date ? new Date(a.scheduled_date).getTime() : Infinity;
        const db = b.scheduled_date ? new Date(b.scheduled_date).getTime() : Infinity;
        return da - db;
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [rows, search, sortBy]);

  const totalPages = Math.ceil(filtered.length / PER_PAGE);
  const pageItems = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const toInputValue = (iso: string) => {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  /** Abre o diálogo de data com o valor atual da OT já marcado no calendário */
  const openDate = (r: Row) => {
    setDates((d) => ({ ...d, [r.id]: d[r.id] ?? (r.scheduled_date ? toInputValue(r.scheduled_date) : "") }));
    setDateTarget(r);
  };

  /** Grava a data escolhida, mas só quando é diferente da que a OT já tem */
  const writeDate = async (orderId: string, date: string): Promise<DateResult> => {
    const original = rows.find((x) => x.id === orderId)?.scheduled_date;
    const unchanged =
      !!original &&
      getLisbonDateKey(new Date(original)) === getLisbonDateKey(new Date(date)) &&
      getSlot(new Date(original)) === getSlot(new Date(date));
    if (unchanged) return "unchanged";

    const { error } = await supabase
      .from("work_orders")
      .update({ scheduled_date: date, needs_scheduling: false })
      .eq("id", orderId);
    if (error) {
      toast({ title: "Erro", description: "Não foi possível marcar a data.", variant: "destructive" });
      return "error";
    }
    return "changed";
  };

  const saveDate = async () => {
    if (!dateTarget) return;
    const date = dates[dateTarget.id];
    if (!date) {
      setDateTarget(null);
      return;
    }
    setSaving(dateTarget.id);
    const result = await writeDate(dateTarget.id, date);
    setSaving(null);
    if (result === "changed") {
      toast({ title: "OT agendada" });
      load();
    } else if (result === "unchanged") {
      toast({ title: "Data já estava marcada" });
    }
    if (result !== "error") setDateTarget(null);
  };

  const assignAndSchedule = async (orderId: string) => {
    const userIds = picked[orderId] || [];
    const date = dates[orderId];
    if (!userIds.length && !date) return;
    const blockedMsg = await checkBlockedTechs(date, userIds, (id) => employees.find((e) => e.id === id)?.name);
    if (blockedMsg) {
      toast({ title: "Técnico bloqueado", description: blockedMsg, variant: "destructive" });
      return;
    }
    setSaving(orderId);

    let result: DateResult = "unchanged";
    if (date) {
      result = await writeDate(orderId, date);
      if (result === "error") {
        setSaving(null);
        return;
      }
    }

    if (userIds.length) {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("work_order_assignments")
        .insert(userIds.map((uid) => ({ work_order_id: orderId, user_id: uid, assigned_by: user?.id })));
      setSaving(null);
      if (error) {
        toast({ title: "Erro", description: "Não foi possível atribuir o técnico.", variant: "destructive" });
        return;
      }
      toast({ title: result === "changed" ? (userIds.length > 1 ? "Técnicos atribuídos e OT agendada" : "Técnico atribuído e OT agendada") : (userIds.length > 1 ? "Técnicos atribuídos" : "Técnico atribuído") });
      load();
      return;
    }

    setSaving(null);
    if (result === "changed") {
      toast({ title: "OT agendada" });
      load();
    } else {
      toast({ title: "Sem alterações", description: "Escolhe um técnico ou uma data diferente." });
    }
  };

  return (
    <DashboardLayout title="OT sem técnico">
      <div className="space-y-6">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <UserX className="h-6 w-6 text-destructive" /> OT sem técnico
            <Badge variant="secondary">{rows.length}</Badge>
          </h2>
          <p className="text-sm text-muted-foreground">Ordens de trabalho abertas que ainda não têm técnico atribuído.</p>
        </div>

        <Card>
          <CardContent className="grid gap-3 pt-6 sm:grid-cols-[1fr_200px]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" placeholder="Pesquisar por referência, equipamento ou cliente..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="recent">Mais recentes</SelectItem>
                <SelectItem value="scheduled">Data agendada</SelectItem>
                <SelectItem value="client">Cliente (A-Z)</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        {loading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : filtered.length === 0 ? (
          <Card><CardContent className="py-16 text-center text-muted-foreground">Todas as OT abertas têm técnico atribuído.</CardContent></Card>
        ) : (
          <>
            <div className="space-y-3">
              {pageItems.map((r) => (
                <Card key={r.id} className={r.missing_material_since ? "border-2 border-destructive bg-destructive/5" : undefined}>
                  <CardContent className="space-y-3 p-4">
                    {r.missing_material_since && (
                      <div className="flex items-start gap-2 rounded-md bg-destructive px-3 py-2 text-sm text-destructive-foreground">
                        <PackageX className="mt-0.5 h-4 w-4 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-semibold">Sem material — técnico retirado desde {formatDateTime(r.missing_material_since)}</p>
                          {r.missing_material_note && <p className="break-words">{r.missing_material_note}</p>}
                        </div>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{r.reference}</span>
                      <Badge variant="outline">{STATUS[r.status] || r.status}</Badge>
                      {!r.scheduled_date && <Badge variant="secondary">Sem data</Badge>}
                      <DaysOpenBadge createdAt={r.created_at} status={r.status} />
                    </div>
                    <p className="break-words text-sm">{r.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.client_name}{r.scheduled_date && ` • ${formatDateTime(r.scheduled_date)}`}
                    </p>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button size="sm" variant="outline" className="justify-start truncate sm:w-56">
                            <UserPlus className="mr-2 h-4 w-4 shrink-0" />
                            <span className="truncate">
                              {(picked[r.id] || []).length === 0
                                ? "Escolher técnicos"
                                : employees.filter((e) => picked[r.id].includes(e.id)).map((e) => e.name).join(", ")}
                            </span>
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-64 p-2" align="start">
                          <div className="max-h-64 space-y-1 overflow-y-auto">
                            {employees.map((e) => {
                              const checked = (picked[r.id] || []).includes(e.id);
                              const blockedTxt = labelFor(e.id, r.scheduled_date);
                              const locked = !!blockedTxt && !checked;
                              return (
                                <label key={e.id} className={`flex items-center gap-2 rounded px-2 py-1.5 text-sm ${locked ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:bg-accent"}`}>
                                  <Checkbox
                                    disabled={locked}
                                    checked={checked}
                                    onCheckedChange={(v) =>
                                      setPicked((p) => {
                                        const cur = p[r.id] || [];
                                        return { ...p, [r.id]: v ? [...cur, e.id] : cur.filter((x) => x !== e.id) };
                                      })
                                    }
                                  />
                                  <span className="flex-1">{e.name}</span>
                                  {blockedTxt && <span className="text-[10px] text-destructive">{blockedTxt}</span>}
                                </label>
                              );
                            })}
                          </div>
                        </PopoverContent>
                      </Popover>
                      <Button size="sm" variant="outline" className="justify-start sm:w-56" onClick={() => openDate(r)}>
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {dates[r.id]
                          ? formatDateTime(dates[r.id])
                          : r.scheduled_date
                            ? formatDateTime(r.scheduled_date)
                            : "Escolher data e hora"}
                      </Button>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          className="flex-1 sm:flex-none"
                          disabled={(!(picked[r.id] || []).length && !dates[r.id]) || saving === r.id}
                          onClick={() => assignAndSchedule(r.id)}
                        >
                          {saving === r.id ? (
                            <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                          ) : (
                            <UserPlus className="mr-1 h-4 w-4" />
                          )}
                          Atribuir e agendar
                        </Button>
                        <Button size="icon" variant="outline" aria-label="Ver OT" title="Ver" onClick={() => navigate(`/work-orders/${r.id}`)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="outline" aria-label="Editar OT" title="Editar" onClick={() => setEditing(r)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
            <DataPagination currentPage={page} totalPages={totalPages} onPageChange={setPage} itemsPerPage={PER_PAGE} totalItems={filtered.length} />
          </>
        )}
      </div>

      {dateTarget && (
        <Dialog open onOpenChange={(o) => !o && setDateTarget(null)}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Data e hora — {dateTarget.reference}</DialogTitle>
            </DialogHeader>
            <SlotDateTimePicker
              blockedUserIds={picked[dateTarget.id] || []}
              employeeNames={Object.fromEntries(employees.map((e) => [e.id, e.name]))}
              value={dates[dateTarget.id] ?? ""}
              onChange={(v) => setDates((d) => ({ ...d, [dateTarget.id]: v }))}
              excludeWorkOrderId={dateTarget.id}
              label="Data e hora da OT"
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setDateTarget(null)}>Cancelar</Button>
              <Button onClick={saveDate} disabled={!dates[dateTarget.id] || saving === dateTarget.id}>
                {saving === dateTarget.id && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
                Guardar data
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {editing && <EditWorkOrderDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} workOrder={editing} onSuccess={() => { setEditing(null); load(); }} />}
    </DashboardLayout>
  );
}
