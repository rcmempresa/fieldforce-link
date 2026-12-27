import { ManagerUnavailabilityRequests } from "@/components/employees/ManagerUnavailabilityRequests";
import { MyUnavailabilityRequests } from "@/components/employees/MyUnavailabilityRequests";
import { useUnavailabilities } from "@/hooks/useUnavailabilities";
import { reasonInfo, toDay as toDayKey } from "@/lib/unavailability";
import { formatDate, formatDateTime } from "@/lib/formatDate";
import { useState, useEffect, useMemo } from "react";
import { entryRegime, regimeLabel, WorkRegime } from "@/lib/workRegime";
import { serviceTypeLabel } from "@/lib/serviceTypes";
import { DashboardLayout } from "@/components/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Users, ClipboardList, Clock, CheckCircle, CalendarDays, Pause, Play, PlayCircle, ChevronLeft, ChevronRight, Filter, FileText, Zap, Wind, Cog, Camera, ExternalLink } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CompleteWorkOrderDialog } from "@/components/work-orders/CompleteWorkOrderDialog";
import { PauseWorkOrderDialog } from "@/components/work-orders/PauseWorkOrderDialog";
import { EditTimeEntriesDialog } from "@/components/work-orders/EditTimeEntriesDialog";
import { TimeTracker } from "@/components/work-orders/TimeTracker";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { format, startOfMonth, endOfMonth, isSameMonth } from "date-fns";
import { formatHours } from "@/lib/formatHours";
import { DaysOpenBadge } from "@/components/work-orders/DaysOpenBadge";
import { daysOpen, isOpenStatus } from "@/lib/daysOpenWorkOrder";
import { ptBR } from "date-fns/locale";
import { Notifications } from "@/components/Notifications";
import { MaintenanceReportForm } from "@/components/work-orders/MaintenanceReportForm";
import { GeneratorReportForm } from "@/components/work-orders/GeneratorReportForm";
import { EmployeeMissingMaterial } from "@/components/work-orders/EmployeeMissingMaterial";
import { PackageX } from "lucide-react";

interface WorkOrder {
  id: string;
  reference: string;
  title: string;
  priority: string;
  scheduled_date: string;
  status: string;
  created_at?: string;
  client_name?: string;
  active_time_entry_id?: string;
  active_time_entry_start?: string;
  active_time_entry_regime?: string | null;
  has_been_started?: boolean;
  total_hours_worked?: number;
  missing_material?: boolean;
  assigned_names?: string[];
  employee_hours?: { user_id: string; name: string; hours: number }[];
}

interface Stats {
  assignedOrders: number;
  hoursToday: number;
  hoursWeek: number;
  hoursMonth: number;
  completedOrders: number;
}

interface ClosedOrder {
  id: string;
  reference: string;
  title: string;
  client_name: string;
  scheduled_date: string | null;
  created_at: string;
  status: string;
  hours: number;
}

interface MonthlyHours {
  month: Date;
  hours: number;
  labor: number;
  after: number;
}

export default function EmployeeDashboard() {
  const [assignedOrders, setAssignedOrders] = useState<WorkOrder[]>([]);
  const [closedOrders, setClosedOrders] = useState<ClosedOrder[]>([]);
  const [loadingClosed, setLoadingClosed] = useState(true);
  const [missingCount, setMissingCount] = useState(0);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [stats, setStats] = useState<Stats>({ 
    assignedOrders: 0, 
    hoursToday: 0, 
    hoursWeek: 0, 
    hoursMonth: 0, 
    completedOrders: 0 
  });
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [calendarMonth, setCalendarMonth] = useState<Date>(new Date());
  const { data: myBlocks } = useUnavailabilities();
  const [monthlyHours, setMonthlyHours] = useState<MonthlyHours[]>([]);
  const [completeDialogOpen, setCompleteDialogOpen] = useState(false);
  const [pauseDialogOpen, setPauseDialogOpen] = useState(false);
  const [editTimeEntriesDialogOpen, setEditTimeEntriesDialogOpen] = useState(false);
  const [timeEntriesReadOnly, setTimeEntriesReadOnly] = useState(false);
  const [selectedWorkOrder, setSelectedWorkOrder] = useState<{ 
    id: string; 
    reference: string;
    timeEntryId?: string;
  } | null>(null);
  const [clientFilter, setClientFilter] = useState<string>("all");
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [reportWorkOrder, setReportWorkOrder] = useState<{ id: string; reference: string } | null>(null);
  const [reportType, setReportType] = useState<"electricity" | "hvac" | "generator" | "cctv" | null>(null);
  const [startRegimeOrder, setStartRegimeOrder] = useState<{ id: string; reference: string; resume: boolean } | null>(null);
  const [startRegime, setStartRegime] = useState<WorkRegime>("labor");
  const [startingWork, setStartingWork] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    fetchAssignedOrders();
    fetchClosedOrders();
    fetchStats();
    fetchMonthlyHours();
  }, []);

  const fetchAssignedOrders = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Run the three lightweight queries in parallel (no huge id lists in the URL)
      const [assignRes, activeRes, userEntriesRes] = await Promise.all([
        supabase
          .from("work_order_assignments")
          .select(`
            work_order_id,
            work_orders (
              id,
              reference,
              title,
              priority,
              scheduled_date,
              status,
              created_at,
              total_hours,
              service_types,
              missing_material_since,
              profiles:client_id (
                name
              )
            )
          `)
          .eq("user_id", user.id),
        supabase
          .from("time_entries")
          .select("id, work_order_id, start_time, work_regime, service_type")
          .eq("user_id", user.id)
          .is("end_time", null),
        supabase
          .from("time_entries")
          .select("work_order_id")
          .eq("user_id", user.id)
          .limit(10000),
      ]);

      const data = assignRes.data;
      if (!data) return;

      const activeTimeEntriesMap = new Map(
        activeRes.data?.map(entry => [entry.work_order_id, { id: entry.id, start_time: entry.start_time, work_regime: (entry as any).work_regime, service_type: (entry as any).service_type }]) || []
      );
      const startedWorkOrderIds = new Set(userEntriesRes.data?.map(entry => entry.work_order_id) || []);

      const orders = data
        .map((item: any) => {
          const wo = item.work_orders;
          if (!wo) return null;
          const activeEntry = activeTimeEntriesMap.get(wo.id);
          return {
            ...wo,
            missing_material: !!wo.missing_material_since,
            client_name: wo.profiles?.name || 'N/A',
            active_time_entry_id: activeEntry?.id,
            active_time_entry_start: activeEntry?.start_time,
            active_time_entry_regime: activeEntry?.work_regime,
            active_time_entry_service_type: activeEntry?.service_type ?? wo.service_types?.[0] ?? null,
            has_been_started: startedWorkOrderIds.has(wo.id),
            // total_hours is kept up to date by the database for all employees
            total_hours_worked: Number(wo.total_hours) || 0,
          };
        })
        .filter(Boolean);
      const ids = orders.map((o: any) => o.id);
      if (ids.length) {
        const { data: team } = await supabase.rpc("my_work_orders_team" as any, { _wo_ids: ids });
        const byWo = new Map<string, any[]>();
        ((team as any[]) || []).forEach((r) => {
          if (!byWo.has(r.work_order_id)) byWo.set(r.work_order_id, []);
          byWo.get(r.work_order_id)!.push(r);
        });
        orders.forEach((o: any) => {
          const rows = byWo.get(o.id) || [];
          o.assigned_names = rows.filter((r) => r.assigned).map((r) => r.name);
          o.employee_hours = rows.filter((r) => Number(r.hours) > 0).map((r) => ({ user_id: r.user_id, name: r.name, hours: Number(r.hours) }));
        });
      }
      setAssignedOrders(orders);
    } finally {
      setLoadingOrders(false);
    }
  };

  const fetchClosedOrders = async () => {
    setLoadingClosed(true);
    try {
      const { data, error } = await supabase.rpc("my_closed_work_orders_hours");
      if (!error && data) {
        setClosedOrders(
          data.map((row: any) => ({
            id: row.id,
            reference: row.reference,
            title: row.title,
            client_name: row.client_name || "N/A",
            scheduled_date: row.scheduled_date,
            created_at: row.created_at,
            status: row.status,
            hours: Number(row.hours) || 0,
          }))
        );
      }
    } finally {
      setLoadingClosed(false);
    }
  };

  const fetchStats = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) return;

    // Assigned orders count
    const { count: assignedCount } = await supabase
      .from("work_order_assignments")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id);

    // Hours today
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const { data: timeTodayEntriesTotal } = await supabase.rpc("my_hours_since", { _from: startOfDay.toISOString() });

    const hoursToday = Number(timeTodayEntriesTotal) || 0;

    // Hours this week
    const startOfWeek = new Date();
    startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
    startOfWeek.setHours(0, 0, 0, 0);

    const { data: timeWeekEntriesTotal } = await supabase.rpc("my_hours_since", { _from: startOfWeek.toISOString() });

    const hoursWeek = Number(timeWeekEntriesTotal) || 0;

    // Hours this month
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const { data: timeMonthEntriesTotal } = await supabase.rpc("my_hours_since", { _from: startOfMonth.toISOString() });

    const hoursMonth = Number(timeMonthEntriesTotal) || 0;

    // Completed orders
    const { data: completedCount } = await supabase.rpc("my_completed_count");

    setStats({
      assignedOrders: assignedCount || 0,
      hoursToday: Math.round(hoursToday * 10) / 10,
      hoursWeek: Math.round(hoursWeek * 10) / 10,
      hoursMonth: Math.round(hoursMonth * 10) / 10,
      completedOrders: Number(completedCount) || 0,
    });
  };

  const fetchMonthlyHours = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // Fetch all time entries for the last 12 months
    const twelveMonthsAgo = new Date();
    twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);

    const { data: timeEntries } = await supabase.rpc("my_time_entries_since", { _from: twelveMonthsAgo.toISOString() });

    if (timeEntries) {
      const monthlyMap = new Map<string, MonthlyHours>();

      timeEntries.forEach(entry => {
        const entryDate = new Date(entry.start_time);
        const monthKey = `${entryDate.getFullYear()}-${entryDate.getMonth()}`;

        if (!monthlyMap.has(monthKey)) {
          monthlyMap.set(monthKey, {
            month: new Date(entryDate.getFullYear(), entryDate.getMonth(), 1),
            hours: 0,
            labor: 0,
            after: 0,
          });
        }

        const existing = monthlyMap.get(monthKey)!;
        const h = entry.duration_hours || 0;
        existing.hours += h;
        if (entryRegime(entry) === "labor") existing.labor += h;
        else existing.after += h;
      });

      const sortedMonths = Array.from(monthlyMap.values()).sort(
        (a, b) => b.month.getTime() - a.month.getTime()
      );

      setMonthlyHours(sortedMonths);
    }
  };

  const getHoursForCalendarMonth = (): number => {
    const monthData = monthlyHours.find(m => isSameMonth(m.month, calendarMonth));
    return monthData ? Math.round(monthData.hours * 10) / 10 : 0;
  };

  const getRegimeForCalendarMonth = (): { labor: number; after: number } => {
    const monthData = monthlyHours.find(m => isSameMonth(m.month, calendarMonth));
    return {
      labor: monthData ? Math.round(monthData.labor * 10) / 10 : 0,
      after: monthData ? Math.round(monthData.after * 10) / 10 : 0,
    };
  };

  // Totais de 12 meses por regime (laboral / pós-laboral)
  const total12LaborH = useMemo(
    () => Math.round(monthlyHours.reduce((s, m) => s + m.labor, 0) * 10) / 10,
    [monthlyHours]
  );
  const total12AfterH = useMemo(
    () => Math.round(monthlyHours.reduce((s, m) => s + m.after, 0) * 10) / 10,
    [monthlyHours]
  );

  // Get unique clients for filter
  const uniqueClients = useMemo(() => {
    const clients = new Set<string>();
    assignedOrders.forEach(order => {
      if (order.client_name) {
        clients.add(order.client_name);
      }
    });
    return Array.from(clients).sort();
  }, [assignedOrders]);

  // Filter orders by selected client
  const filterOrdersByClient = (orders: WorkOrder[]) => {
    if (clientFilter === "all") return orders;
    return orders.filter(order => order.client_name === clientFilter);
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "high":
        return "bg-destructive/10 text-destructive";
      case "medium":
        return "bg-warning/10 text-warning";
      case "low":
        return "bg-accent/10 text-accent";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  const getPriorityLabel = (priority: string) => {
    switch (priority) {
      case "high":
        return "Alta";
      case "medium":
        return "Média";
      case "low":
        return "Baixa";
      default:
        return priority;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "awaiting_purchase_order":
        return "bg-purple-500/10 text-purple-500";
      case "pending":
        return "bg-warning/10 text-warning";
      case "approved":
        return "bg-accent/15 text-accent";
      case "in_progress":
        return "bg-primary/10 text-primary";
      case "completed":
        return "bg-accent/10 text-accent";
      case "invoiced":
        return "bg-blue-500/10 text-blue-500";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "awaiting_purchase_order":
        return "Aguarda Nota de Encomenda";
      case "pending":
        return "Pendente";
      case "approved":
        return "Aprovada";
      case "in_progress":
        return "Em Progresso";
      case "completed":
        return "A faturar";
      case "invoiced":
        return "Faturada";
      default:
        return status;
    }
  };

  const openStartRegimeDialog = (workOrderId: string, reference: string, resume = false) => {
    setStartRegime(entryRegime({ start_time: new Date() }));
    setStartRegimeOrder({ id: workOrderId, reference, resume });
  };

  const handleChangeActiveServiceType = async (order: any, serviceType: string) => {
    if (!order.active_time_entry_id) return;
    const { error } = await supabase.from("time_entries").update({ service_type: serviceType }).eq("id", order.active_time_entry_id);
    if (error) {
      toast({ title: "Erro", description: "Não foi possível alterar o tipo de serviço", variant: "destructive" });
      return;
    }
    await fetchAssignedOrders();
  };

  const handleChangeActiveRegime = async (order: WorkOrder, regime: WorkRegime) => {
    if (!order.active_time_entry_id || entryRegime({ work_regime: order.active_time_entry_regime, start_time: order.active_time_entry_start }) === regime) return;
    const { error } = await supabase
      .from("time_entries")
      .update({ work_regime: regime } as any)
      .eq("id", order.active_time_entry_id);
    if (error) {
      toast({ title: "Erro", description: "Não foi possível alterar o regime", variant: "destructive" });
      return;
    }
    toast({ title: "Regime atualizado", description: `Sessão marcada como ${regimeLabel(regime)}` });
    await fetchAssignedOrders();
  };

  const handleStartWork = async (workOrderId: string, reference: string, regime: WorkRegime) => {
    setStartingWork(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Usuário não autenticado");

      // Check if user already has an active session for this work order
      const { data: existingActiveSession } = await supabase
        .from("time_entries")
        .select("id")
        .eq("work_order_id", workOrderId)
        .eq("user_id", user.id)
        .is("end_time", null)
        .maybeSingle();

      if (existingActiveSession) {
        toast({
          title: "Aviso",
          description: "Já tem uma sessão ativa para esta ordem de trabalho",
          variant: "destructive",
        });
        return;
      }

      // Create time entry com o regime escolhido pelo técnico
      const startedAt = new Date();
      const { data: woTypes } = await supabase.from("work_orders").select("service_types").eq("id", workOrderId).maybeSingle();
      const { error: timeEntryError } = await supabase
        .from("time_entries")
        .insert({
          work_order_id: workOrderId,
          user_id: user.id,
          start_time: startedAt.toISOString(),
          work_regime: regime,
          service_type: woTypes?.service_types?.[0] ?? null,
        } as any);


      if (timeEntryError) throw timeEntryError;

      // Update work order status to in_progress (only if not already)
      const { data: workOrder } = await supabase
        .from("work_orders")
        .select("status")
        .eq("id", workOrderId)
        .single();

      if (workOrder && workOrder.status !== "in_progress") {
        const { error } = await supabase
          .from("work_orders")
          .update({ status: "in_progress" })
          .eq("id", workOrderId);

        if (error) throw error;
      }

      toast({
        title: "Trabalho Iniciado",
        description: `Sessão em ${reference} iniciada como ${regimeLabel(regime)}`,
      });

      setStartRegimeOrder(null);
      await fetchAssignedOrders();
      await fetchStats();
    } catch (error) {
      console.error("Error starting work:", error);
      toast({
        title: "Erro",
        description: "Erro ao iniciar trabalho",
        variant: "destructive",
      });
    } finally {
      setStartingWork(false);
    }
  };

  const handlePauseClick = (workOrderId: string, reference: string, timeEntryId: string) => {
    setSelectedWorkOrder({ id: workOrderId, reference, timeEntryId });
    setPauseDialogOpen(true);
  };

  const handlePauseSuccess = () => {
    fetchAssignedOrders();
    fetchStats();
  };

  const handleCompleteClick = (workOrderId: string, reference: string) => {
    setSelectedWorkOrder({ id: workOrderId, reference });
    setCompleteDialogOpen(true);
  };

  const handleCompleteSuccess = () => {
    fetchAssignedOrders();
    fetchStats();
  };

  const handleEditTimeEntriesClick = (workOrderId: string, reference: string, readOnly = false) => {
    setSelectedWorkOrder({ id: workOrderId, reference });
    setTimeEntriesReadOnly(readOnly);
    setEditTimeEntriesDialogOpen(true);
  };

  const handleOpenReport = (workOrderId: string, reference: string, type: "electricity" | "hvac" | "generator" | "cctv") => {
    setReportWorkOrder({ id: workOrderId, reference });
    setReportType(type);
    setReportDialogOpen(true);
  };

  const renderReportButton = (orderId: string, reference: string) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="ghost">
          <FileText className="h-3.5 w-3.5 mr-1" />
          Relatórios
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="bg-popover">
        <DropdownMenuItem onClick={() => handleOpenReport(orderId, reference, "electricity")}>
          <Zap className="h-4 w-4 mr-2 text-yellow-500" />
          Eletricidade
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleOpenReport(orderId, reference, "hvac")}>
          <Wind className="h-4 w-4 mr-2 text-blue-500" />
          Climatização
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleOpenReport(orderId, reference, "generator")}>
          <Cog className="h-4 w-4 mr-2 text-emerald-600" />
          Grupo Gerador
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleOpenReport(orderId, reference, "cctv")}>
          <Camera className="h-4 w-4 mr-2 text-purple-500" />
          CCTV
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const handleEditTimeEntriesUpdate = () => {
    fetchAssignedOrders();
    fetchStats();
  };

  const getDatesWithOrders = () => {
    return assignedOrders
      .filter((order) => order.scheduled_date)
      .map((order) => new Date(order.scheduled_date));
  };

  const getOrdersForSelectedDate = () => {
    if (!selectedDate) return [];
    
    return assignedOrders.filter((order) => {
      if (!order.scheduled_date) return false;
      const orderDate = new Date(order.scheduled_date);
      return (
        orderDate.getDate() === selectedDate.getDate() &&
        orderDate.getMonth() === selectedDate.getMonth() &&
        orderDate.getFullYear() === selectedDate.getFullYear()
      );
    });
  };

  const ordersForSelectedDate = getOrdersForSelectedDate();

  // Separate orders into categories based on THE EMPLOYEE's state (not global status)
  // Closed: work is done — completed, invoiced, or awaiting purchase order.
  // These no longer appear in the technician's order tabs.
  const isClosed = (status: string) =>
    status === "completed" || status === "invoiced" || status === "awaiting_purchase_order";
  // Active: employee has an active session (time entry without end_time)
  const activeOrders = assignedOrders.filter(
    (order) => order.active_time_entry_id && !isClosed(order.status)
  );
  // Started/Paused: employee has worked on this before but doesn't have an active session
  // OTs paradas por falta de material pertencem apenas ao separador "Sem Material".
  const startedOrders = assignedOrders.filter(
    (order) => order.has_been_started && !order.active_time_entry_id && !isClosed(order.status) && !order.missing_material
  );
  return (
    <DashboardLayout title="Dashboard do Funcionário">
      <div className="space-y-6">
        <EmployeeMissingMaterial />
        <ManagerUnavailabilityRequests managerOnly />
        <MyUnavailabilityRequests />
        {/* Stats Cards */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
          <a
            href="https://picaponto.nrtechsolucion.pt/auth"
            target="_blank"
            rel="noopener noreferrer"
            className="block"
          >
            <Card className="h-full border-primary/40 bg-primary/5 transition-colors hover:bg-primary/10">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Pica Ponto</CardTitle>
                <ExternalLink className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-xl font-bold tracking-tight text-primary">PICA PONTO</div>
                <p className="text-xs text-muted-foreground">Abrir aplicação</p>
              </CardContent>
            </Card>
          </a>

          <a
            href="https://amperia-pro.vercel.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="block"
          >
            <Card className="h-full border-accent/40 bg-accent/5 transition-colors hover:bg-accent/10">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Amperia Pro</CardTitle>
                <ExternalLink className="h-4 w-4 text-accent" />
              </CardHeader>
              <CardContent>
                <div className="text-xl font-bold tracking-tight text-accent">AMPERIA</div>
                <p className="text-xs text-muted-foreground">Abrir aplicação</p>
              </CardContent>
            </Card>
          </a>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Horas Laborais</CardTitle>
              <Clock className="h-4 w-4 text-success" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-success">
                {formatHours(getRegimeForCalendarMonth().labor)}
              </div>
              <p className="text-xs text-muted-foreground">
                {format(calendarMonth, "MMMM yyyy", { locale: ptBR })}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Total 12 meses: <span className="font-medium">{formatHours(total12LaborH)}</span>
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Horas Pós-laborais</CardTitle>
              <Clock className="h-4 w-4 text-warning" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-warning">
                {formatHours(getRegimeForCalendarMonth().after)}
              </div>
              <p className="text-xs text-muted-foreground">
                {format(calendarMonth, "MMMM yyyy", { locale: ptBR })}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Total 12 meses: <span className="font-medium">{formatHours(total12AfterH)}</span>
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Horas Hoje</CardTitle>
              <Clock className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatHours(stats.hoursToday)}</div>
              <p className="text-xs text-muted-foreground">Hoje</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Horas Semana</CardTitle>
              <Clock className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatHours(stats.hoursWeek)}</div>
              <p className="text-xs text-muted-foreground">Esta semana</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Horas {format(calendarMonth, "MMM", { locale: ptBR })}
              </CardTitle>
              <Clock className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatHours(getHoursForCalendarMonth())}</div>
              <p className="text-xs text-muted-foreground">
                {format(calendarMonth, "MMMM yyyy", { locale: ptBR })}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Notifications */}
        <Notifications />

        {/* Calendar */}
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarDays className="h-5 w-5" />
                Calendário de Ordens
              </CardTitle>
            </CardHeader>
            <CardContent className="flex justify-center">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={setSelectedDate}
                month={calendarMonth}
                onMonthChange={setCalendarMonth}
                locale={ptBR}
                modifiers={{
                  scheduled: getDatesWithOrders(),
                  blocked: (d: Date) => myBlocks.some((b) => b.start_date <= toDayKey(d) && b.end_date >= toDayKey(d)),
                }}
                modifiersClassNames={{ blocked: "bg-muted text-muted-foreground line-through" }}
                modifiersStyles={{
                  scheduled: {
                    fontWeight: "bold",
                    textDecoration: "underline",
                    color: "hsl(var(--primary))",
                  },
                }}
                components={{
                  DayContent: ({ date }) => {
                    const oldest = assignedOrders
                      .filter((o) => {
                        if (!o.scheduled_date || !isOpenStatus(o.status)) return false;
                        const d = new Date(o.scheduled_date);
                        return d.getDate() === date.getDate() && d.getMonth() === date.getMonth() && d.getFullYear() === date.getFullYear();
                      })
                      .reduce((max, o) => Math.max(max, daysOpen(o.created_at)), 0);
                    return (
                      <div className="flex flex-col items-center leading-none">
                        <span>{date.getDate()}</span>
                        {oldest >= 14 ? (
                          <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-destructive" />
                        ) : oldest >= 7 ? (
                          <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-amber-500" />
                        ) : null}
                      </div>
                    );
                  },
                }}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                Ordens para {selectedDate ? format(selectedDate, "dd 'de' MMMM", { locale: ptBR }) : ""}
              </CardTitle>
              {selectedDate && (() => {
                const b = myBlocks.find((x) => x.start_date <= toDayKey(selectedDate) && x.end_date >= toDayKey(selectedDate));
                return b ? <p className="text-sm text-muted-foreground">{reasonInfo(b.reason).icon} Dia bloqueado: {reasonInfo(b.reason).label}</p> : null;
              })()}
            </CardHeader>
            <CardContent>
              {ordersForSelectedDate.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  Nenhuma ordem agendada para este dia
                </p>
              ) : (
                <div className="space-y-3">
                  {ordersForSelectedDate.map((order) => (
                    <div key={order.id} className="rounded-lg border p-3 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <p className="font-medium text-sm">{order.reference}</p>
                          {order.missing_material && <Badge variant="destructive"><PackageX className="mr-1 h-3 w-3" />Sem material</Badge>}
                          <DaysOpenBadge createdAt={order.created_at} status={order.status} />
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${getStatusColor(order.status)}`}>
                            {getStatusLabel(order.status)}
                          </span>
                          {order.active_time_entry_start && (
                            <TimeTracker startTime={order.active_time_entry_start} className="text-xs" />
                          )}
                        </div>
                        <div className="flex w-full flex-wrap items-center gap-1 sm:w-auto">
                          {order.status !== "completed" && order.status !== "invoiced" && order.active_time_entry_id && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handlePauseClick(order.id, order.reference, order.active_time_entry_id)}
                            >
                              <Pause className="h-4 w-4 mr-1" />
                              Pausar
                            </Button>
                          )}
                          {! ["completed", "invoiced", "cancelled"].includes(order.status) && !order.active_time_entry_id && (
                            <Button size="sm" onClick={() => openStartRegimeDialog(order.id, order.reference, order.has_been_started)}>
                              <Play className="h-4 w-4 mr-1" />
                              {order.has_been_started ? "Retomar" : "Iniciar"}
                            </Button>
                          )}
                          {! ["completed", "invoiced", "cancelled"].includes(order.status) && (
                            <Button size="sm" className="order-first w-full sm:order-none sm:w-auto" onClick={() => handleCompleteClick(order.id, order.reference)}>
                              <CheckCircle className="h-4 w-4 mr-1" />
                              Concluir OT
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => navigate(`/work-orders/${order.id}`)}
                          >
                            Detalhes
                          </Button>
                        </div>
                      </div>
                      <p className="text-sm text-muted-foreground">{order.title}</p>
                      {order.client_name && (
                        <p className="text-xs text-muted-foreground">
                          Cliente: {order.client_name}
                        </p>
                      )}
                      <p className="text-xs flex items-center gap-1">
                        <Users className="h-3 w-3 text-muted-foreground" />
                        {order.assigned_names?.length
                          ? <span className="font-medium">{order.assigned_names.join(", ")}</span>
                          : <span className="text-destructive font-medium">Sem técnico</span>}
                      </p>
                      <div className="flex items-center gap-3">
                        <p className="text-xs font-semibold text-primary">
                          {format(new Date(order.scheduled_date), "HH:mm")}
                        </p>
                        {order.total_hours_worked > 0 && (
                          <p className="text-xs font-medium text-accent flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatHours(order.total_hours_worked)} total
                          </p>
                        )}
                      </div>
                      {order.employee_hours && order.employee_hours.length > 0 && (
                        <div className="pt-2 border-t border-dashed">
                          <p className="text-xs text-muted-foreground mb-1">Horas por funcionário:</p>
                          <div className="flex flex-wrap gap-2">
                            {order.employee_hours.map((emp) => (
                              <span key={emp.user_id} className="inline-flex items-center gap-1 text-xs bg-muted px-2 py-0.5 rounded-full">
                                <span className="text-muted-foreground">{emp.name}:</span>
                                <span className="font-medium">{formatHours(emp.hours)}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Work Orders with Tabs */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <CardTitle>Minhas Ordens de Trabalho</CardTitle>
              {uniqueClients.length > 1 && (
                <div className="flex items-center gap-2">
                  <Filter className="h-4 w-4 text-muted-foreground" />
                  <Select value={clientFilter} onValueChange={setClientFilter}>
                    <SelectTrigger className="w-[180px] h-8">
                      <SelectValue placeholder="Filtrar por cliente" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os clientes</SelectItem>
                      {uniqueClients.map(client => (
                        <SelectItem key={client} value={client}>{client}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {loadingOrders && assignedOrders.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">A carregar ordens de trabalho...</p>
            ) : filterOrdersByClient(assignedOrders).length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                {clientFilter === "all" ? "Nenhuma ordem de trabalho atribuída" : `Nenhuma ordem para ${clientFilter}`}
              </p>
            ) : (
              <Tabs defaultValue={filterOrdersByClient(activeOrders).length > 0 ? "active" : filterOrdersByClient(startedOrders).length > 0 ? "paused" : "missing"} className="w-full" >
                <TabsList className="grid h-auto w-full grid-cols-4 mb-4">
                  <TabsTrigger value="active" className="flex items-center gap-1.5 text-xs sm:text-sm">
                    <PlayCircle className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    <span className="hidden sm:inline">Em Execução</span>
                    <span className="sm:hidden">Ativas</span>
                    {filterOrdersByClient(activeOrders).length > 0 && (
                      <Badge variant="default" className="ml-1 h-5 w-5 p-0 flex items-center justify-center text-[10px] animate-pulse">
                        {filterOrdersByClient(activeOrders).length}
                      </Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="paused" className="flex items-center gap-1.5 text-xs sm:text-sm">
                    <Pause className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    <span className="hidden sm:inline">Pausadas</span>
                    <span className="sm:hidden">Paus.</span>
                    {filterOrdersByClient(startedOrders).length > 0 && (
                      <Badge variant="secondary" className="ml-1 h-5 w-5 p-0 flex items-center justify-center text-[10px]">
                        {filterOrdersByClient(startedOrders).length}
                      </Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="missing" className="flex items-center gap-1.5 text-xs sm:text-sm">
                    <PackageX className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-destructive" />
                    <span className="hidden sm:inline">Sem Material</span>
                    <span className="sm:hidden">S/ Mat.</span>
                    {missingCount > 0 && (
                      <Badge variant="destructive" className="ml-1 h-5 w-5 p-0 flex items-center justify-center text-[10px]">
                        {missingCount}
                      </Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="closed" className="flex items-center gap-1.5 text-xs sm:text-sm">
                    <CheckCircle className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-green-600" />
                    <span className="hidden sm:inline">Fechadas</span>
                    <span className="sm:hidden">Fech.</span>
                    {closedOrders.length > 0 && (
                      <Badge variant="secondary" className="ml-1 h-5 w-5 p-0 flex items-center justify-center text-[10px]">
                        {closedOrders.length}
                      </Badge>
                    )}
                  </TabsTrigger>
                </TabsList>

                {/* Active Orders Tab */}
                <TabsContent value="active" className="mt-0">
                  {filterOrdersByClient(activeOrders).length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <PlayCircle className="h-12 w-12 mx-auto mb-2 opacity-30" />
                      <p>Nenhuma ordem em execução</p>
                    </div>
                  ) : (
                    <div className="space-y-3 sm:max-h-[400px] sm:overflow-y-auto sm:pr-2">
                      {filterOrdersByClient(activeOrders).map((order) => (
                        <div key={order.id} className="flex flex-col gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3">
                          <div className="space-y-1 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-medium text-sm">{order.reference}</p>
                              {order.missing_material && <Badge variant="destructive"><PackageX className="mr-1 h-3 w-3" />Sem material</Badge>}
                              <DaysOpenBadge createdAt={order.created_at} status={order.status} />
                              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${getPriorityColor(order.priority)}`}>
                                {getPriorityLabel(order.priority)}
                              </span>
                              {order.active_time_entry_start && (
                                <TimeTracker startTime={order.active_time_entry_start} />
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground line-clamp-1">{order.title}</p>
                            {order.client_name && (
                              <p className="text-xs text-muted-foreground">Cliente: {order.client_name}</p>
                            )}
                            {order.active_time_entry_id && (() => {
                              const currentRegime = entryRegime({ work_regime: order.active_time_entry_regime, start_time: order.active_time_entry_start });
                              return (
                                <div className="flex items-center gap-2 pt-1 flex-wrap">
                                  <span className="text-xs text-muted-foreground">Regime desta sessão:</span>
                                  <Button
                                    size="sm"
                                    variant={currentRegime === "labor" ? "default" : "outline"}
                                    className="h-7 px-2 text-xs"
                                    onClick={() => handleChangeActiveRegime(order, "labor")}
                                  >
                                    Laboral
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant={currentRegime === "after" ? "default" : "outline"}
                                    className="h-7 px-2 text-xs"
                                    onClick={() => handleChangeActiveRegime(order, "after")}
                                  >
                                    Pós-laboral
                                  </Button>
                                </div>
                              );
                            })()}
                            {order.active_time_entry_id && (order as any).service_types?.length > 1 && (
                              <div className="flex items-center gap-2 pt-1 flex-wrap">
                                <span className="text-xs text-muted-foreground">A trabalhar em:</span>
                                {(order as any).service_types.map((st: string) => (
                                  <Button key={st} size="sm" className="h-7 px-2 text-xs"
                                    variant={(order as any).active_time_entry_service_type === st ? "default" : "outline"}
                                    onClick={() => handleChangeActiveServiceType(order, st)}>
                                    {serviceTypeLabel(st)}
                                  </Button>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button size="sm" variant="outline" onClick={() => handlePauseClick(order.id, order.reference, order.active_time_entry_id!)}>
                              <Pause className="h-3.5 w-3.5 mr-1" />
                              Pausar
                            </Button>
                            <Button size="sm" className="order-first w-full sm:order-none sm:w-auto" onClick={() => handleCompleteClick(order.id, order.reference)}>
                              <CheckCircle className="h-3.5 w-3.5 mr-1" />
                              Concluir OT
                            </Button>
                            {renderReportButton(order.id, order.reference)}
                            <Button size="sm" variant="ghost" onClick={() => navigate(`/work-orders/${order.id}`)}>
                              Detalhes
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="paused" className="mt-0">
                  {filterOrdersByClient(startedOrders).length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <Pause className="h-12 w-12 mx-auto mb-2 opacity-30" />
                      <p>Nenhuma ordem pausada</p>
                    </div>
                  ) : (
                    <div className="space-y-3 sm:max-h-[400px] sm:overflow-y-auto sm:pr-2">
                      {filterOrdersByClient(startedOrders).map((order) => (
                        <div key={order.id} className="flex flex-col gap-3 rounded-lg border border-warning/30 bg-warning/5 p-3">
                          <div className="space-y-1 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-medium text-sm">{order.reference}</p>
                              {order.missing_material && <Badge variant="destructive"><PackageX className="mr-1 h-3 w-3" />Sem material</Badge>}
                              <DaysOpenBadge createdAt={order.created_at} status={order.status} />
                              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${getPriorityColor(order.priority)}`}>
                                {getPriorityLabel(order.priority)}
                              </span>
                              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${getStatusColor(order.status)}`}>
                                {getStatusLabel(order.status)}
                              </span>
                            </div>
                            <p className="text-sm text-muted-foreground line-clamp-1">{order.title}</p>
                            {order.client_name && (
                              <p className="text-xs text-muted-foreground">Cliente: {order.client_name}</p>
                            )}
                            {order.scheduled_date && (
                              <p className="text-xs text-muted-foreground">
                                Agendado: {formatDateTime(order.scheduled_date)}
                              </p>
                            )}
                            {order.total_hours_worked !== undefined && order.total_hours_worked > 0 && (
                              <p className="text-xs font-medium text-primary">
                                <Clock className="h-3 w-3 inline mr-1" />
                                Horas trabalhadas: {formatHours(order.total_hours_worked)}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button size="sm" onClick={() => openStartRegimeDialog(order.id, order.reference, order.has_been_started)}>
                              <Play className="h-3.5 w-3.5 mr-1" />
                              Retomar
                            </Button>
                            <Button size="sm" className="order-first w-full sm:order-none sm:w-auto" onClick={() => handleCompleteClick(order.id, order.reference)}>
                              <CheckCircle className="h-3.5 w-3.5 mr-1" />
                              Concluir OT
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => handleEditTimeEntriesClick(order.id, order.reference)}>
                              <Clock className="h-3.5 w-3.5 mr-1" />
                              Horas
                            </Button>
                            {renderReportButton(order.id, order.reference)}
                            <Button size="sm" variant="ghost" onClick={() => navigate(`/work-orders/${order.id}`)}>
                              Detalhes
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>

                {/* Missing material Tab */}
                <TabsContent value="missing" className="mt-0">
                  <EmployeeMissingMaterial embedded onCount={setMissingCount} />
                </TabsContent>

                {/* Closed Orders Tab — completed, invoiced, awaiting_purchase_order */}
                <TabsContent value="closed" className="mt-0">
                  {loadingClosed ? (
                    <p className="text-center text-muted-foreground py-8">A carregar...</p>
                  ) : closedOrders.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <CheckCircle className="h-12 w-12 mx-auto mb-2 opacity-30" />
                      <p>Nenhuma ordem fechada</p>
                    </div>
                  ) : (
                    <div className="space-y-3 sm:max-h-[400px] sm:overflow-y-auto sm:pr-2">
                      {closedOrders.map((order) => (
                        <div key={order.id} className="flex flex-col gap-2 rounded-lg border border-green-200 bg-green-50/50 dark:bg-green-950/20 dark:border-green-900 p-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-medium text-sm">{order.reference}</p>
                            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${getStatusColor(order.status)}`}>
                              {getStatusLabel(order.status)}
                            </span>
                          </div>
                          <p className="text-sm text-muted-foreground line-clamp-1">{order.title}</p>
                          {order.client_name && (
                            <p className="text-xs text-muted-foreground">Cliente: {order.client_name}</p>
                          )}
                          {order.hours > 0 && (
                            <p className="text-xs font-medium text-primary">
                              <Clock className="h-3 w-3 inline mr-1" />
                              Horas trabalhadas: {formatHours(order.hours)}
                            </p>
                          )}
                          <div>
                            <Button size="sm" variant="ghost" onClick={() => navigate(`/work-orders/${order.id}`)}>
                              Detalhes
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            )}
          </CardContent>
        </Card>
      </div>

      {selectedWorkOrder && (
        <>
          <CompleteWorkOrderDialog
            open={completeDialogOpen}
            onOpenChange={setCompleteDialogOpen}
            workOrderId={selectedWorkOrder.id}
            workOrderReference={selectedWorkOrder.reference}
            onComplete={handleCompleteSuccess}
          />
          {selectedWorkOrder.timeEntryId && (
            <PauseWorkOrderDialog
              open={pauseDialogOpen}
              onOpenChange={setPauseDialogOpen}
              workOrderId={selectedWorkOrder.id}
              workOrderReference={selectedWorkOrder.reference}
              timeEntryId={selectedWorkOrder.timeEntryId}
              onPause={handlePauseSuccess}
            />
          )}
          <EditTimeEntriesDialog
            open={editTimeEntriesDialogOpen}
            onOpenChange={setEditTimeEntriesDialogOpen}
            workOrderId={selectedWorkOrder.id}
            workOrderReference={selectedWorkOrder.reference}
            onUpdate={handleEditTimeEntriesUpdate}
            readOnly={timeEntriesReadOnly}
          />
        </>
      )}

      <Dialog open={!!startRegimeOrder} onOpenChange={(o) => !o && setStartRegimeOrder(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {startRegimeOrder?.resume ? "Retomar" : "Iniciar"} sessão — {startRegimeOrder?.reference}
            </DialogTitle>
            <DialogDescription>
              Indique se estas horas são laborais ou pós-laborais. Pode alterar durante ou no fim do trabalho.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant={startRegime === "labor" ? "default" : "outline"}
              className="h-16"
              onClick={() => setStartRegime("labor")}
            >
              Laboral
            </Button>
            <Button
              type="button"
              variant={startRegime === "after" ? "default" : "outline"}
              className="h-16"
              onClick={() => setStartRegime("after")}
            >
              Pós-laboral
            </Button>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setStartRegimeOrder(null)}>Cancelar</Button>
            <Button
              disabled={startingWork}
              onClick={() => startRegimeOrder && handleStartWork(startRegimeOrder.id, startRegimeOrder.reference, startRegime)}
            >
              {startingWork ? "A iniciar..." : startRegimeOrder?.resume ? "Retomar" : "Iniciar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={reportDialogOpen} onOpenChange={setReportDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          {reportWorkOrder && reportType === "generator" && (
            <GeneratorReportForm
              workOrderId={reportWorkOrder.id}
              reportId={null}
              canEdit={true}
              onClose={() => {
                setReportDialogOpen(false);
                setReportWorkOrder(null);
                setReportType(null);
              }}
            />
          )}
          {reportWorkOrder && reportType && reportType !== "generator" && (
            <MaintenanceReportForm
              workOrderId={reportWorkOrder.id}
              reportId={null}
              reportType={reportType}
              canEdit={true}
              onClose={() => {
                setReportDialogOpen(false);
                setReportWorkOrder(null);
                setReportType(null);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
