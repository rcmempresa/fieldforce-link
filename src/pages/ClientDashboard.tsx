import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ClipboardList, Wrench, CheckCircle, Plus, Pencil, Trash2, Clock, User, CalendarDays, Target, MapPin } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CreateEquipmentDialog } from "@/components/equipments/CreateEquipmentDialog";
import { EditEquipmentDialog } from "@/components/equipments/EditEquipmentDialog";
import { EquipmentHistory } from "@/components/equipments/EquipmentHistory";
import { CreateClientWorkOrderDialog } from "@/components/work-orders/CreateClientWorkOrderDialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { Notifications } from "@/components/Notifications";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { format, isSameDay, startOfMonth, endOfMonth, isSameMonth, startOfWeek, endOfWeek, startOfYear, endOfYear } from "date-fns";
import { pt } from "date-fns/locale";
import { formatHours, formatHoursDetailed } from "@/lib/formatHours";
import { entryRegime, regimeLabel } from "@/lib/workRegime";
import { computeClientHoursStats } from "@/lib/clientHours";
import { ClientExtraEmails } from "@/components/clients/ClientExtraEmails";
import { LocationFilter } from "@/components/clients/LocationSelect";
import { workOrderMatchesLocation } from "@/lib/locations";

interface WorkOrder {
  id: string;
  reference: string;
  title: string;
  status: string;
  scheduled_date: string | null;
  total_hours: number | null;
  location_id?: string | null;
  client_locations?: { name: string } | null;
}

interface WorkOrderWithDetails extends WorkOrder {
  assignments: {
    user_id: string;
    profiles: {
      name: string;
    } | null;
  }[];
  /** Todos os técnicos da OT (atribuídos ou com horas), só com o nome */
  people: { user_id: string; profiles: { name: string } | null }[];
  time_entries: {
    user_id: string;
    duration_hours: number | null;
    start_time: string;
    work_regime?: string | null;
  }[];
}

interface Equipment {
  id: string;
  name: string;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  location: string | null;
  notes: string | null;
}

interface Stats {
  activeRequests: number;
  myEquipments: number;
  completedServices: number;
}

export default function ClientDashboard() {
  const navigate = useNavigate();
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [allWorkOrders, setAllWorkOrders] = useState<WorkOrderWithDetails[]>([]);
  const [stats, setStats] = useState<Stats>({ activeRequests: 0, myEquipments: 0, completedServices: 0 });
  const [equipments, setEquipments] = useState<Equipment[]>([]);
  const [showEquipments, setShowEquipments] = useState(() => new URLSearchParams(window.location.search).has("equipamentos"));
  const [createEquipmentDialogOpen, setCreateEquipmentDialogOpen] = useState(false);
  const [createWorkOrderDialogOpen, setCreateWorkOrderDialogOpen] = useState(false);
  const [editEquipmentDialogOpen, setEditEquipmentDialogOpen] = useState(false);
  const [deleteEquipmentDialogOpen, setDeleteEquipmentDialogOpen] = useState(false);
  const [selectedEquipment, setSelectedEquipment] = useState<Equipment | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [calendarMonth, setCalendarMonth] = useState<Date>(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [locationFilter, setLocationFilter] = useState("all");
  const [contractedHours, setContractedHours] = useState<number | null>(null);
  const [hoursLocked, setHoursLocked] = useState(false);
  const [equipmentSearch, setEquipmentSearch] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    const initUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setCurrentUserId(user.id);
      }
    };
    initUser();
    fetchWorkOrders();
    fetchAllWorkOrders();
    fetchStats();
    fetchEquipments();
    fetchContractedHours();
  }, []);
  useEffect(() => {
    const onPop = () => { if (new URLSearchParams(window.location.search).has("equipamentos")) setShowEquipments(true); };
    onPop();
  });

  const fetchWorkOrders = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) return;

    const { data } = await supabase
      .from("work_orders")
      .select("id, reference, title, status, scheduled_date, total_hours, location_id, client_locations(name)")
      .eq("client_id", user.id)
      .order("created_at", { ascending: false })
      .limit(5);

    if (data) {
      setWorkOrders(data);
    }
  };

  const fetchAllWorkOrders = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) return;

    // Paginado: a API corta a 1000 linhas por pedido
    const rows: any[] = [];
    for (let from = 0; ; from += 500) {
      const { data, error } = await supabase
        .from("work_orders")
        .select("id, reference, title, status, scheduled_date, total_hours, location_id, client_locations(name)")
        .eq("client_id", user.id)
        .order("scheduled_date", { ascending: true })
        .order("id")
        .range(from, from + 499);
      if (error) { console.error("Erro ao carregar OTs:", error); break; }
      rows.push(...(data || []));
      if (!data || data.length < 500) break;
    }
    const ids = rows.map((w) => w.id);

    // Sessões e nomes dos técnicos em pedidos próprios: o cliente não pode ler
    // as atribuições nem os perfis dos técnicos, só os nomes via RPC.
    const entriesByWo: Record<string, any[]> = {};
    const peopleByWo: Record<string, any[]> = {};
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      for (let from = 0; ; from += 1000) {
        const { data: page, error } = await supabase
          .from("time_entries")
          .select("id, work_order_id, user_id, duration_hours, start_time, work_regime")
          .in("work_order_id", chunk)
          .order("id")
          .range(from, from + 999);
        if (error) { console.error("Erro ao carregar horas:", error); break; }
        (page || []).forEach((te) => { (entriesByWo[te.work_order_id] ||= []).push(te); });
        if (!page || page.length < 1000) break;
      }
      const { data: people, error: pErr } = await supabase.rpc("work_order_people_names", { _wo_ids: chunk });
      if (pErr) console.error("Erro ao carregar técnicos:", pErr);
      (people || []).forEach((p: any) => {
        (peopleByWo[p.work_order_id] ||= []).push({ user_id: p.user_id, assigned: p.assigned, profiles: { name: p.name } });
      });
    }

    setAllWorkOrders(rows.map((w) => ({
      ...w,
      people: peopleByWo[w.id] || [],
      assignments: (peopleByWo[w.id] || []).filter((p) => p.assigned),
      time_entries: entriesByWo[w.id] || [],
    })) as WorkOrderWithDetails[]);
  };

  const fetchStats = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) return;

    // Active requests
    const { count: activeCount } = await supabase
      .from("work_orders")
      .select("*", { count: "exact", head: true })
      .eq("client_id", user.id)
      .in("status", ["pending", "approved", "in_progress"]);

    // My equipments
    const { count: equipmentsCount } = await supabase
      .from("equipments")
      .select("*", { count: "exact", head: true })
      .eq("client_id", user.id);

    // Completed services
    const { count: completedCount } = await supabase
      .from("work_orders")
      .select("*", { count: "exact", head: true })
      .eq("client_id", user.id)
      .eq("status", "completed");

    setStats({
      activeRequests: activeCount || 0,
      myEquipments: equipmentsCount || 0,
      completedServices: completedCount || 0,
    });
  };

  const fetchContractedHours = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    
    const currentYear = new Date().getFullYear();
    const { data } = await supabase
      .from("client_hour_quotas")
      .select("contracted_hours")
      .eq("client_id", user.id)
      .eq("year", currentYear)
      .maybeSingle();
    
    if (data) {
      setContractedHours(Number(data.contracted_hours));
    }
    const { data: locked } = await supabase.rpc("is_client_hours_locked" as any, { _client_id: user.id });
    setHoursLocked(!!locked);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "awaiting_approval":
        return "bg-orange-500/10 text-orange-500";
      case "awaiting_purchase_order":
        return "bg-purple-500/10 text-purple-500";
      case "pending":
        return "bg-warning/10 text-warning";
      case "in_progress":
        return "bg-primary/10 text-primary";
      case "completed":
        return "bg-accent/10 text-accent";
      case "invoiced":
        return "bg-blue-500/10 text-blue-500";
      case "paused":
        return "bg-yellow-500/10 text-yellow-500";
      case "cancelled":
        return "bg-destructive/10 text-destructive";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "awaiting_approval":
        return "Aguarda Aprovação";
      case "awaiting_purchase_order":
        return "Aguarda Nota de Encomenda";
      case "pending":
        return "Pendente";
      case "in_progress":
        return "Em Progresso";
      case "completed":
        return "A faturar";
      case "invoiced":
        return "Faturada";
      case "paused":
        return "Pausada";
      case "cancelled":
        return "Cancelada";
      default:
        return status;
    }
  };

  const fetchEquipments = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) return;

    const { data } = await supabase
      .from("equipments")
      .select("*")
      .eq("client_id", user.id)
      .order("created_at", { ascending: false });

    if (data) {
      setEquipments(data);
    }
  };

  const handleDeleteEquipment = async () => {
    if (!selectedEquipment) return;

    const { error } = await supabase
      .from("equipments")
      .delete()
      .eq("id", selectedEquipment.id);

    if (error) {
      toast({
        title: "Erro ao eliminar equipamento",
        description: error.message,
        variant: "destructive",
      });
      return;
    }

    toast({
      title: "Equipamento eliminado",
      description: "O equipamento foi eliminado com sucesso.",
    });

    setDeleteEquipmentDialogOpen(false);
    setSelectedEquipment(null);
    fetchEquipments();
    fetchStats();
  };

  const handleEquipmentCreated = () => {
    fetchEquipments();
    fetchStats();
  };

  const handleEquipmentUpdated = () => {
    fetchEquipments();
  };

  // OTs filtradas pelo local seleccionado
  const filteredAllWorkOrders = useMemo(
    () => allWorkOrders.filter(wo => workOrderMatchesLocation(wo.location_id, locationFilter)),
    [allWorkOrders, locationFilter]
  );

  // Get work orders for the selected calendar month (with scheduled date)
  const workOrdersForMonth = useMemo(() => {
    const monthStart = startOfMonth(calendarMonth);
    const monthEnd = endOfMonth(calendarMonth);

    return filteredAllWorkOrders.filter(wo => {
      if (!wo.scheduled_date) return false;
      const date = new Date(wo.scheduled_date);
      return date >= monthStart && date <= monthEnd;
    });
  }, [filteredAllWorkOrders, calendarMonth]);

  // Get work orders without scheduled date (these have hours but no date)
  const workOrdersWithoutDate = useMemo(() => {
    return filteredAllWorkOrders.filter(wo => !wo.scheduled_date);
  }, [filteredAllWorkOrders]);

  // Horas por técnico no mês do calendário
  const techHoursForMonth = useMemo(() => {
    const monthStart = startOfMonth(calendarMonth);
    const monthEnd = endOfMonth(calendarMonth);

    const nameMap: Record<string, string | null> = {};
    filteredAllWorkOrders.forEach(wo => {
      wo.people.forEach(a => {
        if (!nameMap[a.user_id]) nameMap[a.user_id] = a.profiles?.name || null;
      });
    });

    const techMap: Record<string, { name: string | null; hours: number }> = {};
    filteredAllWorkOrders.forEach(wo => {
      (wo.time_entries || []).forEach(te => {
        if (!te.start_time || !te.user_id) return;
        const d = new Date(te.start_time);
        if (d < monthStart || d > monthEnd) return;
        if (!techMap[te.user_id]) techMap[te.user_id] = { name: nameMap[te.user_id] || null, hours: 0 };
        techMap[te.user_id].hours += Number(te.duration_hours) || 0;
      });
    });

    return Object.entries(techMap)
      .filter(([, v]) => v.hours > 0)
      .sort((a, b) => b[1].hours - a[1].hours);
  }, [filteredAllWorkOrders, calendarMonth]);

  // Build hours grouped by the real work date (time_entries.start_time), not by scheduled date.
  const timeEntryHoursByStartDate = useMemo(() => {
    return filteredAllWorkOrders.flatMap(wo =>
      (wo.time_entries || [])
        .filter(te => te.start_time)
        .map(te => ({
          date: new Date(te.start_time),
          hours: Number(te.duration_hours) || 0,
          regime: entryRegime(te),
        }))
    );
  }, [filteredAllWorkOrders]);

  // Labor vs post-labor hours for the calendar month
  const regimeHoursForMonth = useMemo(() => {
    const monthStart = startOfMonth(calendarMonth);
    const monthEnd = endOfMonth(calendarMonth);
    const entries = timeEntryHoursByStartDate.filter(e => e.date >= monthStart && e.date <= monthEnd);
    return {
      labor: entries.filter(e => e.regime === "labor").reduce((s, e) => s + e.hours, 0),
      after: entries.filter(e => e.regime === "after").reduce((s, e) => s + e.hours, 0),
    };
  }, [timeEntryHoursByStartDate, calendarMonth]);

  // Calculate total hours for the calendar month (based on the real work date)
  const totalHoursForMonth = useMemo(() => {
    const monthStart = startOfMonth(calendarMonth);
    const monthEnd = endOfMonth(calendarMonth);
    return timeEntryHoursByStartDate
      .filter(entry => entry.date >= monthStart && entry.date <= monthEnd)
      .reduce((sum, entry) => sum + entry.hours, 0);
  }, [timeEntryHoursByStartDate, calendarMonth]);

  // Calculate total hours for orders without date
  const totalHoursWithoutDate = useMemo(() => {
    return workOrdersWithoutDate.reduce((sum, wo) => sum + (wo.total_hours || 0), 0);
  }, [workOrdersWithoutDate]);

  // Weekly hours (based on the real work date)
  const totalHoursThisWeek = useMemo(() => {
    const now = new Date();
    const weekStart = startOfWeek(now, { weekStartsOn: 1 });
    const weekEnd = endOfWeek(now, { weekStartsOn: 1 });
    return timeEntryHoursByStartDate
      .filter(entry => entry.date >= weekStart && entry.date <= weekEnd)
      .reduce((sum, entry) => sum + entry.hours, 0);
  }, [timeEntryHoursByStartDate]);

  // Monthly hours (based on the real work date)
  const totalHoursThisMonth = useMemo(() => {
    const now = new Date();
    const mStart = startOfMonth(now);
    const mEnd = endOfMonth(now);
    return timeEntryHoursByStartDate
      .filter(entry => entry.date >= mStart && entry.date <= mEnd)
      .reduce((sum, entry) => sum + entry.hours, 0);
  }, [timeEntryHoursByStartDate]);

  // Yearly hours (based on the real work date)
  const totalHoursThisYear = useMemo(() => {
    const now = new Date();
    const yStart = startOfYear(now);
    const yEnd = endOfYear(now);
    return timeEntryHoursByStartDate
      .filter(entry => entry.date >= yStart && entry.date <= yEnd)
      .reduce((sum, entry) => sum + entry.hours, 0);
  }, [timeEntryHoursByStartDate]);

  // Mesmo cálculo que o gerente vê na ficha do cliente
  const hoursStats = useMemo(
    () => computeClientHoursStats(
      filteredAllWorkOrders,
      filteredAllWorkOrders.flatMap(wo => (wo.time_entries || []).map(te => ({ ...te, work_order_id: wo.id }))),
    ),
    [filteredAllWorkOrders],
  );

  // Get work orders for the selected date
  const workOrdersForSelectedDate = useMemo(() => {
    if (!selectedDate) return [];
    return filteredAllWorkOrders.filter(wo => {
      if (!wo.scheduled_date) return false;
      return isSameDay(new Date(wo.scheduled_date), selectedDate);
    });
  }, [filteredAllWorkOrders, selectedDate]);

  // Get dates that have work orders
  const datesWithWorkOrders = useMemo(() => {
    return filteredAllWorkOrders
      .filter(wo => wo.scheduled_date)
      .map(wo => new Date(wo.scheduled_date!));
  }, [filteredAllWorkOrders]);

  return (
    <DashboardLayout title="Dashboard do Cliente">
      <div className="space-y-6">
        {/* Notifications */}
        <Notifications />

        {/* Stats Cards */}
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Solicitações Ativas</CardTitle>
              <ClipboardList className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.activeRequests}</div>
              <p className="text-xs text-muted-foreground">Em andamento</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Meus Equipamentos</CardTitle>
              <Wrench className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.myEquipments}</div>
              <p className="text-xs text-muted-foreground">Registados</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Serviços Concluídos</CardTitle>
              <CheckCircle className="h-4 w-4 text-accent" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.completedServices}</div>
              <p className="text-xs text-muted-foreground">Total</p>
            </CardContent>
          </Card>
        </div>

        {/* Hours Summary Cards */}
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Horas Semanais</CardTitle>
              <Clock className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatHoursDetailed(totalHoursThisWeek)}</div>
              <p className="text-xs text-muted-foreground">Esta semana</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Horas Mensais</CardTitle>
              <CalendarDays className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatHoursDetailed(totalHoursThisMonth)}</div>
              <p className="text-xs text-muted-foreground">{format(new Date(), "MMMM", { locale: pt })}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Horas Anuais</CardTitle>
              <CalendarDays className="h-4 w-4 text-accent" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatHoursDetailed(totalHoursThisYear)}</div>
              <p className="text-xs text-muted-foreground">{new Date().getFullYear()}</p>
            </CardContent>
          </Card>
        </div>

        {/* Labor vs Post-labor Hours (calendar month) */}
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Horas Laborais</CardTitle>
              <Clock className="h-4 w-4 text-emerald-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-emerald-500">{formatHoursDetailed(regimeHoursForMonth.labor)}</div>
              <p className="text-xs text-muted-foreground">{format(calendarMonth, "MMMM", { locale: pt })}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Horas Pós-laborais</CardTitle>
              <Clock className="h-4 w-4 text-amber-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-amber-500">{formatHoursDetailed(regimeHoursForMonth.after)}</div>
              <p className="text-xs text-muted-foreground">{format(calendarMonth, "MMMM", { locale: pt })}</p>
            </CardContent>
          </Card>
        </div>

        {/* Horas por mês (últimos 12 meses), iguais às da ficha do cliente no gerente */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="h-5 w-5" />
              Horas por mês
            </CardTitle>
          </CardHeader>
          <CardContent>
            {hoursStats.monthlyHistory.every(m => m.hours === 0) ? (
              <p className="py-4 text-center text-sm text-muted-foreground">Nenhuma hora registada nos últimos 12 meses</p>
            ) : (
              <div className="space-y-2">
                {hoursStats.monthlyHistory.filter(m => m.hours > 0).map(m => (
                  <div key={m.label} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                    <p className="text-sm font-medium capitalize">{m.label}</p>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-success/10 px-1.5 py-0.5 text-xs text-success">Lab: {formatHoursDetailed(m.labor)}</span>
                      <span className="rounded bg-warning/10 px-1.5 py-0.5 text-xs text-warning">Pós: {formatHoursDetailed(m.after)}</span>
                      <span className="text-base font-bold text-primary">{formatHoursDetailed(m.hours)}</span>
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between rounded-lg bg-muted/50 p-3 text-sm">
                  <span className="text-muted-foreground">Total (últimos 12 meses)</span>
                  <span className="font-bold">{formatHoursDetailed(hoursStats.monthlyHistory.reduce((t, m) => t + m.hours, 0))}</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Contracted Hours Card */}
        {contractedHours !== null && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Target className="h-4 w-4 text-primary" />
                Horas Contratadas {new Date().getFullYear()}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-end justify-between">
                <div>
                    <div className="text-3xl font-bold text-primary">{formatHoursDetailed(totalHoursThisYear)}</div>
                  <p className="text-sm text-muted-foreground">utilizadas de {contractedHours}h contratadas</p>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-bold text-muted-foreground">
                      {formatHoursDetailed(Math.max(0, contractedHours - totalHoursThisYear))}
                  </div>
                  <p className="text-sm text-muted-foreground">restantes</p>
                </div>
              </div>
              <Progress 
                value={Math.min(100, (totalHoursThisYear / contractedHours) * 100)} 
                className="h-3"
              />
              <p className="text-xs text-muted-foreground text-right">
                {((totalHoursThisYear / contractedHours) * 100).toFixed(1)}% utilizado
              </p>
              {hoursLocked && (
                <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                  As horas contratadas estão esgotadas. Novos pedidos ficam bloqueados até o gerente desbloquear.
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {/* Calendar Section */}
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <CardTitle className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5" />
                Calendário de Ordens de Trabalho
              </CardTitle>
              <LocationFilter
                value={locationFilter}
                onChange={setLocationFilter}
                clientId={currentUserId || null}
                allLabel="Todas as OTs"
              />
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Calendar */}
              <div className="flex flex-col items-center">
                <Calendar
                  mode="single"
                  selected={selectedDate}
                  onSelect={setSelectedDate}
                  month={calendarMonth}
                  onMonthChange={setCalendarMonth}
                  locale={pt}
                  className="rounded-md border pointer-events-auto"
                  modifiers={{
                    hasWorkOrder: datesWithWorkOrders,
                  }}
                  modifiersClassNames={{
                    hasWorkOrder: "bg-primary/20 font-bold",
                  }}
                />
                <div className="mt-4 text-center">
                  <p className="text-lg font-semibold capitalize">
                    {format(calendarMonth, "MMMM yyyy", { locale: pt })}
                  </p>
                  <div className="flex items-center justify-center gap-2 mt-2">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">
                      Total de horas: <span className="font-bold text-foreground">{formatHoursDetailed(totalHoursForMonth)}</span>
                    </span>
                  </div>
                  {techHoursForMonth.length > 0 && (
                    <div className="mt-2 space-y-1 text-left">
                      {techHoursForMonth.map(([uid, { name, hours }]) => (
                        <div key={uid} className="flex justify-between text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <User className="h-3 w-3" />
                            {name || "Técnico"}
                          </span>
                          <span className="font-medium text-foreground">{formatHoursDetailed(hours)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="text-sm text-muted-foreground mt-1">
                    {workOrdersForMonth.length} ordem(ns) de trabalho
                  </p>
                </div>
              </div>

              {/* Work Orders for Selected Date or Month */}
              <div className="space-y-4">
                <h4 className="font-medium">
                  {selectedDate 
                    ? `Ordens de ${format(selectedDate, "d 'de' MMMM", { locale: pt })}`
                    : `Ordens de ${format(calendarMonth, "MMMM", { locale: pt })}`
                  }
                </h4>
                
                <div className="max-h-[350px] overflow-y-auto space-y-3 pr-2">
                  {(selectedDate ? workOrdersForSelectedDate : workOrdersForMonth).length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      {selectedDate 
                        ? "Nenhuma ordem de trabalho para esta data"
                        : "Nenhuma ordem de trabalho este mês"
                      }
                    </p>
                  ) : (
                    (selectedDate ? workOrdersForSelectedDate : workOrdersForMonth).map((wo) => {
                      const woTotalHours = wo.total_hours || 0;
                      const nameMap: Record<string, string | null> = {};
                      wo.people.forEach(a => { nameMap[a.user_id] = a.profiles?.name || null; });
                      const techHoursMap: Record<string, { name: string | null; hours: number }> = {};
                      (wo.time_entries || []).forEach(te => {
                        if (!te.user_id) return;
                        if (!techHoursMap[te.user_id]) techHoursMap[te.user_id] = { name: nameMap[te.user_id] || null, hours: 0 };
                        techHoursMap[te.user_id].hours += Number(te.duration_hours) || 0;
                      });
                      const techList = Object.entries(techHoursMap).filter(([, v]) => v.hours > 0);
                      const assignedNames = wo.assignments.map(a => a.profiles?.name).filter(Boolean);

                      return (
                        <div
                          key={wo.id}
                          className="rounded-lg border p-3 hover:bg-muted/50 cursor-pointer transition-colors"
                          onClick={() => navigate(`/work-orders/${wo.id}`)}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm truncate">{wo.reference}</p>
                              <p className="text-xs text-muted-foreground truncate">{wo.title}</p>
                              {(wo as any).client_locations?.name && (
                                <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                                  <MapPin className="h-3 w-3" />{(wo as any).client_locations.name}
                                </p>
                              )}
                            </div>
                            <span className={`rounded-full px-2 py-0.5 text-xs font-medium shrink-0 ${getStatusColor(wo.status)}`}>
                              {getStatusLabel(wo.status)}
                            </span>
                          </div>

                          <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                            {assignedNames.length > 0 && (
                              <div className="flex items-center gap-1">
                                <User className="h-3 w-3" />
                                <span>{assignedNames.join(", ")}</span>
                              </div>
                            )}
                            <div className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              <span>{formatHoursDetailed(woTotalHours)}</span>
                            </div>
                            {wo.scheduled_date && (
                              <span>
                                {format(new Date(wo.scheduled_date), "dd/MM/yyyy")}
                              </span>
                            )}
                          </div>
                          {techList.length > 0 && (
                            <div className="mt-1.5 space-y-0.5 border-t border-muted/50 pt-1.5">
                              {techList.map(([uid, { name, hours }]) => (
                                <div key={uid} className="flex justify-between text-[11px] text-muted-foreground">
                                  <span>{name || "Técnico"}</span>
                                  <span>{formatHoursDetailed(hours)}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {selectedDate && (
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => setSelectedDate(undefined)}
                    className="w-full"
                  >
                    Ver todas do mês
                  </Button>
                )}
              </div>
            </div>

            {/* Work Orders Without Scheduled Date */}
            {workOrdersWithoutDate.length > 0 && (
              <div className="mt-6 pt-6 border-t">
                <h4 className="font-medium mb-3 flex items-center gap-2">
                  <ClipboardList className="h-4 w-4" />
                  Ordens Sem Data Agendada
                  <span className="text-sm font-normal text-muted-foreground">
                    ({formatHoursDetailed(totalHoursWithoutDate)} total)
                  </span>
                </h4>
                <div className="max-h-[250px] overflow-y-auto space-y-3 pr-2">
                  {workOrdersWithoutDate.map((wo) => {
                    const woTotalHours = wo.total_hours || 0;
                    const nameMap: Record<string, string | null> = {};
                    wo.people.forEach(a => { nameMap[a.user_id] = a.profiles?.name || null; });
                    const techHoursMap: Record<string, { name: string | null; hours: number }> = {};
                    (wo.time_entries || []).forEach(te => {
                      if (!te.user_id) return;
                      if (!techHoursMap[te.user_id]) techHoursMap[te.user_id] = { name: nameMap[te.user_id] || null, hours: 0 };
                      techHoursMap[te.user_id].hours += Number(te.duration_hours) || 0;
                    });
                    const techList = Object.entries(techHoursMap).filter(([, v]) => v.hours > 0);
                    const assignedNames = wo.assignments.map(a => a.profiles?.name).filter(Boolean);

                    return (
                      <div
                        key={wo.id}
                        className="rounded-lg border p-3 hover:bg-muted/50 cursor-pointer transition-colors"
                        onClick={() => navigate(`/work-orders/${wo.id}`)}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm truncate">{wo.reference}</p>
                            <p className="text-xs text-muted-foreground truncate">{wo.title}</p>
                          </div>
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium shrink-0 ${getStatusColor(wo.status)}`}>
                            {getStatusLabel(wo.status)}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                          {assignedNames.length > 0 && (
                            <div className="flex items-center gap-1">
                              <User className="h-3 w-3" />
                              <span>{assignedNames.join(", ")}</span>
                            </div>
                          )}
                          <div className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            <span>{formatHoursDetailed(woTotalHours)}</span>
                          </div>
                          <span className="text-orange-500">Sem data agendada</span>
                        </div>
                        {techList.length > 0 && (
                          <div className="mt-1.5 space-y-0.5 border-t border-muted/50 pt-1.5">
                            {techList.map(([uid, { name, hours }]) => (
                              <div key={uid} className="flex justify-between text-[11px] text-muted-foreground">
                                <span>{name || "Técnico"}</span>
                                <span>{formatHoursDetailed(hours)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card>
          <CardHeader>
            <CardTitle>Ações Rápidas</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button onClick={() => setCreateWorkOrderDialogOpen(true)}>
              <ClipboardList className="mr-2 h-4 w-4" />
              Nova Solicitação
            </Button>
            <Button variant="outline" onClick={() => setShowEquipments(!showEquipments)}>
              <Wrench className="mr-2 h-4 w-4" />
              {showEquipments ? "Ocultar Equipamentos" : "Gerir Equipamentos"}
            </Button>
          </CardContent>
        </Card>

        {/* Equipment Management */}
        {showEquipments && (
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle>Meus Equipamentos</CardTitle>
              <Button className="w-full sm:w-auto" onClick={() => setCreateEquipmentDialogOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                Adicionar Equipamento
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {equipments.length > 3 && (
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Pesquisar por nome, marca, nº de série ou localização..."
                    value={equipmentSearch}
                    onChange={(e) => setEquipmentSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
              )}
              {equipments.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  Nenhum equipamento encontrado
                </p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {equipments
                    .filter((equipment) => {
                      const term = equipmentSearch.toLowerCase().trim();
                      if (!term) return true;
                      return (
                        equipment.name.toLowerCase().includes(term) ||
                        (equipment.brand || "").toLowerCase().includes(term) ||
                        (equipment.model || "").toLowerCase().includes(term) ||
                        (equipment.serial_number || "").toLowerCase().includes(term) ||
                        (equipment.location || "").toLowerCase().includes(term)
                      );
                    })
                    .map((equipment) => (
                    <Card key={equipment.id} className="shadow-sm">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-base">{equipment.name}</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        {equipment.brand && (
                          <div className="text-sm">
                            <span className="text-muted-foreground">Marca:</span>
                            <p className="font-medium">{equipment.brand}</p>
                          </div>
                        )}
                        {equipment.model && (
                          <div className="text-sm">
                            <span className="text-muted-foreground">Modelo:</span>
                            <p className="font-medium">{equipment.model}</p>
                          </div>
                        )}
                        {equipment.serial_number && (
                          <div className="text-sm">
                            <span className="text-muted-foreground">Nº Série:</span>
                            <p className="font-medium">{equipment.serial_number}</p>
                          </div>
                        )}
                        {equipment.location && (
                          <div className="text-sm">
                            <span className="text-muted-foreground">Localização:</span>
                            <p className="font-medium">{equipment.location}</p>
                          </div>
                        )}
                        {equipment.notes && (
                          <div className="text-sm">
                            <span className="text-muted-foreground">Notas:</span>
                            <p className="text-xs mt-1">{equipment.notes}</p>
                          </div>
                        )}
                        <div className="flex flex-col sm:flex-row gap-2 pt-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="w-full"
                            onClick={() => {
                              setSelectedEquipment(equipment);
                              setEditEquipmentDialogOpen(true);
                            }}
                          >
                            <Pencil className="h-3 w-3 mr-1" />
                            Editar
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="w-full"
                            onClick={() => {
                              setSelectedEquipment(equipment);
                              setDeleteEquipmentDialogOpen(true);
                            }}
                          >
                            <Trash2 className="h-3 w-3 mr-1" />
                            Eliminar
                          </Button>
                        </div>
                        <div className="pt-2">
                          <EquipmentHistory equipmentId={equipment.id} />
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* My Requests */}
        <Card>
          <CardHeader>
            <CardTitle>Últimas Solicitações</CardTitle>
          </CardHeader>
          <CardContent>
            {workOrders.filter(o => workOrderMatchesLocation(o.location_id, locationFilter)).length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                Nenhuma solicitação encontrada
              </p>
            ) : (
              <div className="space-y-4">
                {workOrders.filter(o => workOrderMatchesLocation(o.location_id, locationFilter)).map((order) => (
                  <div key={order.id} className="flex flex-col gap-3 rounded-lg border p-4">
                    <div className="space-y-1">
                      <p className="font-medium">{order.reference}</p>
                      <p className="text-sm text-muted-foreground">{order.title}</p>
                      {(order as any).client_locations?.name && (
                        <p className="flex items-center gap-1 text-xs text-muted-foreground">
                          <MapPin className="h-3 w-3" />
                          {(order as any).client_locations.name}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <span className={`rounded-full px-3 py-1 text-xs font-medium text-center ${getStatusColor(order.status)}`}>
                        {getStatusLabel(order.status)}
                      </span>
                      {(order.total_hours != null && order.total_hours > 0) && (
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          {formatHoursDetailed(order.total_hours)}
                        </span>
                      )}
                      <Button 
                        size="sm" 
                        className="w-full sm:w-auto"
                        variant={order.status === "completed" ? "outline" : "default"}
                        onClick={() => navigate(`/work-orders/${order.id}`)}
                      >
                        {order.status === "completed" ? "Ver Documento" : "Ver"}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {currentUserId && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-base">Emails de notificação</CardTitle>
          </CardHeader>
          <CardContent>
            <ClientExtraEmails userId={currentUserId} showTitle={false} />
          </CardContent>
        </Card>
      )}

      {/* Dialogs */}
      <CreateClientWorkOrderDialog
        open={createWorkOrderDialogOpen}
        onOpenChange={setCreateWorkOrderDialogOpen}
        onSuccess={() => { fetchWorkOrders(); fetchAllWorkOrders(); }}
        clientId={currentUserId}
      />

      <CreateEquipmentDialog
        open={createEquipmentDialogOpen}
        onOpenChange={setCreateEquipmentDialogOpen}
        onSuccess={handleEquipmentCreated}
        clientId={currentUserId}
      />

      {selectedEquipment && (
        <EditEquipmentDialog
          open={editEquipmentDialogOpen}
          onOpenChange={setEditEquipmentDialogOpen}
          equipment={selectedEquipment}
          onSuccess={handleEquipmentUpdated}
        />
      )}

      <AlertDialog open={deleteEquipmentDialogOpen} onOpenChange={setDeleteEquipmentDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tem a certeza?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser revertida. O equipamento "{selectedEquipment?.name}" será eliminado permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteEquipment}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}