import { ServiceTypesPicker } from "@/components/work-orders/ServiceTypesPicker";
import { legacyServiceType } from "@/lib/serviceTypes";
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
import { EquipmentPicker, EQUIPMENT_SELECT, type PickerEquipment } from "@/components/equipments/EquipmentPicker";
import { buildEquipmentTitle, type UnitPart } from "@/lib/equipmentLabel";
import { Checkbox } from "@/components/ui/checkbox";
import { LocationSelect } from "./LocationSelect";
import { fetchClientLocations, type ClientLocation } from "@/lib/locations";

interface CreateClientWorkOrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  clientId: string;
}

export function CreateClientWorkOrderDialog({
  open,
  onOpenChange,
  onSuccess,
  clientId,
}: CreateClientWorkOrderDialogProps) {
  const [equipments, setEquipments] = useState<PickerEquipment[]>([]);
  const [equipmentParts, setEquipmentParts] = useState<Record<string, UnitPart>>({});
  const [loading, setLoading] = useState(false);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [clientLocations, setClientLocations] = useState<ClientLocation[]>([]);
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    equipment_ids: [] as string[],
    service_types: [] as string[],
    priority: "medium",
    address: "",
    location_id: "",
    scheduled_date: "",
    needs_scheduling: false,
  });
  const { toast } = useToast();

  useEffect(() => {
    if (open && clientId) {
      fetchEquipments();
      setEquipmentParts({});
      fetchClientLocations(clientId).then(setClientLocations);
    }
  }, [open, clientId]);

  const fetchEquipments = async () => {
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
    setLoading(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      return;
    }

    // Create work order
    const { data: workOrder, error: workOrderError } = await supabase
      .from("work_orders")
      .insert({
        title: generatedTitle,
        description: formData.description,
        client_id: user.id,
        location_id: formData.location_id || null,
        service_type: legacyServiceType(formData.service_types),
        service_types: formData.service_types,
        priority: formData.priority as "low" | "medium" | "high",
        address: formData.address || null,
        scheduled_date: formData.needs_scheduling ? null : (formData.scheduled_date || null),
        needs_scheduling: formData.needs_scheduling,
        created_by: user.id,
        status: "awaiting_approval" as const,
      } as any)
      .select()
      .single();

    if (workOrderError) {
      setLoading(false);
      const exhausted = workOrderError.message?.includes("CLIENT_HOURS_EXHAUSTED");
      toast({
        title: exhausted ? "Horas do contrato esgotadas" : "Erro",
        description: exhausted
          ? "Já utilizou todas as horas contratadas este ano. Contacte o gerente para desbloquear."
          : `Erro ao criar solicitação: ${workOrderError.message}`,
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

    // Get client name for notifications
    const { data: clientProfile } = await supabase
      .from("profiles")
      .select("name")
      .eq("id", user.id)
      .single();

    // Send notification emails to managers via edge function (bypasses RLS)
    supabase.functions.invoke("send-notification-email", {
      body: {
        type: "work_order_created_notify_managers",
        userId: user.id,
        data: {
          workOrderId: workOrder.id,
          workOrderReference: workOrder.reference || "",
          workOrderTitle: generatedTitle,
          clientName: clientProfile?.name || "Cliente",
        },
      },
    });

    // Send confirmation email to client
    supabase.functions.invoke("send-notification-email", {
      body: {
        type: "work_order_request_received",
        userId: user.id,
        data: {
          recipientName: clientProfile?.name || "Cliente",
          workOrderReference: workOrder.reference || "",
          workOrderTitle: generatedTitle,
        },
      },
    });

    setLoading(false);

    toast({
      title: "Sucesso",
      description: "Solicitação enviada! Aguarde a aprovação do gerente.",
    });
    
    setFormData({
      title: "",
      description: "",
      equipment_ids: [],
      service_types: [] as string[],
      priority: "medium",
      address: "",
      location_id: "",
      scheduled_date: "",
      needs_scheduling: false,
    });
    if (newFiles.length) { await uploadWorkOrderAttachments(workOrder.id, newFiles); setNewFiles([]); }
    onOpenChange(false);
    onSuccess();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nova Solicitação de Serviço</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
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

          {formData.equipment_ids.length === 0 && (
            <div className="space-y-2">
              <Label htmlFor="title">Assunto * <span className="font-normal text-muted-foreground">(sem equipamento selecionado)</span></Label>
              <Input
                id="title"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="Ex: Ar condicionado não está a arrefecer"
                required
                maxLength={100}
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="description">Descrição do Problema *</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Descreva o problema em detalhe..."
              rows={4}
              required
              maxLength={1000}
            />
          </div>

          <ServiceTypesPicker
            value={formData.service_types}
            onChange={(v) => setFormData({ ...formData, service_types: v })}
          />

          <div className="space-y-2">
            <Label htmlFor="priority">Urgência</Label>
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

          <div className="space-y-2">
            <Label htmlFor="address">Morada do Local</Label>
            <Input
              id="address"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              placeholder="Ex: Rua do Exemplo, 123, Lisboa"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="scheduled_date">Data e Hora Preferida (opcional)</Label>
            <Input
              id="scheduled_date"
              type="datetime-local"
              value={formData.scheduled_date}
              onChange={(e) => setFormData({ ...formData, scheduled_date: e.target.value })}
              disabled={formData.needs_scheduling}
            />
            <p className="text-xs text-muted-foreground">
              Indique uma data preferencial. O gerente irá verificar a disponibilidade dos técnicos.
            </p>
            <label className="flex items-center gap-2 pt-1 cursor-pointer">
              <Checkbox
                checked={formData.needs_scheduling}
                onCheckedChange={(checked) =>
                  setFormData({
                    ...formData,
                    needs_scheduling: checked === true,
                    scheduled_date: checked === true ? "" : formData.scheduled_date,
                  })
                }
              />
              <span className="text-sm">
                Não sei a data — deixar pendente para o gerente agendar mais tarde
              </span>
            </label>
          </div>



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
              {loading ? "A criar..." : "Enviar Solicitação"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
