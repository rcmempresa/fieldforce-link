import { formatDate, formatDateTime } from "@/lib/formatDate";
import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Mail, Phone, Trash2, Edit, CalendarIcon, Briefcase, Clock, ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Calendar } from "@/components/ui/calendar";
import { format, isSameDay, isSameMonth, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfDay, endOfDay, subMonths } from "date-fns";
import { pt } from "date-fns/locale";
import { useNavigate } from "react-router-dom";
import { CreateEmployeeDialog } from "@/components/employees/CreateEmployeeDialog";
import { EditEmployeeDialog } from "@/components/employees/EditEmployeeDialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DataPagination } from "@/components/ui/data-pagination";
import { formatHours } from "@/lib/formatHours";
import { entryRegime } from "@/lib/workRegime";
import { EmployeeUnavailabilityDialog } from "@/components/employees/EmployeeUnavailabilityDialog";
import { useUnavailabilities } from "@/hooks/useUnavailabilities";
import { findBlock, reasonInfo, toDay } from "@/lib/unavailability";
import { EmployeeServiceCategoriesDialog } from "@/components/employees/EmployeeServiceCategoriesDialog";
import { EmployeeCategoriesDialog, type EmployeeCategory } from "@/components/employees/EmployeeCategoriesDialog";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface Employee {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  approved: boolean;
  created_at: string;
  company_name?: string | null;
  address?: string | null;
  nif?: string | null;
  workOrdersCount?: number;
}

interface WorkOrder {
  id: string;
  reference: string | null;
  title: string;
  status: string;
  priority: string;
  scheduled_date?: string | null;
}

interface TimeEntry {
  id: string;
  duration_hours: number;
  created_at: string;
  work_order_id: string;
  work_orders: {
    reference: string | null;
    title: string;
  };
}

interface HoursStats {
  today: number;
  thisWeek: number;
  thisMonth: number;
  byWorkOrder: { [key: string]: { hours: number; reference: string; title: string } };
  monthlyHistory: { month: Date; hours: number; labor: number; after: number; label: string }[];
  totalLabor: number;
  totalAfter: number;
}


export default function Employees() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [filteredEmployees, setFilteredEmployees] = useState<Employee[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState<"recent" | "alpha">("alpha");
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [selectedCalendarEmployee, setSelectedCalendarEmployee] = useState<Employee | null>(null);
  const [calendarOrders, setCalendarOrders] = useState<WorkOrder[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [calendarMonth, setCalendarMonth] = useState<Date>(new Date());
  const [hoursStats, setHoursStats] = useState<HoursStats | null>(null);
  const [loadingHours, setLoadingHours] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();
  const todayDay = toDay(new Date());
  const { data: unavailabilities, pending: pendingUnavailabilities, reload: reloadUnavailabilities } = useUnavailabilities(todayDay);
  const [unavailOpen, setUnavailOpen] = useState(false);
  const [unavailEmployeeId, setUnavailEmployeeId] = useState<string | undefined>();

  const [categories, setCategories] = useState<EmployeeCategory[]>([]);
  const [categoryByUser, setCategoryByUser] = useState<Record<string, string[]>>({});

  const fetchCategories = async () => {
    const [{ data: cats }, { data: links }] = await Promise.all([
      supabase.from("employee_categories").select("id, name, active, hourly_rate").order("name"),
      supabase.from("employee_category_assignments").select("user_id, category_id").is("service_type", null),
    ]);
    setCategories((cats as EmployeeCategory[]) || []);
    const m: Record<string, string[]> = {};
    (links || []).forEach((l) => (m[l.user_id] ||= []).push(l.category_id));
    setCategoryByUser(m);
  };

  const toggleEmployeeCategory = async (userId: string, categoryId: string) => {
    const has = (categoryByUser[userId] || []).includes(categoryId);
    const { error } = has
      ? await supabase.from("employee_category_assignments").delete().eq("user_id", userId).eq("category_id", categoryId).is("service_type", null)
      : await supabase.from("employee_category_assignments").insert({ user_id: userId, category_id: categoryId });
    if (error) {
      toast({ title: "Erro", description: "Não foi possível guardar a categoria", variant: "destructive" });
      return;
    }
    fetchCategories();
  };

  useEffect(() => {
    fetchEmployees();
    fetchCategories();
  }, []);

  useEffect(() => {
    filterEmployees();
  }, [searchTerm, employees]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, sortBy]);

  const fetchEmployees = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast({
          title: "Erro",
          description: "Sessão não encontrada",
          variant: "destructive",
        });
        return;
      }

      // Check if user has manager role
      const { data: userRoles } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', session.user.id)
        .eq('role', 'manager')
        .eq('approved', true)
        .single();

      if (!userRoles) {
        console.error('User is not a manager');
        return;
      }

      const { data, error } = await supabase.functions.invoke('list-users', {
        body: { role: 'employee' },
      });

      if (error) throw error;

      const employeesWithCount = await Promise.all(
        (data.users || []).map(async (employee: Employee) => {
          const { count } = await supabase
            .from('work_order_assignments')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', employee.id);
          
          return {
            ...employee,
            workOrdersCount: count || 0,
          };
        })
      );

      setEmployees(employeesWithCount);
      setFilteredEmployees(employeesWithCount);
    } catch (error) {
      console.error('Error fetching employees:', error);
      toast({
        title: "Erro",
        description: "Não foi possível carregar os funcionários",
        variant: "destructive",
      });
    }
  };

  const fetchEmployeeOrders = async (employeeId: string) => {
    try {
      const { data, error } = await supabase
        .from('work_order_assignments')
        .select(`
          work_order_id,
          work_orders (
            id,
            reference,
            title,
            status,
            priority,
            scheduled_date
          )
        `)
        .eq('user_id', employeeId);

      if (error) throw error;

      const orders = data
        ?.map((assignment: any) => assignment.work_orders)
        .filter((order: any) => order !== null) || [];

      setCalendarOrders(orders);
    } catch (error) {
      console.error('Error fetching employee orders:', error);
      toast({
        title: "Erro",
        description: "Não foi possível carregar as ordens de trabalho",
        variant: "destructive",
      });
    }
  };

  const filterEmployees = () => {
    const q = searchTerm.toLowerCase().trim();
    const filtered = q
      ? employees.filter(
          (emp) =>
            emp.name.toLowerCase().includes(q) ||
            emp.email.toLowerCase().includes(q) ||
            (emp.phone || "").toLowerCase().includes(q)
        )
      : [...employees];
    setFilteredEmployees(filtered);
  };

  const handleDelete = async () => {
    if (!selectedEmployee) return;

    try {
      const { data, error } = await supabase.functions.invoke('delete-user', {
        body: { userId: selectedEmployee.id },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({
        title: "Sucesso",
        description: "Funcionário eliminado com sucesso",
      });
      fetchEmployees();
      setDeleteDialogOpen(false);
      setSelectedEmployee(null);
    } catch (error: any) {
      console.error('Error deleting employee:', error);
      toast({
        title: "Erro",
        description: error?.message || "Erro ao eliminar funcionário",
        variant: "destructive",
      });
    }
  };

  const getRoleLabel = (role: string) => {
    switch (role) {
      case "employee":
        return "Funcionário";
      case "client":
        return "Cliente";
      default:
        return role;
    }
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case "employee":
        return "bg-primary/10 text-primary";
      case "client":
        return "bg-accent/10 text-accent";
      default:
        return "bg-muted text-muted-foreground";
    }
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
        return "bg-success/10 text-success";
      case "invoiced":
        return "bg-blue-500/10 text-blue-500";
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
      case "cancelled":
        return "Cancelada";
      default:
        return status;
    }
  };

  const getOrdersForDate = (date: Date) => {
    return calendarOrders.filter((order) => {
      if (!order.scheduled_date) return false;
      return isSameDay(new Date(order.scheduled_date), date);
    });
  };

  const hasOrdersOnDate = (date: Date) => {
    return getOrdersForDate(date).length > 0;
  };

  const fetchEmployeeHours = async (employeeId: string) => {
    setLoadingHours(true);
    try {
      const { data, error } = await supabase
        .from('time_entries')
        .select(`
          id,
          duration_hours,
          start_time,
          work_order_id,
          work_regime,
          work_orders (
            reference,
            title,
            scheduled_date
          )
        `)
        .eq('user_id', employeeId);


      if (error) throw error;

      const now = new Date();
      const todayStart = startOfDay(now);
      const todayEnd = endOfDay(now);
      const weekStart = startOfWeek(now, { locale: pt });
      const weekEnd = endOfWeek(now, { locale: pt });
      const monthStart = startOfMonth(now);
      const monthEnd = endOfMonth(now);

      let todayHours = 0;
      let weekHours = 0;
      let monthHours = 0;
      const workOrderHours: { [key: string]: { hours: number; reference: string; title: string } } = {};

      // Últimos 12 meses (inclui atual)
      const monthlyHoursMap: { [key: string]: { hours: number; labor: number; after: number } } = {};
      for (let i = 0; i < 12; i++) {
        const md = subMonths(now, i);
        monthlyHoursMap[format(md, 'yyyy-MM')] = { hours: 0, labor: 0, after: 0 };
      }

      let totalLabor = 0;
      let totalAfter = 0;

      data?.forEach((entry: any) => {
        // Agrupa pelas horas REAIS de execução (start_time da entrada),
        // não pela data agendada da OT. Assim, refletimos o trabalho efetivo
        // do funcionário e cobrimos OTs sem scheduled_date.
        const workDate = entry.start_time ? new Date(entry.start_time) : null;
        const hours = Number(entry.duration_hours) || 0;
        const regime = entryRegime(entry);

        if (regime === 'labor') totalLabor += hours; else totalAfter += hours;

        if (workDate) {
          if (workDate >= todayStart && workDate <= todayEnd) {
            todayHours += hours;
          }
          if (workDate >= weekStart && workDate <= weekEnd) {
            weekHours += hours;
          }
          if (workDate >= monthStart && workDate <= monthEnd) {
            monthHours += hours;
          }
          const mKey = format(workDate, 'yyyy-MM');
          if (monthlyHoursMap[mKey] !== undefined) {
            monthlyHoursMap[mKey].hours += hours;
            if (regime === 'labor') monthlyHoursMap[mKey].labor += hours;
            else monthlyHoursMap[mKey].after += hours;
          }
        }

        const woId = entry.work_order_id;
        if (!workOrderHours[woId]) {
          workOrderHours[woId] = {
            hours: 0,
            reference: entry.work_orders?.reference || 'N/A',
            title: entry.work_orders?.title || 'N/A',
          };
        }
        workOrderHours[woId].hours += hours;
      });

      const monthlyHistory = Object.entries(monthlyHoursMap)
        .map(([key, v]) => {
          const [y, m] = key.split('-');
          const md = new Date(parseInt(y), parseInt(m) - 1, 1);
          return { month: md, hours: v.hours, labor: v.labor, after: v.after, label: format(md, "MMMM 'de' yyyy", { locale: pt }) };
        })
        .sort((a, b) => b.month.getTime() - a.month.getTime());

      setHoursStats({
        today: todayHours,
        thisWeek: weekHours,
        thisMonth: monthHours,
        byWorkOrder: workOrderHours,
        monthlyHistory,
        totalLabor,
        totalAfter,
      });

    } catch (error) {
      console.error('Error fetching employee hours:', error);
      toast({
        title: "Erro",
        description: "Não foi possível carregar as horas trabalhadas",
        variant: "destructive",
      });
    } finally {
      setLoadingHours(false);
    }
  };

  const handleViewEmployee = (employee: Employee) => {
    setSelectedCalendarEmployee(employee);
    fetchEmployeeOrders(employee.id);
    fetchEmployeeHours(employee.id);
  };

  return (
    <DashboardLayout title="Gerir Funcionários">
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" onClick={() => navigate("/")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-3xl font-bold">Funcionários</h1>
        </div>
        
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center justify-between sm:justify-start gap-4">
                <CardTitle>Funcionários</CardTitle>
                <div className="text-sm text-muted-foreground">
                  Total: {employees.length}
                </div>
              </div>
              <div className="flex gap-2">
                <EmployeeCategoriesDialog categories={categories} onChange={fetchCategories} />
                <CreateEmployeeDialog onSuccess={fetchEmployees} />
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Search */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Pesquisar por nome, email ou telefone..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
                <SelectTrigger className="sm:w-56">
                  <SelectValue placeholder="Ordenar por..." />
                </SelectTrigger>
                <SelectContent className="bg-popover z-50">
                  <SelectItem value="alpha">Ordem alfabética</SelectItem>
                  <SelectItem value="recent">Mais recentes</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Employees List */}
            {filteredEmployees.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                Nenhum funcionário encontrado
              </p>
            ) : (
              <>
              {(() => {
                const sorted = [...filteredEmployees].sort((a, b) =>
                  sortBy === "recent"
                    ? new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                    : a.name.localeCompare(b.name)
                );
                const totalPages = Math.ceil(sorted.length / ITEMS_PER_PAGE);
                const paginated = sorted.slice(
                  (currentPage - 1) * ITEMS_PER_PAGE,
                  currentPage * ITEMS_PER_PAGE
                );
                return (
                  <>
                    <div className="space-y-4">
                      {paginated.map((employee) => (
                  <div
                    key={employee.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-lg border p-4"
                  >
                    <div className="flex-1 space-y-2">
                      <div className="flex items-center gap-2">
                        <p className="font-medium">{employee.name}</p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-medium ${getRoleColor(
                            employee.role
                          )}`}
                        >
                          {getRoleLabel(employee.role)}
                        </span>
                        {(() => {
                          const block = findBlock(unavailabilities, employee.id, todayDay);
                          if (!block) return null;
                          const info = reasonInfo(block.reason);
                          return (
                            <span className="rounded-full bg-warning/20 px-2 py-0.5 text-xs font-medium text-warning-foreground">
                              {info.icon} {info.label} hoje
                            </span>
                          );
                        })()}
                        {!employee.approved && (
                          <span className="rounded-full bg-warning/10 px-2 py-0.5 text-xs font-medium text-warning">
                            Não Aprovado
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-sm text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <Mail className="h-3 w-3" />
                          {employee.email}
                        </div>
                        {employee.phone && (
                          <div className="flex items-center gap-1">
                            <Phone className="h-3 w-3" />
                            {employee.phone}
                          </div>
                        )}
                      </div>
                       <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Briefcase className="h-3 w-3" />
                          <span>{employee.workOrdersCount || 0} OT atribuídas</span>
                        </div>
                       <div className="flex flex-wrap items-center gap-2 text-xs">
                         <span className="text-muted-foreground">Categorias:</span>
                         <div className="flex flex-wrap gap-1">
                           {categories.filter((c) => c.active || (categoryByUser[employee.id] || []).includes(c.id)).map((c) => {
                             const on = (categoryByUser[employee.id] || []).includes(c.id);
                             return (
                               <button key={c.id} type="button" aria-pressed={on} onClick={() => toggleEmployeeCategory(employee.id, c.id)}
                                 className={`rounded-full border px-2 py-0.5 ${on ? "bg-primary text-primary-foreground border-primary" : "text-muted-foreground"}`}>
                                 {c.name}
                               </button>
                             );
                           })}
                           {categories.length === 0 && <span className="text-muted-foreground">nenhuma criada</span>}
                         </div>
                         {categories.length > 0 && <EmployeeServiceCategoriesDialog userId={employee.id} name={employee.name} categories={categories} />}
                       </div>
                       <p className="text-xs text-muted-foreground">
                        Registado: {formatDate(employee.created_at)}
                      </p>
                    </div>
                    <div className="flex gap-2 justify-end sm:justify-start">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleViewEmployee(employee)}
                      >
                        <CalendarIcon className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => { setUnavailEmployeeId(employee.id); setUnavailOpen(true); }}
                      >
                        Indisponibilidades
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setSelectedEmployee(employee);
                          setEditDialogOpen(true);
                        }}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setSelectedEmployee(employee);
                          setDeleteDialogOpen(true);
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
                    <DataPagination
                      currentPage={currentPage}
                      totalPages={totalPages}
                      onPageChange={setCurrentPage}
                      itemsPerPage={ITEMS_PER_PAGE}
                      totalItems={sorted.length}
                    />
                  </>
                );
              })()}
              </>
            )}
          </CardContent>
        </Card>

        {unavailOpen && (
          <EmployeeUnavailabilityDialog
            key={unavailEmployeeId ?? "new"}
            open={unavailOpen}
            onOpenChange={setUnavailOpen}
            employees={employees.map((e) => ({ id: e.id, name: e.name }))}
            initialEmployeeId={unavailEmployeeId}
            unavailabilities={unavailabilities}
            onChanged={reloadUnavailabilities}
            pending={pendingUnavailabilities}
          />
        )}

        {selectedCalendarEmployee && (
          <div className="space-y-6">
            {/* Hours Statistics Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5" />
                  Estatísticas de Horas - {selectedCalendarEmployee.name}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {loadingHours ? (
                  <p className="text-center text-muted-foreground py-4">A carregar...</p>
                ) : hoursStats ? (
                  <Tabs defaultValue="summary" className="w-full">
                    <TabsList className="grid w-full grid-cols-3">
                      <TabsTrigger value="summary">Resumo</TabsTrigger>
                      <TabsTrigger value="monthly">Mensal</TabsTrigger>
                      <TabsTrigger value="by-order">Por OT</TabsTrigger>
                    </TabsList>
                    <TabsContent value="summary" className="space-y-4 mt-4">
                      <div className="rounded-lg border p-4 bg-success/5">
                        <p className="text-sm text-muted-foreground mb-1 capitalize">
                          {format(calendarMonth, "MMMM 'de' yyyy", { locale: pt })}
                        </p>
                        <p className="text-3xl font-bold text-success">
                          {formatHours(
                            (hoursStats.monthlyHistory ?? []).find(m => isSameMonth(m.month, calendarMonth))?.hours || 0
                          )}
                        </p>
                      </div>
                      {/* Laboral / Pós-laboral do mês selecionado */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="rounded-lg border p-4 bg-primary/5">
                          <p className="text-sm text-muted-foreground mb-1">Horas laborais</p>
                          <p className="text-2xl font-bold text-primary">
                            {formatHours((hoursStats.monthlyHistory ?? []).find(m => isSameMonth(m.month, calendarMonth))?.labor || 0)}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            Total 12 meses: {formatHours(hoursStats.totalLabor ?? 0)}
                          </p>
                        </div>
                        <div className="rounded-lg border p-4 bg-warning/5">
                          <p className="text-sm text-muted-foreground mb-1">Horas pós-laborais</p>
                          <p className="text-2xl font-bold text-warning">
                            {formatHours((hoursStats.monthlyHistory ?? []).find(m => isSameMonth(m.month, calendarMonth))?.after || 0)}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            Total 12 meses: {formatHours(hoursStats.totalAfter ?? 0)}
                          </p>
                        </div>
                      </div>

                      {isSameMonth(calendarMonth, new Date()) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="rounded-lg border p-4 bg-primary/5">
                            <p className="text-sm text-muted-foreground mb-1">Hoje</p>
                            <p className="text-2xl font-bold text-primary">
                              {formatHours(hoursStats.today)}
                            </p>
                          </div>
                          <div className="rounded-lg border p-4 bg-accent/5">
                            <p className="text-sm text-muted-foreground mb-1">Esta Semana</p>
                            <p className="text-2xl font-bold text-accent">
                              {formatHours(hoursStats.thisWeek)}
                            </p>
                          </div>
                        </div>
                      )}
                      <div className="rounded-lg border p-4 bg-muted/50">
                        <p className="text-sm text-muted-foreground mb-1">Total (últimos 12 meses)</p>
                        <p className="text-2xl font-bold">
                          {formatHours((hoursStats.monthlyHistory ?? []).reduce((s, m) => s + m.hours, 0))}
                        </p>
                      </div>
                    </TabsContent>
                    <TabsContent value="monthly" className="mt-4">
                      {(hoursStats.monthlyHistory ?? []).every(m => m.hours === 0) ? (
                        <p className="text-center text-muted-foreground py-8">
                          Nenhuma hora registada
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {(hoursStats.monthlyHistory ?? [])
                            .filter(m => m.hours > 0)
                            .map((m, idx) => (
                              <div
                                key={idx}
                                className="flex items-center justify-between rounded-lg border p-3"
                              >
                                <p className="font-medium text-sm capitalize">{m.label}</p>
                                <p className="text-lg font-bold text-primary">
                                  {formatHours(m.hours)}
                                </p>
                              </div>
                            ))}
                        </div>
                      )}
                    </TabsContent>
                    <TabsContent value="by-order" className="mt-4">
                      {Object.keys(hoursStats.byWorkOrder).length === 0 ? (
                        <p className="text-center text-muted-foreground py-8">
                          Nenhuma hora registada
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {Object.entries(hoursStats.byWorkOrder)
                            .sort(([, a], [, b]) => b.hours - a.hours)
                            .map(([woId, data]) => (
                              <div
                                key={woId}
                                className="flex items-center justify-between rounded-lg border p-3 cursor-pointer hover:bg-accent/50 transition-colors"
                                onClick={() => navigate(`/work-orders/${woId}`)}
                              >
                                <div className="flex-1">
                                  <p className="font-medium text-sm">{data.reference}</p>
                                  <p className="text-xs text-muted-foreground">{data.title}</p>
                                </div>
                                <div className="text-right">
                                  <p className="text-lg font-bold text-primary">
                                    {formatHours(data.hours)}
                                  </p>
                                </div>
                              </div>
                            ))}
                        </div>
                      )}
                    </TabsContent>
                  </Tabs>
                ) : null}
              </CardContent>
            </Card>

            {/* Calendar and Orders */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Calendário</CardTitle>
                </CardHeader>
                <CardContent className="flex justify-center">
                  <Calendar
                    mode="single"
                    selected={selectedDate}
                    onSelect={(date) => date && setSelectedDate(date)}
                    month={calendarMonth}
                    onMonthChange={setCalendarMonth}
                    locale={pt}
                    modifiers={{
                      hasOrders: (date) => hasOrdersOnDate(date),
                    }}
                    modifiersStyles={{
                      hasOrders: {
                        fontWeight: 'bold',
                        textDecoration: 'underline',
                      },
                    }}
                    className="rounded-md border pointer-events-auto"
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>
                    Ordens de Trabalho - {format(selectedDate, "dd 'de' MMMM 'de' yyyy", { locale: pt })}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {getOrdersForDate(selectedDate).length === 0 ? (
                    <p className="text-center text-muted-foreground py-8">
                      Nenhuma ordem de trabalho agendada para este dia
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {getOrdersForDate(selectedDate).map((order) => (
                        <div
                          key={order.id}
                          className="flex items-center justify-between rounded-lg border p-3 cursor-pointer hover:bg-accent/50 transition-colors"
                          onClick={() => navigate(`/work-orders/${order.id}`)}
                        >
                          <div className="flex-1">
                            <p className="font-medium text-sm">{order.reference}</p>
                            <p className="text-xs text-muted-foreground">{order.title}</p>
                            {order.scheduled_date && (
                              <p className="text-xs font-medium text-primary mt-1">
                                {format(new Date(order.scheduled_date), "HH:mm", { locale: pt })}
                              </p>
                            )}
                          </div>
                          <span className={`rounded-full px-2 py-1 text-xs font-medium ${getStatusColor(order.status)}`}>
                            {getStatusLabel(order.status)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>

      <EditEmployeeDialog
        employee={selectedEmployee}
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        onSuccess={fetchEmployees}
      />

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Eliminação</AlertDialogTitle>
            <AlertDialogDescription>
              Tem a certeza que deseja eliminar o funcionário{" "}
              <strong>{selectedEmployee?.name}</strong>? Esta ação não pode ser revertida e
              todos os dados associados serão eliminados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSelectedEmployee(null)}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}
