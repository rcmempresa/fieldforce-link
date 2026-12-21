import { ServiceTypesPicker } from "@/components/work-orders/ServiceTypesPicker";
import { legacyServiceType } from "@/lib/serviceTypes";
import { checkBlockedTechs } from "@/lib/unavailability";
import { useBlockedLookup } from "@/hooks/useBlockedOn";
import { UnavailabilityWarning } from "@/components/employees/UnavailabilityWarning";
import { useState, useEffect } from "react";
import { uploadWorkOrderAttachments } from "@/lib/uploadWorkOrderAttachments";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { EquipmentPicker, EQUIPMENT_SELECT, type PickerEquipment } from "@/components/equipments/EquipmentPicker";
import { buildEquipmentTitle, type UnitPart } from "@/lib/equipmentLabel";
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
import {
  getBusyEmployeeIds,
  getSlot,
  getSlotLabel,
  MAX_PER_SLOT,
} from "@/lib/employeeAvailability";
import { SlotDateTimePicker } from "./SlotDateTimePicker";
import { LocationSelect } from "./LocationSelect";
import { fetchClientLocations, type ClientLocation } from "@/lib/locations";

interface CreateWorkOrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

interface Client {
  id: string;
  name: string;
}

interface EmployeeOption {
  id: string;
  name: string;
}

export function CreateWorkOrderDialog({
  open,
  onOpenChange,
  onSuccess,
}: CreateWorkOrderDialogProps) {
  const [clients, setClients] = useState<Client[]>([]);
  const [equipments, setEquipments] = useState<PickerEquipment[]>([]);
  const [equipmentParts, setEquipmentParts] = useState<Record<string, UnitPart>>({});
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [busyEmployeeIds, setBusyEmployeeIds] = useState<Set<string>>(new Set());
  const { blockedOn, labelFor, data: unavailabilities } = useBlockedLookup();
  const [overbookingConfirm, setOverbookingConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [clientLocations, setClientLocations] = useState<ClientLocation[]>([]);
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    client_id: "",
    location_id: "",
    equipment_ids: [] as string[],
    employee_ids: [] as string[],
    service_types: [] as string[],
    priority: "medium",
    scheduled_date: "",
    address: "",
  });
  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      fetchClients();
      fetchEmployees();
    }
  }, [open]);

  useEffect(() => {
    if (formData.client_id) {
      fetchEquipments(formData.client_id);
      fetchClientLocations(formData.client_id).then(setClientLocations);
    } else {
      setEquipments([]);
      setClientLocations([]);
      setFormData(prev => ({ ...prev, equipment_ids: [], location_id: "" }));
    }
    setEquipmentParts({});
  }, [formData.client_id]);

  // Recompute busy employees when scheduled_date changes
  useEffect(() => {
    const loadBusy = async () => {
      if (!formData.scheduled_date || employees.length === 0) {
        setBusyEmployeeIds(new Set());
        return;
      }
      const ids = await getBusyEmployeeIds(
        new Date(formData.scheduled_date),
        employees.map((e) => e.id)
      );
      setBusyEmployeeIds(ids);
    };
    loadBusy();
  }, [formData.scheduled_date, employees]);

  const fetchEmployees = async () => {
    try {
      const { data, error } = await supabase.functions.invoke("list-users", {
        body: { role: "employee" },
      });
      if (error) return;
      if (data?.users) {
        setEmployees(
          data.users.map((u: any) => ({ id: u.id, name: u.name }))
        );
      }
    } catch (e) {
      console.error("Error fetching employees:", e);
    }
  };

  const toggleEmployee = (employeeId: string) => {
    setFormData((prev) => ({
      ...prev,
      employee_ids: prev.employee_ids.includes(employeeId)
        ? prev.employee_ids.filter((id) => id !== employeeId)
        : [...prev.employee_ids, employeeId],
    }));
  };

  const fetchClients = async () => {
    try {
      // Check if user has manager role
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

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
        body: { role: 'client' },
      });

      if (error) {
        console.error('Error fetching clients:', error);
        toast({
          title: "Erro",
          description: "Não foi possível carregar os clientes",
          variant: "destructive",
        });
        return;
      }

      if (data?.users) {
        const clientList = data.users.map((user: any) => ({
          id: user.id,
          name: user.name,
        }));
        setClients(clientList);
      }
    } catch (error) {
      console.error('Error fetching clients:', error);
    }
  };

  const fetchEquipments = async (clientId: string) => {
    const { data } = await supabase
      .from("equipments")
      .select(EQUIPMENT_SELECT)
      .eq("client_id", clientId)
      .order("name");

    if (data) {
      setEquipments(data as PickerEquipment[]);
    }
  };

  const toggleEquipment = (equipmentId: string) => {
    setFormData(prev => ({
      ...prev,
      equipment_ids: prev.equipment_ids.includes(equipmentId)
        ? prev.equipment_ids.filter(id => id !== equipmentId)
        : [...prev.equipment_ids, equipmentId]
    }));
  };

  const generatedTitle = buildEquipmentTitle(
    formData.equipment_ids
      .map((id) => equipments.find((e) => e.id === id))
      .filter(Boolean)
      .map((eq) => ({ eq: eq!, part: equipmentParts[eq!.id] || "both" })),
    formData.title,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.service_types.length === 0) {
      toast({ title: "Escolha pelo menos um tipo de serviço", variant: "destructive" });
      return;
    }

    if (!generatedTitle.trim()) {
      toast({ title: "Falta o equipamento", description: "Selecione um equipamento ou indique o assunto.", variant: "destructive" });
      return;
    }

    const blockedMsg = await checkBlockedTechs(formData.scheduled_date, formData.employee_ids, (id) => employees.find((e) => e.id === id)?.name);
    if (blockedMsg) {
      toast({ title: "Técnico bloqueado", description: blockedMsg, variant: "destructive" });
      return;
    }

    // Overbooking check before creating
    if (
      formData.scheduled_date &&
      formData.employee_ids.some((id) => busyEmployeeIds.has(id))
    ) {
      setOverbookingConfirm(true);
      return;
    }

    await submitWorkOrder();
  };

  const submitWorkOrder = async () => {
    setLoading(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      toast({ title: "Sessão expirada", description: "Entre novamente e repita.", variant: "destructive" });
      return;
    }

    // Create work order
    const { data: workOrder, error: workOrderError } = await supabase
      .from("work_orders")
      .insert({
        title: generatedTitle,
        description: formData.description,
        client_id: formData.client_id,
        location_id: formData.location_id || null,
        service_type: legacyServiceType(formData.service_types),
        service_types: formData.service_types,
        priority: formData.priority as "low" | "medium" | "high",
        scheduled_date: formData.scheduled_date || null,
        address: formData.address || null,
        created_by: user.id,
        status: "pending" as const,
      } as any)
      .select()
      .single();

    if (workOrderError) {
      setLoading(false);
      console.error("Error creating work order:", workOrderError);
      toast({
        title: "Erro ao criar ordem de trabalho",
        description: workOrderError.message || "Erro desconhecido",
        variant: "destructive",
      });
      return;
    }

    // Link equipments to work order
    if (formData.equipment_ids.length > 0) {
      const equipmentLinks = formData.equipment_ids.map(equipmentId => ({
        work_order_id: workOrder.id,
        equipment_id: equipmentId,
        unit_part: equipments.find((e) => e.id === equipmentId)?.equipment_type === "ac" ? (equipmentParts[equipmentId] || "both") : "both",
      }));

      const { error: equipmentError } = await supabase
        .from("work_order_equipments")
        .insert(equipmentLinks);

      if (equipmentError) {
        console.error("Error linking equipments:", equipmentError);
      }
    }

    // Link employees (assignments) to work order
    if (formData.employee_ids.length > 0) {
      const assignmentLinks = formData.employee_ids.map((employeeId) => ({
        work_order_id: workOrder.id,
        user_id: employeeId,
        assigned_by: user.id,
      }));
      const { error: assignmentError } = await supabase
        .from("work_order_assignments")
        .insert(assignmentLinks);
      if (assignmentError) {
        console.error("Error assigning employees:", assignmentError);
      }
    }

    // Get client name for notifications
    const { data: clientProfile } = await supabase
      .from("profiles")
      .select("name")
      .eq("id", formData.client_id)
      .single();

    // Notify client
    await supabase.from("notifications").insert({
      user_id: formData.client_id,
      work_order_id: workOrder.id,
      type: "work_order_created",
      channel: "email",
      payload: JSON.stringify({
        reference: workOrder.reference,
        message: `Nova ordem de trabalho ${workOrder.reference} foi criada`,
      }),
    });

    if (clientProfile) {
      supabase.functions.invoke("send-notification-email", {
        body: {
          type: "work_order_created",
          userId: formData.client_id,
          data: {
            recipientName: clientProfile.name,
            workOrderReference: workOrder.reference || "",
            workOrderTitle: generatedTitle,
            clientName: clientProfile.name,
          },
        },
      });
    }

    // Notify all managers
    const { data: managers } = await supabase
      .from("user_roles")
      .select("user_id, profiles!user_roles_user_id_fkey(name)")
      .eq("role", "manager")
      .eq("approved", true);

    if (managers && managers.length > 0) {
      const managerNotifications = managers.map((manager: any) => ({
        user_id: manager.user_id,
        work_order_id: workOrder.id,
        type: "work_order_created",
        channel: "email" as const,
        payload: JSON.stringify({
          reference: workOrder.reference,
          client_name: clientProfile?.name || "Cliente",
          message: `Nova ordem ${workOrder.reference} criada`,
        }),
      }));
      await supabase.from("notifications").insert(managerNotifications);

      for (const manager of managers) {
        const managerProfile = manager.profiles as any;
        if (managerProfile) {
          supabase.functions.invoke("send-notification-email", {
            body: {
              type: "work_order_created",
              userId: manager.user_id,
              data: {
                recipientName: managerProfile.name,
                workOrderReference: workOrder.reference || "",
                workOrderTitle: generatedTitle,
                clientName: clientProfile?.name || "Cliente",
                isManager: true,
              },
            },
          });
        }
      }
    }

    setLoading(false);

    toast({
      title: "Sucesso",
      description: "Ordem de trabalho criada com sucesso",
    });
    
    setEquipmentParts({});
    setClientLocations([]);
    setFormData({
      title: "",
      description: "",
      client_id: "",
      location_id: "",
      equipment_ids: [],
      employee_ids: [],
      service_types: [] as string[],
      priority: "medium",
      scheduled_date: "",
      address: "",
    });
    if (newFiles.length) { await uploadWorkOrderAttachments(workOrder.id, newFiles); setNewFiles([]); }
    onOpenChange(false);
    onSuccess();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nova Ordem de Trabalho</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="client">Cliente *</Label>
            <Select
              value={formData.client_id}
              onValueChange={(value) => setFormData({ ...formData, client_id: value })}
              required
            >
              <SelectTrigger id="client">
                <SelectValue placeholder="Selecionar cliente" />
              </SelectTrigger>
              <SelectContent className="bg-popover z-50">
                {clients.map((client) => (
                  <SelectItem key={client.id} value={client.id}>
                    {client.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {formData.client_id && (
            <>
              <LocationSelect
                locations={clientLocations}
                value={formData.location_id}
                onChange={(locId, addr) =>
                  setFormData((prev) => ({
                    ...prev,
                    location_id: locId,
                    address: addr || prev.address,
                  }))
                }
              />
              <EquipmentPicker
                equipments={equipments}
                selected={formData.equipment_ids}
                parts={equipmentParts}
                onToggle={toggleEquipment}
                onPartChange={(id, p) => setEquipmentParts((prev) => ({ ...prev, [id]: p }))}
                locationId={formData.location_id || undefined}
              />
            </>
          )}

          {formData.client_id && formData.equipment_ids.length === 0 && (
            <div className="space-y-2">
              <Label htmlFor="title">Assunto * <span className="font-normal text-muted-foreground">(sem equipamento selecionado)</span></Label>
              <Input
                id="title"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="Ex: Verificação do quadro elétrico"
                required
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="description">Descrição do problema</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              rows={4}
            />
          </div>

          <ServiceTypesPicker
            value={formData.service_types}
            onChange={(v) => setFormData({ ...formData, service_types: v })}
          />

          <div className="space-y-2">
            <Label htmlFor="priority">Prioridade</Label>
            <Select
              value={formData.priority}
              onValueChange={(value) => setFormData({ ...formData, priority: value })}
            >
              <SelectTrigger id="priority">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-popover z-50">
                <SelectItem value="low">Baixa</SelectItem>
                <SelectItem value="medium">Média</SelectItem>
                <SelectItem value="high">Alta</SelectItem>
              </SelectContent>
            </Select>
          </div>


          <SlotDateTimePicker
            blockedUserIds={formData.employee_ids}
            employeeNames={Object.fromEntries(employees.map((e) => [e.id, e.name]))}
            value={formData.scheduled_date}
            onChange={(value) =>
              setFormData((prev) => ({ ...prev, scheduled_date: value }))
            }
          />

          <div className="space-y-2">
            <Label htmlFor="address">Morada do Local</Label>
            <Input
              id="address"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              placeholder="Ex: Rua do Exemplo, 123, Lisboa"
            />
          </div>

          {employees.length > 0 && (
            <div className="space-y-2">
              <Label>Atribuir Funcionários (opcional)</Label>
              <p className="text-xs text-muted-foreground">
                Pode criar a OT sem técnico — ela ficará listada em "OT Sem Técnico Atribuído" no painel do gerente.
              </p>
              <div className="border rounded-lg p-3 space-y-2 max-h-48 overflow-y-auto">
                {employees.map((employee) => {
                  const busy = busyEmployeeIds.has(employee.id);
                  const blockedTxt = labelFor(employee.id, formData.scheduled_date);
                  const locked = !!blockedTxt && !formData.employee_ids.includes(employee.id);
                  return (
                    <label
                      key={employee.id}
                      className={`flex items-center gap-2 p-2 rounded ${locked ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:bg-muted/50"}`}
                    >
                      <input
                        type="checkbox"
                        disabled={locked}
                        checked={formData.employee_ids.includes(employee.id)}
                        onChange={() => toggleEmployee(employee.id)}
                        className="h-4 w-4"
                      />
                      <span className="font-medium text-sm flex-1">{employee.name}</span>
                      {blockedTxt ? (
                        <Badge variant="outline" className="text-[10px] py-0 h-5 text-destructive border-destructive/40">{blockedTxt}</Badge>
                      ) : formData.scheduled_date && (
                        busy ? (
                          <Badge variant="destructive" className="text-[10px] py-0 h-5">Ocupado</Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[10px] py-0 h-5">Disponível</Badge>
                        )
                      )}
                    </label>
                  );
                })}
              </div>
              <UnavailabilityWarning
                scheduledDate={formData.scheduled_date}
                selectedIds={formData.employee_ids}
                employees={employees}
              />
              {formData.scheduled_date && busyEmployeeIds.size === employees.length && (() => {
                const slot = getSlot(new Date(formData.scheduled_date));
                return (
                  <p className="text-xs text-destructive">
                    Todos os funcionários já têm uma OT no slot das{" "}
                    {slot !== null ? getSlotLabel(slot) : "—"}. Pode confirmar
                    overbooking ou escolher outro horário/dia.
                  </p>
                );
              })()}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="wo-new-files">Anexos</Label>
            <Input id="wo-new-files" type="file" multiple onChange={(e) => setNewFiles(Array.from(e.target.files || []))} />
            {newFiles.length > 0 && <p className="text-xs text-muted-foreground">{newFiles.length} ficheiro(s) selecionado(s)</p>}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "A criar..." : "Criar Ordem"}
            </Button>
          </div>
        </form>
      </DialogContent>

      <AlertDialog open={overbookingConfirm} onOpenChange={setOverbookingConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar overbooking</AlertDialogTitle>
            <AlertDialogDescription>
              Selecionou funcionários que já têm {MAX_PER_SLOT} OT no mesmo
              slot horário do dia escolhido. Deseja criar mesmo assim
              (overbooking) ou cancelar para escolher outro horário/funcionário?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                setOverbookingConfirm(false);
                await submitWorkOrder();
              }}
            >
              Confirmar overbooking
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
