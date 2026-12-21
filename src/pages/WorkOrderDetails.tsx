import { serviceTypeLabel, workOrderServiceTypes } from "@/lib/serviceTypes";
import { checkBlockedTechs } from "@/lib/unavailability";
import { useBlockedLookup } from "@/hooks/useBlockedOn";
import { equipmentSpecsText } from "@/components/equipments/EquipmentFormFields";
import { formatDate, formatDateTime } from "@/lib/formatDate";
import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ContractDecisions } from "@/components/contracts/ContractDecisions";
import { DashboardLayout } from "@/components/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Calendar, User, Clock, FileText, Users, Plus, X, Wrench, Package, MapPin, Play, Pause, Circle } from "lucide-react";
import { entryRegime } from "@/lib/workRegime";
import { formatHoursDetailed } from "@/lib/formatHours";
import { fetchMissingMaterialIds } from "@/lib/missingMaterial";
import { daysOpenLabel, isOpenStatus } from "@/lib/daysOpenWorkOrder";
import { DaysOpenBadge } from "@/components/work-orders/DaysOpenBadge";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { WorkOrderAttachments } from "@/components/work-orders/WorkOrderAttachments";
import { MaintenanceReportsList } from "@/components/work-orders/MaintenanceReportsList";
import { EquipmentAttachments } from "@/components/equipments/EquipmentAttachments";
import { EquipmentHistory } from "@/components/equipments/EquipmentHistory";
import { FaultAssistant } from "@/components/equipments/FaultAssistant";
import { EquipmentKnowledge } from "@/components/equipments/EquipmentKnowledge";
import { ManageWorkOrderEquipmentsDialog } from "@/components/work-orders/ManageWorkOrderEquipmentsDialog";
import { WorkOrderMaterials } from "@/components/work-orders/WorkOrderMaterials";
import { EditTimeEntriesDialog } from "@/components/work-orders/EditTimeEntriesDialog";
import { CompleteWorkOrderDialog } from "@/components/work-orders/CompleteWorkOrderDialog";
import { CheckCircle } from "lucide-react";
import { WorkOrderBilling } from "@/components/work-orders/WorkOrderBilling";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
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
import { Badge } from "@/components/ui/badge";
import { getBusyEmployeeIds, getSlot, getSlotLabel, MAX_PER_SLOT } from "@/lib/employeeAvailability";

interface WorkOrderDetails {
  id: string;
  reference: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  scheduled_date: string | null;
  created_at: string;
  total_hours: number;
  notes: string;
  address: string | null;
  profiles: {
    name: string;
    email: string;
    company_name?: string;
    phone?: string;
  };
}

interface Employee {
  id: string;
  name: string;
  email: string;
}

interface Assignment {
  id: string;
  user_id: string;
  assigned_at: string;
  profiles: {
    name: string;
  };
}

interface EmployeeHours {
  user_id: string;
  name: string;
  hours: number;
  laborHours: number;
  afterHours: number;
  status: "active" | "paused" | "new" | "completed";
}

interface Equipment {
  id: string;
  name: string;
  model: string | null;
  brand?: string | null;
  manufacture_year?: number | null;
  voltage?: string | null;
  power?: string | null;
  refrigerant?: string | null;
  refrigerant_charge_kg?: number | null;
  serial_number: string | null;
  location: string | null;
}

export default function WorkOrderDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, roles } = useAuth();
  const [workOrder, setWorkOrder] = useState<WorkOrderDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [missingMaterial, setMissingMaterial] = useState(false);
  const { toast } = useToast();
  const isManager = roles.includes("manager");

  const [hasPrevious, setHasPrevious] = useState(false);
  useEffect(() => {
    fetchMissingMaterialIds().then((ids) => setMissingMaterial(id ? ids.has(id) : false));
    if (id) supabase.from("work_order_previous_assignments").select("id", { count: "exact", head: true }).eq("work_order_id", id)
      .then(({ count }) => setHasPrevious((count || 0) > 0));
  }, [id]);

  const reassignPrevious = async () => {
    if (!id) return;
    const { error } = await supabase.rpc("reassign_previous_technicians", { _wo: id });
    if (error) { toast({ title: "Erro", description: "Não foi possível reatribuir.", variant: "destructive" }); return; }
    toast({ title: "Técnicos reatribuídos" });
    setHasPrevious(false);
    window.location.reload();
  };
  
  const toggleMissingMaterial = async () => {
    if (!id) return;
    let note: string | null = null;
    if (!missingMaterial) {
      note = window.prompt("Que material está em falta?")?.trim() || "";
      if (!note) return;
    } else if (!window.confirm("Retirar a marca «Sem material» desta OT?")) return;
    const { error } = await supabase.rpc("set_missing_material", { _wo: id, _note: note });
    if (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); return; }
    setMissingMaterial(!missingMaterial);
    toast({ title: note ? "OT marcada como sem material" : "Marca «Sem material» retirada" });
  };

  // Manager only states
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmployee, setSelectedEmployee] = useState<string>("");
  const [busyEmployeeIds, setBusyEmployeeIds] = useState<Set<string>>(new Set());
  const { blockedOn, labelFor, data: unavailabilities } = useBlockedLookup();
  const [overbookingConfirm, setOverbookingConfirm] = useState<{ employeeId: string; employeeName: string } | null>(null);
  
  // Equipment states
  const [equipments, setEquipments] = useState<Equipment[]>([]);
  const [manageEqOpen, setManageEqOpen] = useState(false);
  
  // Individual hours per employee
  const [employeeHours, setEmployeeHours] = useState<EmployeeHours[]>([]);
  const [manageHoursOpen, setManageHoursOpen] = useState(false);
  // OT fechada: todos os técnicos aparecem «Terminado» (evita «Pausado» se as horas carregarem depois)
  const isWoClosed = !!workOrder && ["completed", "invoiced", "cancelled", "awaiting_purchase_order"].includes(workOrder.status);
  const displayedEmployeeHours = isWoClosed
    ? employeeHours.map((e) => ({ ...e, status: "completed" as const }))
    : employeeHours;
  const [completeOpen, setCompleteOpen] = useState(false);
  const canComplete =
    (isManager || roles.includes("employee")) &&
    !!workOrder &&
    !["completed", "invoiced", "cancelled"].includes(workOrder.status);

  useEffect(() => {
    fetchWorkOrderDetails();
    fetchEquipments();
    fetchEmployeeHours();
    if (isManager) {
      fetchAssignments();
      fetchEmployees();
    }
  }, [id, isManager]);

  // Recompute busy employees whenever the WO date or employees list changes
  useEffect(() => {
    const loadBusy = async () => {
      if (!isManager || !workOrder?.scheduled_date || employees.length === 0) {
        setBusyEmployeeIds(new Set());
        return;
      }
      const ids = await getBusyEmployeeIds(
        new Date(workOrder.scheduled_date),
        employees.map((e) => e.id),
        workOrder.id
      );
      setBusyEmployeeIds(ids);
    };
    loadBusy();
  }, [workOrder?.scheduled_date, workOrder?.id, employees, isManager, assignments.length]);

  // Quando a OT está fechada, todos os técnicos passam a "Terminado"
  useEffect(() => {
    if (!workOrder) return;
    if (!["completed", "invoiced", "cancelled"].includes(workOrder.status)) return;
    setEmployeeHours(prev => prev.map(emp => ({ ...emp, status: "completed" as const })));
  }, [workOrder?.status]);

  // Corrigir nomes "N/A" após a lista de funcionários carregar (evita problema de RLS em profiles)
  useEffect(() => {
    if (employees.length === 0) return;
    setEmployeeHours(prev => prev.map(emp => {
      if (emp.name !== "N/A") return emp;
      const found = employees.find(e => e.id === emp.user_id);
      return found ? { ...emp, name: found.name } : emp;
    }));
  }, [employees]);

  const fetchEmployeeHours = async () => {
    // Get all time entries for this work order
    const { data: timeEntries, error } = await supabase
      .from("time_entries")
      .select(`
        user_id,
        duration_hours,
        end_time,
        start_time,
        work_regime,
        profiles!time_entries_user_id_fkey (
          name
        )
      `)
      .eq("work_order_id", id);

    if (error) {
      console.error("Error fetching employee hours:", error);
      return;
    }

    // Get all assigned employees
    const { data: assignments } = await supabase
      .from("work_order_assignments")
      .select(`
        user_id,
        tecnico_status,
        profiles!work_order_assignments_user_id_fkey (name)
      `)
      .eq("work_order_id", id);

    // Nomes (e técnicos atribuídos) via RPC só-nome: clientes não podem ler
    // work_order_assignments nem profiles de técnicos diretamente.
    const { data: people } = await supabase.rpc("work_order_people_names", { _wo_ids: [id] });
    const peopleNames = new Map<string, string>();
    (people || []).forEach((p: any) => { if (p.name) peopleNames.set(p.user_id, p.name); });

    if (timeEntries || assignments || people) {
      // Group hours by employee and determine status
      const employeeMap = new Map<string, { name: string; hours: number; labor: number; after: number; hasActiveSession: boolean; hasWorked: boolean; tecnicoStatus: string }>();

      // Initialize with all assigned employees
      assignments?.forEach((assignment: any) => {
        if (!employeeMap.has(assignment.user_id)) {
          employeeMap.set(assignment.user_id, {
            name: assignment.profiles?.name || "N/A",
            hours: 0,
            labor: 0,
            after: 0,
            hasActiveSession: false,
            hasWorked: false,
            tecnicoStatus: assignment.tecnico_status || "novo",
          });
        }
      });

      // Técnicos atribuídos que não vêm na consulta direta (ex.: cliente)
      (people || []).forEach((p: any) => {
        if (!p.assigned || employeeMap.has(p.user_id)) return;
        employeeMap.set(p.user_id, {
          name: p.name || "Técnico",
          hours: 0,
          labor: 0,
          after: 0,
          hasActiveSession: false,
          hasWorked: false,
          tecnicoStatus: "novo",
        });
      });

      // Process time entries
      timeEntries?.forEach((entry: any) => {
        const userId = entry.user_id;
        const hours = entry.duration_hours || 0;
        const isActive = entry.end_time === null;

        if (!employeeMap.has(userId)) {
          employeeMap.set(userId, {
            name: entry.profiles?.name || "N/A",
            hours: 0,
            labor: 0,
            after: 0,
            hasActiveSession: false,
            hasWorked: false,
            tecnicoStatus: "novo",
          });
        }

        const existing = employeeMap.get(userId)!;
        existing.hours += hours;
        if (entryRegime(entry) === "labor") existing.labor += hours;
        else existing.after += hours;
        existing.hasWorked = true;
        if (isActive) {
          existing.hasActiveSession = true;
        }
      });

      const employeeHoursList: EmployeeHours[] = Array.from(employeeMap.entries()).map(
        ([user_id, data]) => ({
          user_id,
          name: data.name !== "N/A" ? data.name : peopleNames.get(user_id) || "Técnico",
          hours: data.hours,
          laborHours: data.labor,
          afterHours: data.after,
          status: data.tecnicoStatus === "concluido"
            ? "completed"
            : data.hasActiveSession
            ? "active"
            : data.hasWorked
            ? "paused"
            : "new",
        })
      );

      setEmployeeHours(employeeHoursList);
    }
  };

  const fetchWorkOrderDetails = async () => {
    const { data, error } = await supabase
      .from("work_orders")
      .select(`
        *,
        profiles!work_orders_client_id_fkey (
          name,
          company_name,
          phone
        ),
        client_locations ( name, address )
      `)
      .eq("id", id)
      .single();

    setLoading(false);

    if (error) {
      toast({
        title: "Erro",
        description: !isManager && error.code === "PGRST116"
          ? "Esta OT já foi concluída e já não está disponível"
          : "Erro ao carregar detalhes da ordem de trabalho",
        variant: "destructive",
      });
      navigate("/work-orders");
    } else if (data) {
      setWorkOrder(data as any);
    }
  };

  const fetchAssignments = async () => {
    const { data } = await supabase
      .from("work_order_assignments")
      .select(`
        id,
        user_id,
        assigned_at,
        profiles!work_order_assignments_user_id_fkey (
          name
        )
      `)
      .eq("work_order_id", id);

    if (data) {
      setAssignments(data as any);
    }
  };

  const fetchEmployees = async () => {
    try {
      const { data, error } = await supabase.functions.invoke('list-users', {
        body: { role: 'employee' },
      });

      if (error) {
        console.error('Error fetching employees:', error);
        return;
      }

      if (data?.users) {
        setEmployees(data.users.map((user: any) => ({
          id: user.id,
          name: user.name,
          email: user.email,
        })));
      }
    } catch (error) {
      console.error('Error fetching employees:', error);
    }
  };

  const fetchEquipments = async () => {
    const { data, error } = await supabase
      .from("work_order_equipments")
      .select(`
        equipment_id,
        equipments (
          id,
          name,
          model,
          brand,
          manufacture_year,
          serial_number,
          location,
          voltage,
          power,
          refrigerant,
          refrigerant_charge_kg
        )
      `)
      .eq("work_order_id", id);

    if (error) {
      console.error("Error fetching equipments:", error);
      return;
    }

    if (data) {
      const equipmentsList = data
        .map((item: any) => item.equipments)
        .filter(Boolean);
      setEquipments(equipmentsList);
    }
  };

  const handleAssignEmployee = async () => {
    if (!selectedEmployee) {
      toast({
        title: "Erro",
        description: "Selecione um funcionário",
        variant: "destructive",
      });
      return;
    }

    // Check if already assigned
    if (assignments.some(a => a.user_id === selectedEmployee)) {
      toast({
        title: "Aviso",
        description: "Este funcionário já está atribuído",
        variant: "destructive",
      });
      return;
    }

    const blockedMsg = await checkBlockedTechs(workOrder?.scheduled_date, [selectedEmployee], (id) => employees.find((e) => e.id === id)?.name);
    if (blockedMsg) {
      toast({ title: "Técnico bloqueado", description: blockedMsg, variant: "destructive" });
      return;
    }

    // Check overbooking (±1h around scheduled_date)
    if (workOrder?.scheduled_date && busyEmployeeIds.has(selectedEmployee)) {
      const emp = employees.find((e) => e.id === selectedEmployee);
      setOverbookingConfirm({ employeeId: selectedEmployee, employeeName: emp?.name || "Funcionário" });
      return;
    }

    await performAssignment(selectedEmployee);
  };

  const performAssignment = async (employeeId: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase
      .from("work_order_assignments")
      .insert({
        work_order_id: id,
        user_id: employeeId,
        assigned_by: user.id,
      });

    if (error) {
      toast({
        title: "Erro",
        description: "Erro ao atribuir funcionário",
        variant: "destructive",
      });
    } else {
      // Create notification for assigned employee
      await supabase
        .from("notifications")
        .insert({
          user_id: employeeId,
          work_order_id: id,
          type: "work_order_assigned",
          channel: "email",
          payload: JSON.stringify({
            message: `Foi atribuído à ordem de trabalho ${workOrder?.reference}`,
            work_order_reference: workOrder?.reference,
            work_order_title: workOrder?.title,
          }),
          status: "queued",
        });

      // Get employee details for email
      const { data: employeeData } = await supabase
        .from("profiles")
        .select("name, id")
        .eq("id", employeeId)
        .single();

      // Send email notification
      if (employeeData) {
        supabase.functions.invoke("send-notification-email", {
          body: {
            type: "work_order_assigned",
            userId: employeeId,
            data: {
              recipientName: employeeData.name,
              workOrderReference: workOrder?.reference || "",
              workOrderTitle: workOrder?.title || "",
              clientName: workOrder?.profiles?.name || "N/A",
            },
          },
        });
      }

      toast({
        title: "Sucesso",
        description: "Funcionário atribuído com sucesso",
      });
      setSelectedEmployee("");
      fetchAssignments();
    }
  };

  const handleRemoveAssignment = async (assignmentId: string) => {
    // Get assignment details before deleting
    const { data: assignmentData } = await supabase
      .from("work_order_assignments")
      .select("user_id, profiles!work_order_assignments_user_id_fkey(name)")
      .eq("id", assignmentId)
      .single();

    const { error } = await supabase
      .from("work_order_assignments")
      .delete()
      .eq("id", assignmentId);

    if (error) {
      toast({
        title: "Erro",
        description: "Erro ao remover atribuição",
        variant: "destructive",
      });
    } else {
      // Notify removed employee
      if (assignmentData) {
        await supabase.from("notifications").insert({
          user_id: assignmentData.user_id,
          work_order_id: id,
          type: "work_order_assignment_removed",
          channel: "email",
          payload: JSON.stringify({
            reference: workOrder?.reference,
            message: `Foi removido da ordem de trabalho ${workOrder?.reference}`,
          }),
        });

        const employeeProfile = assignmentData.profiles as any;
        if (employeeProfile) {
          supabase.functions.invoke("send-notification-email", {
            body: {
              type: "work_order_assignment_removed",
              userId: assignmentData.user_id,
              data: {
                recipientName: employeeProfile.name,
                workOrderReference: workOrder?.reference || "",
                workOrderTitle: workOrder?.title || "",
              },
            },
          });
        }
      }

      toast({
        title: "Sucesso",
        description: "Atribuição removida com sucesso",
      });
      fetchAssignments();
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
      case "approved":
        return "bg-accent/15 text-accent";
      case "in_progress":
        return "bg-primary/10 text-primary";
      case "completed":
        return "bg-accent/10 text-accent";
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
      case "approved":
        return "Aprovada";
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

  if (loading) {
    return (
      <DashboardLayout title="Detalhes da Ordem">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      </DashboardLayout>
    );
  }

  if (!workOrder) {
    return (
      <DashboardLayout title="Detalhes da Ordem">
        <div className="flex min-h-[300px] flex-col items-center justify-center gap-4 text-center">
          <p className="text-muted-foreground">Esta OT está fechada e já não está disponível.</p>
          <Button variant="outline" onClick={() => navigate(-1)}>Voltar</Button>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="Detalhes da Ordem">
      <div className="space-y-6">
        {isManager && id && <ContractDecisions key={workOrder?.status} workOrderId={id} />}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" onClick={() => navigate("/work-orders")}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Voltar
          </Button>
          {canComplete && (
            <Button onClick={() => setCompleteOpen(true)}>
              <CheckCircle className="mr-2 h-4 w-4" />
              Concluir OT
            </Button>
          )}
        </div>


        <Card>
          <CardHeader>
            <div className="flex items-start justify-between">
              <div>
                <CardTitle className="text-2xl">{workOrder.reference}</CardTitle>
                <p className="text-muted-foreground mt-1">{workOrder.title}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-sm font-medium ${getStatusColor(
                    workOrder.status
                  )}`}
                >
                  {getStatusLabel(workOrder.status)}
                </span>
                <DaysOpenBadge createdAt={workOrder.created_at} status={workOrder.status} size="lg" />
                {missingMaterial && (
                  <span className="rounded-full px-3 py-1 text-sm font-medium bg-destructive/10 text-destructive border border-destructive/30">
                    Sem material
                  </span>
                )}
                {isManager && !["completed", "invoiced", "cancelled"].includes(workOrder.status) && (
                  <Button size="sm" variant="outline" onClick={toggleMissingMaterial}>
                    {missingMaterial ? "Retirar «Sem material»" : "Marcar sem material"}
                  </Button>
                )}
                {isManager && hasPrevious && (
                  <Button size="sm" variant="outline" onClick={reassignPrevious}>
                    Reatribuir técnicos anteriores
                  </Button>
                )}
                <span
                  className={`rounded-full px-3 py-1 text-sm font-medium ${getPriorityColor(
                    workOrder.priority
                  )}`}
                >
                  {getPriorityLabel(workOrder.priority)}
                </span>
                {workOrderServiceTypes(workOrder as any).map((t) => (
                  <span key={t} className="rounded-full border px-3 py-1 text-sm font-medium bg-muted">
                    {serviceTypeLabel(t)}
                  </span>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Client Info Card - Highlighted */}
            <Card className="bg-muted/50 border-primary/20">
              <CardContent className="pt-6">
                <div className="flex items-start gap-3">
                  <User className="h-5 w-5 text-primary mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-primary">Cliente</p>
                    <p className="text-lg font-semibold">{workOrder.profiles?.name || 'N/A'}</p>
                    {workOrder.profiles?.company_name && (
                      <p className="text-sm text-muted-foreground mt-1">
                        Empresa: {workOrder.profiles.company_name}
                      </p>
                    )}
                    {workOrder.profiles?.phone && (
                      <p className="text-sm text-muted-foreground">
                        Tel: {workOrder.profiles.phone}
                      </p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Address / Location Card */}
            {((workOrder as any).client_locations?.name || workOrder.address) && (
              <Card className="bg-muted/50 border-accent/20">
                <CardContent className="pt-6">
                  <div className="flex items-start gap-3">
                    <MapPin className="h-5 w-5 text-accent mt-0.5" />
                    <div className="flex-1">
                      {(workOrder as any).client_locations?.name && (
                        <p className="text-sm font-semibold text-accent">{(workOrder as any).client_locations.name}</p>
                      )}
                      <p className="text-sm font-medium text-accent">{(workOrder as any).client_locations?.name ? "Morada" : "Morada do Local"}</p>
                      {workOrder.address && <p className="text-base mt-1">{workOrder.address}</p>}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-4">

                <div className="flex items-start gap-3">
                  <Calendar className="h-5 w-5 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-sm font-medium">Data Criada</p>
                    <p className="text-sm text-muted-foreground">
                      {formatDateTime(workOrder.created_at)}
                      {isOpenStatus(workOrder.status) && ` (${daysOpenLabel(workOrder.created_at).toLowerCase()})`}
                    </p>
                  </div>
                </div>

                {workOrder.scheduled_date && (
                  <div className="flex items-start gap-3">
                    <Calendar className="h-5 w-5 text-muted-foreground mt-0.5" />
                    <div>
                      <p className="text-sm font-medium">Data Agendada</p>
                      <p className="text-sm text-muted-foreground">
                        {formatDateTime(workOrder.scheduled_date)}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <Clock className="h-5 w-5 text-muted-foreground mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm font-medium">Total de Horas</p>
                    <p className="text-lg font-semibold text-primary">
                      {formatHoursDetailed(workOrder.total_hours)}
                    </p>
                    
                    {employeeHours.length > 0 && (
                      <div className="mt-3 space-y-2 border-t pt-3">
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                          Horas por Funcionário
                        </p>
                        {displayedEmployeeHours.map((emp) => (
                          <div
                            key={emp.user_id}
                            className="flex items-center justify-between text-sm"
                          >
                            <div className="flex items-center gap-2">
                              {emp.status === "active" && (
                                <Play className="h-3 w-3 text-primary animate-pulse" />
                              )}
                              {emp.status === "paused" && (
                                <Pause className="h-3 w-3 text-warning" />
                              )}
                              {emp.status === "new" && (
                                <Circle className="h-3 w-3 text-muted-foreground" />
                              )}
                              {emp.status === "completed" && (
                                <CheckCircle className="h-3 w-3 text-success" />
                              )}
                              <span className="text-muted-foreground">{emp.name}</span>
                              <span className={`text-xs px-1.5 py-0.5 rounded ${
                                emp.status === "active"
                                  ? "bg-primary/10 text-primary"
                                  : emp.status === "paused"
                                  ? "bg-warning/10 text-warning"
                                  : emp.status === "completed"
                                  ? "bg-success/10 text-success"
                                  : "bg-muted text-muted-foreground"
                              }`}>
                                {emp.status === "active" ? "Ativo" : emp.status === "paused" ? "Pausado" : emp.status === "completed" ? "Terminado" : "Novo"}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="font-medium">{formatHoursDetailed(emp.hours)}</span>
                              <div className="flex justify-end gap-1 mt-0.5">
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-success/10 text-success">
                                  Lab: {formatHoursDetailed(emp.laborHours)}
                                </span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-warning/10 text-warning">
                                  Pós: {formatHoursDetailed(emp.afterHours)}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {isManager && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-3"
                        onClick={() => setManageHoursOpen(true)}
                      >
                        <Clock className="h-3.5 w-3.5 mr-1" />
                        Gerir Horas (todos os técnicos)
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {workOrder.description && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-muted-foreground" />
                  <p className="text-sm font-medium">Descrição</p>
                </div>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                  {workOrder.description}
                </p>
              </div>
            )}

            {workOrder.notes && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-muted-foreground" />
                  <p className="text-sm font-medium">Notas</p>
                </div>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                  {workOrder.notes}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {isManager && id && workOrder && <WorkOrderBilling workOrderId={id} serviceTypes={workOrderServiceTypes(workOrder as any)} refreshKey={workOrder.total_hours} />}

        {isManager && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Funcionários Atribuídos
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Select value={selectedEmployee} onValueChange={setSelectedEmployee}>
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="Selecionar funcionário" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover z-50">
                    {employees.map((employee) => {
                      const busy = busyEmployeeIds.has(employee.id);
                      const blockedTxt = labelFor(employee.id, workOrder?.scheduled_date);
                      return (
                        <SelectItem key={employee.id} value={employee.id} disabled={!!blockedTxt}>
                          <span className="flex items-center gap-2">
                            {employee.name}
                            {blockedTxt ? (
                              <Badge variant="outline" className="text-[10px] py-0 h-4 text-destructive border-destructive/40">{blockedTxt}</Badge>
                            ) : busy ? (
                              <Badge variant="destructive" className="text-[10px] py-0 h-4">Ocupado</Badge>
                            ) : workOrder?.scheduled_date ? (
                              <Badge variant="secondary" className="text-[10px] py-0 h-4">Disponível</Badge>
                            ) : null}
                          </span>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
                <Button onClick={handleAssignEmployee}>
                  <Plus className="h-4 w-4 mr-1" />
                  Atribuir
                </Button>
              </div>
              {workOrder?.scheduled_date && employees.length > 0 && busyEmployeeIds.size === employees.length && (() => {
                const slot = getSlot(new Date(workOrder.scheduled_date));
                return (
                  <p className="text-xs text-destructive">
                    Todos os funcionários já têm uma OT no slot das {slot !== null ? getSlotLabel(slot) : "—"}. Pode confirmar overbooking ou alterar o horário.
                  </p>
                );
              })()}

              {assignments.length === 0 ? (
                <p className="text-center text-muted-foreground py-4">
                  Nenhum funcionário atribuído
                </p>
              ) : (
                <div className="space-y-2">
                  {assignments.map((assignment) => (
                    <div
                      key={assignment.id}
                      className="flex items-center justify-between rounded-lg border p-3"
                    >
                      <div>
                        <p className="font-medium text-sm">{assignment.profiles?.name || employees.find(e => e.id === assignment.user_id)?.name || 'N/A'}</p>
                        <p className="text-xs text-muted-foreground">
                          Atribuído em: {formatDateTime(assignment.assigned_at)}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleRemoveAssignment(assignment.id)}
                      >
                        <X className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {(equipments.length > 0 || isManager || roles.includes("employee")) && (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Package className="h-5 w-5" />
                  Equipamentos Associados ({equipments.length})
                </CardTitle>
                {(isManager || roles.includes("employee")) && (
                  <Button size="sm" variant="outline" onClick={() => setManageEqOpen(true)}>
                    <Plus className="h-4 w-4 mr-1" />
                    {isManager ? "Gerir equipamentos" : "Adicionar equipamento"}
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <ManageWorkOrderEquipmentsDialog
                open={manageEqOpen}
                onOpenChange={setManageEqOpen}
                workOrderId={id!}
                canRemove={isManager}
                onSaved={fetchEquipments}
              />
              {equipments.length === 0 && <p className="text-sm text-muted-foreground">Nenhum equipamento associado.</p>}
              <Accordion type="single" collapsible className="w-full">
                {equipments.map((equipment) => (
                  <AccordionItem key={equipment.id} value={equipment.id}>
                    <AccordionTrigger className="hover:no-underline">
                      <div className="flex items-center gap-2">
                        <Wrench className="h-4 w-4" />
                        <div className="text-left">
                          <p className="font-medium">{equipment.name}</p>
                          {(equipment.model || equipment.manufacture_year || equipment.serial_number) && (
                            <p className="text-xs text-muted-foreground">
                              {equipment.model && `Modelo: ${equipment.model}`}
                              {equipment.model && equipment.manufacture_year && " | "}
                              {equipment.manufacture_year && `Ano: ${equipment.manufacture_year}`}
                              {(equipment.model || equipment.manufacture_year) && equipment.serial_number && " | "}
                              {equipment.serial_number && `S/N: ${equipment.serial_number}`}
                            </p>
                          )}
                          {equipmentSpecsText(equipment) && (
                            <p className="text-xs text-muted-foreground">
                              {[equipment.voltage && `Tensão: ${equipment.voltage}`, equipment.power && `Potência: ${equipment.power}`, equipment.refrigerant && `Refrigerante: ${equipment.refrigerant}`, equipment.refrigerant_charge_kg != null && `Carga: ${String(equipment.refrigerant_charge_kg).replace(".", ",")} kg`].filter(Boolean).join(" | ")}
                            </p>
                          )}
                          {equipment.location && (
                            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                              <MapPin className="h-3 w-3" />
                              {equipment.location}
                            </p>
                          )}
                        </div>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="mb-3"><EquipmentKnowledge brand={equipment.brand} model={equipment.model} name={equipment.name} /></div>
                      {(isManager || roles.includes("employee")) && <div className="mb-3 space-y-3"><FaultAssistant equipmentId={equipment.id} /></div>}
                      <EquipmentAttachments
                        equipmentId={equipment.id}
                        currentUserId={user?.id || ""}
                        canEdit={roles.includes("manager") || roles.includes("employee")}
                      />
                    </AccordionContent>
                    {(isManager || roles.includes("employee")) && (
                      <div className="pb-3">
                        <EquipmentHistory equipmentId={equipment.id} defaultOpen previewLimit={5} excludeWorkOrderId={id} />
                      </div>
                    )}
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>
        )}

        <WorkOrderMaterials
          workOrderId={id!}
          canEdit={roles.includes("manager") || roles.includes("employee")}
          currentUserId={user?.id}
          isManager={isManager}
        />

        <MaintenanceReportsList
          workOrderId={id!}
          canEdit={roles.includes("manager") || roles.includes("employee")}
        />

        <WorkOrderAttachments
          workOrderId={id!} 
          isManager={isManager}
          currentUserId={user?.id}
        />
      </div>

      {isManager && workOrder && (
        <EditTimeEntriesDialog
          open={manageHoursOpen}
          onOpenChange={setManageHoursOpen}
          workOrderId={id!}
          workOrderReference={workOrder.reference || ""}
          onUpdate={() => {
            fetchWorkOrderDetails();
            fetchEmployeeHours();
          }}
          allUsers
        />
      )}

      {workOrder && (
        <CompleteWorkOrderDialog
          open={completeOpen}
          onOpenChange={setCompleteOpen}
          workOrderId={id!}
          workOrderReference={workOrder.reference || ""}
          onComplete={() => {
            setCompleteOpen(false);
            if (!isManager) {
              toast({ title: "OT concluída com sucesso" });
              navigate("/work-orders");
              return;
            }
            fetchWorkOrderDetails();
            fetchEmployeeHours();
          }}
        />
      )}



      <AlertDialog
        open={overbookingConfirm !== null}
        onOpenChange={(o) => !o && setOverbookingConfirm(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar overbooking</AlertDialogTitle>
            <AlertDialogDescription>
              {overbookingConfirm?.employeeName} já tem {MAX_PER_SLOT} OT no
              mesmo slot horário deste dia. Deseja atribuir mesmo assim
              (overbooking) ou cancelar para escolher outro funcionário/horário?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (overbookingConfirm) {
                  await performAssignment(overbookingConfirm.employeeId);
                  setOverbookingConfirm(null);
                }
              }}
            >
              Confirmar overbooking
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}
