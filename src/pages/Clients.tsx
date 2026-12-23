import { formatDate, formatDateTime } from "@/lib/formatDate";
import { useState, useEffect, useMemo, useRef } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Mail, Phone, Trash2, Edit, Building2, MapPin, Package, ChevronDown, ChevronUp, Plus, CalendarIcon, Briefcase, ArrowLeft, Clock, ChevronLeft, ChevronRight, X, Hash, Layers } from "lucide-react";
import { EquipmentAttachments } from "@/components/equipments/EquipmentAttachments";
import { EquipmentHistory } from "@/components/equipments/EquipmentHistory";
import { EquipmentKnowledge } from "@/components/equipments/EquipmentKnowledge";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { CreateEmployeeDialog } from "@/components/employees/CreateEmployeeDialog";
import { EditEmployeeDialog } from "@/components/employees/EditEmployeeDialog";
import { CreateEquipmentDialog } from "@/components/equipments/CreateEquipmentDialog";
import { EditEquipmentDialog } from "@/components/equipments/EditEquipmentDialog";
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
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Calendar } from "@/components/ui/calendar";
import { format, isSameDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfDay, endOfDay, subMonths, addMonths, isSameMonth } from "date-fns";
import { pt } from "date-fns/locale";
import { useNavigate } from "react-router-dom";
import { formatHours, formatHoursDetailed } from "@/lib/formatHours";
import { computeClientHoursStats, type ClientHoursEntry, type ClientHoursWorkOrder } from "@/lib/clientHours";
import { entryRegime } from "@/lib/workRegime";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DataPagination } from "@/components/ui/data-pagination";
import { ClientLocationsDialog } from "@/components/clients/ClientLocationsDialog";
import { LocationFilter } from "@/components/clients/LocationSelect";
import { useClientLocations } from "@/hooks/useClientLocations";
import { workOrderMatchesLocation } from "@/lib/locations";

interface Equipment {
  id: string;
  name: string;
  brand: string | null;
  model: string | null;
  manufacture_year: number | null;
  serial_number: string | null;
  location: string | null;
  notes: string | null;
}

interface Client {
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
  equipments?: Equipment[];
}

interface WorkOrder {
  id: string;
  reference: string | null;
  title: string;
  status: string;
  priority: string;
  scheduled_date?: string | null;
  total_hours?: number;
  location_id?: string | null;
}

export default function Clients() {
  const [clients, setClients] = useState<Client[]>([]);
  const [filteredClients, setFilteredClients] = useState<Client[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState<"recent" | "alpha" | "company">("alpha");
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [expandedClients, setExpandedClients] = useState<Set<string>>(new Set());
  const [createEquipmentDialogOpen, setCreateEquipmentDialogOpen] = useState(false);
  const [editEquipmentDialogOpen, setEditEquipmentDialogOpen] = useState(false);
  const [deleteEquipmentDialogOpen, setDeleteEquipmentDialogOpen] = useState(false);
  const [selectedEquipment, setSelectedEquipment] = useState<Equipment | null>(null);
  const [currentClientId, setCurrentClientId] = useState<string | null>(null);
  const [selectedCalendarClient, setSelectedCalendarClient] = useState<Client | null>(null);
  const [calendarOrders, setCalendarOrders] = useState<WorkOrder[]>([]);
  const [hourOrders, setHourOrders] = useState<Array<ClientHoursWorkOrder & { location_id?: string | null }>>([]);
  const [hourEntries, setHourEntries] = useState<ClientHoursEntry[]>([]);
  const [locationFilter, setLocationFilter] = useState("all");
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [calendarMonth, setCalendarMonth] = useState<Date>(new Date());
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [isManager, setIsManager] = useState(false);
  const [loadingHours, setLoadingHours] = useState(false);
  const [equipmentSearch, setEquipmentSearch] = useState<Record<string, string>>({});
  const [locationsDialogOpen, setLocationsDialogOpen] = useState(false);
  const [locationsClient, setLocationsClient] = useState<Client | null>(null);
  const [convertDialogOpen, setConvertDialogOpen] = useState(false);
  const [convertSource, setConvertSource] = useState<Client | null>(null);
  const [convertTargetId, setConvertTargetId] = useState("");
  const [convertLoading, setConvertLoading] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();
  const calendarSectionRef = useRef<HTMLDivElement | null>(null);
  const { data: calendarLocations = [] } = useClientLocations(selectedCalendarClient?.id);
  const filteredCalendarOrders = useMemo(
    () => calendarOrders.filter((order) => workOrderMatchesLocation(order.location_id, locationFilter)),
    [calendarOrders, locationFilter]
  );
  const filteredHourOrders = useMemo(
    () => hourOrders.filter((order) => workOrderMatchesLocation(order.location_id, locationFilter)),
    [hourOrders, locationFilter]
  );
  const hoursStats = useMemo(
    () => selectedCalendarClient ? computeClientHoursStats(filteredHourOrders, hourEntries) : null,
    [selectedCalendarClient, filteredHourOrders, hourEntries]
  );

  useEffect(() => {
    fetchClients();
    fetchCurrentUser();
  }, []);

  // Quando o calendário de um cliente é aberto, subir até à secção
  useEffect(() => {
    if (selectedCalendarClient) {
      setTimeout(() => {
        calendarSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    }
  }, [selectedCalendarClient]);

  const fetchCurrentUser = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        setCurrentUserId(session.user.id);
        
        const { data: userRoles } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', session.user.id)
          .eq('role', 'manager')
          .eq('approved', true)
          .single();
        
        setIsManager(!!userRoles);
      }
    } catch (error) {
      console.error('Error fetching current user:', error);
    }
  };

  useEffect(() => {
    filterClients();
  }, [searchTerm, clients]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, sortBy]);

  const fetchClients = async () => {
    try {
      // Ensure we have a valid session with fresh token
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError || !session) {
        console.error('Session error:', sessionError);
        toast({
          title: "Erro de Autenticação",
          description: "Por favor, faça login novamente",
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

      console.log('Calling list-users with valid session');
      
      const { data, error } = await supabase.functions.invoke('list-users', {
        body: { role: 'client' },
      });

      if (error) {
        console.error('Edge function error:', error);
        throw error;
      }

      // Fetch equipments for each client
      const clientsWithEquipments = await Promise.all(
        (data.users || []).map(async (client: Client) => {
          const { data: equipments } = await supabase
            .from('equipments')
            .select('*')
            .eq('client_id', client.id);
          
          return {
            ...client,
            equipments: equipments || []
          };
        })
      );

      setClients(clientsWithEquipments);
      setFilteredClients(clientsWithEquipments);
    } catch (error) {
      console.error('Error fetching clients:', error);
      toast({
        title: "Erro",
        description: "Não foi possível carregar os clientes",
        variant: "destructive",
      });
    }
  };

  const filterClients = () => {
    const q = searchTerm.toLowerCase().trim();
    const filtered = q
      ? clients.filter(
          (client) =>
            client.name.toLowerCase().includes(q) ||
            client.email.toLowerCase().includes(q) ||
            (client.company_name || "").toLowerCase().includes(q) ||
            (client.phone || "").toLowerCase().includes(q) ||
            (client.address || "").toLowerCase().includes(q) ||
            (client.nif || "").toLowerCase().includes(q)
        )
      : [...clients];
    setFilteredClients(filtered);
  };

  const handleConvert = async () => {
    if (!convertSource || !convertTargetId) return;
    setConvertLoading(true);
    const { error } = await (supabase as any).rpc("convert_client_to_location", {
      _source: convertSource.id,
      _target: convertTargetId,
    });
    setConvertLoading(false);
    if (error) {
      toast({ title: "Erro ao converter", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Conversão concluída", description: `${convertSource.name} convertido em local.` });
      setConvertDialogOpen(false);
      setConvertSource(null);
      setConvertTargetId("");
      fetchClients();
    }
  };

  const handleDelete = async () => {
    if (!selectedClient) return;

    try {
      const { data, error } = await supabase.functions.invoke('delete-user', {
        body: { userId: selectedClient.id },
      });

      if (error) throw error;

      toast({
        title: "Sucesso",
        description: "Cliente eliminado com sucesso",
      });
      fetchClients();
      setDeleteDialogOpen(false);
      setSelectedClient(null);
    } catch (error) {
      console.error('Error deleting client:', error);
      toast({
        title: "Erro",
        description: "Erro ao eliminar cliente",
        variant: "destructive",
      });
    }
  };

  const toggleClientExpanded = (clientId: string) => {
    const newExpanded = new Set(expandedClients);
    if (newExpanded.has(clientId)) {
      newExpanded.delete(clientId);
    } else {
      newExpanded.add(clientId);
    }
    setExpandedClients(newExpanded);
  };

  const handleDeleteEquipment = async () => {
    if (!selectedEquipment) return;

    try {
      // First delete all attachments for this equipment from storage and database
      const { data: attachments } = await supabase
        .from('equipment_attachments')
        .select('id, url')
        .eq('equipment_id', selectedEquipment.id);

      if (attachments && attachments.length > 0) {
        // Delete files from storage
        const filePaths = attachments.map(a => a.url);
        await supabase.storage
          .from('equipment-attachments')
          .remove(filePaths);

        // Delete attachment records
        await supabase
          .from('equipment_attachments')
          .delete()
          .eq('equipment_id', selectedEquipment.id);
      }

      // Delete the equipment
      const { error } = await supabase
        .from('equipments')
        .delete()
        .eq('id', selectedEquipment.id);

      if (error) throw error;

      toast({
        title: "Sucesso",
        description: "Equipamento eliminado com sucesso",
      });
      fetchClients();
      setDeleteEquipmentDialogOpen(false);
      setSelectedEquipment(null);
    } catch (error: any) {
      console.error('Error deleting equipment:', error);
      toast({
        title: "Erro",
        description: error.message || "Erro ao eliminar equipamento",
        variant: "destructive",
      });
    }
  };

  const fetchClientOrders = async (clientId: string) => {
    try {
      const { data, error } = await supabase
        .from('work_orders')
        .select('id, reference, title, status, priority, scheduled_date, total_hours, location_id')
        .eq('client_id', clientId)
        .order('scheduled_date', { ascending: true });

      if (error) throw error;

      setCalendarOrders(data || []);
    } catch (error) {
      console.error('Error fetching client orders:', error);
      toast({
        title: "Erro",
        description: "Não foi possível carregar as ordens de trabalho",
        variant: "destructive",
      });
    }
  };

  const fetchClientHours = async (clientId: string) => {
    setLoadingHours(true);
    setHourOrders([]);
    setHourEntries([]);
    try {
      // Get all work orders for this client with scheduled_date
      const { data: workOrders, error: woError } = await supabase
        .from('work_orders')
        .select('id, reference, title, scheduled_date, total_hours, location_id')
        .eq('client_id', clientId);

      if (woError) throw woError;

      if (!workOrders || workOrders.length === 0) return;

      const workOrderIds = workOrders.map(wo => wo.id);

      // Todas as sessões dessas OTs, paginadas (a API corta a 1000 linhas por pedido)
      const timeEntries: ClientHoursEntry[] = [];
      for (let i = 0; i < workOrderIds.length; i += 100) {
        const chunk = workOrderIds.slice(i, i + 100);
        for (let from = 0; ; from += 1000) {
          const { data: page, error: teError } = await supabase
            .from('time_entries')
            .select('id, duration_hours, work_order_id, start_time, work_regime')
            .in('work_order_id', chunk)
            .order('id')
            .range(from, from + 999);
          if (teError) throw teError;
          timeEntries.push(...(page || []));
          if (!page || page.length < 1000) break;
        }
      }

      setHourOrders(workOrders);
      setHourEntries(timeEntries);
    } catch (error) {
      console.error('Error fetching client hours:', error);
      setHourOrders([]);
      setHourEntries([]);
      toast({
        title: "Erro",
        description: "Não foi possível carregar as horas trabalhadas",
        variant: "destructive",
      });
    } finally {
      setLoadingHours(false);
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
    return filteredCalendarOrders.filter((order) => {
      if (!order.scheduled_date) return false;
      return isSameDay(new Date(order.scheduled_date), date);
    });
  };

  const hasOrdersOnDate = (date: Date) => {
    return getOrdersForDate(date).length > 0;
  };

  const handleViewClientCalendar = (client: Client) => {
    setLocationFilter("all");
    setSelectedCalendarClient(client);
    fetchClientOrders(client.id);
    fetchClientHours(client.id);
  };

  return (
    <DashboardLayout title="Gerir Clientes">
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" onClick={() => navigate("/")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-3xl font-bold">Clientes</h1>
        </div>
        
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center justify-between sm:justify-start gap-4">
                <CardTitle>Clientes</CardTitle>
                <div className="text-sm text-muted-foreground">
                  Total: {clients.length}
                </div>
              </div>
              <CreateEmployeeDialog onSuccess={fetchClients} />
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Pesquisar por nome, email, empresa, telefone..."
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
                  <SelectItem value="alpha">Ordem alfabética (nome)</SelectItem>
                  <SelectItem value="company">Por empresa</SelectItem>
                  <SelectItem value="recent">Mais recentes</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {filteredClients.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                Nenhum cliente encontrado
              </p>
            ) : (
              <>
              {(() => {
                const sorted = [...filteredClients].sort((a, b) => {
                  if (sortBy === "recent") {
                    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
                  }
                  if (sortBy === "company") {
                    return (a.company_name || a.name).localeCompare(b.company_name || b.name);
                  }
                  return a.name.localeCompare(b.name);
                });
                const totalPages = Math.ceil(sorted.length / ITEMS_PER_PAGE);
                const paginated = sorted.slice(
                  (currentPage - 1) * ITEMS_PER_PAGE,
                  currentPage * ITEMS_PER_PAGE
                );
                return (
                  <>
                    <div className="space-y-4">
                      {paginated.map((client) => (
                  <Collapsible
                    key={client.id}
                    open={expandedClients.has(client.id)}
                    onOpenChange={() => toggleClientExpanded(client.id)}
                  >
                    <div className="rounded-lg border overflow-hidden">
                      <div className="flex flex-col gap-3 p-4">
                        <div className="flex-1 space-y-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-base">{client.name}</p>
                            {!client.approved && (
                              <span className="rounded-full bg-warning/10 px-2 py-0.5 text-xs font-medium text-warning">
                                Não Aprovado
                              </span>
                            )}
                          </div>
                          <div className="flex flex-col gap-2 text-sm text-muted-foreground">
                            <div className="flex items-center gap-2">
                              <Mail className="h-4 w-4 flex-shrink-0" />
                              <span className="break-all">{client.email}</span>
                            </div>
                            {client.phone && (
                              <div className="flex items-center gap-2">
                                <Phone className="h-4 w-4 flex-shrink-0" />
                                <span>{client.phone}</span>
                              </div>
                            )}
                            {client.company_name && (
                              <div className="flex items-center gap-2">
                                <Building2 className="h-4 w-4 flex-shrink-0" />
                                <span>{client.company_name}</span>
                              </div>
                            )}
                            {client.address && (
                              <div className="flex items-center gap-2">
                                <MapPin className="h-4 w-4 flex-shrink-0" />
                                <span>{client.address}</span>
                              </div>
                            )}
                            {client.nif && (
                              <div className="flex items-center gap-2">
                                <Hash className="h-4 w-4 flex-shrink-0" />
                                <span>NIF: {client.nif}</span>
                              </div>
                            )}
                          </div>
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-xs text-muted-foreground pt-2 border-t">
                            <span>Registado: {formatDate(client.created_at)}</span>
                            {client.equipments && client.equipments.length > 0 && (
                              <div className="flex items-center gap-1">
                                <Package className="h-3 w-3" />
                                <span>{client.equipments.length} equipamento{client.equipments.length !== 1 ? 's' : ''}</span>
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2 pt-2 border-t sm:border-0 sm:pt-0">
                          {client.equipments && client.equipments.length > 0 && (
                            <CollapsibleTrigger asChild>
                              <Button size="sm" variant="outline" className="flex-1 sm:flex-none">
                                {expandedClients.has(client.id) ? (
                                  <>
                                    <ChevronUp className="h-4 w-4 mr-1" />
                                    <span className="sm:hidden">Equipamentos</span>
                                  </>
                                ) : (
                                  <>
                                    <ChevronDown className="h-4 w-4 mr-1" />
                                    <span className="sm:hidden">Equipamentos</span>
                                  </>
                                )}
                              </Button>
                            </CollapsibleTrigger>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleViewClientCalendar(client)}
                            className="flex-1 sm:flex-none"
                            title="Ver OTs por local"
                          >
                            <CalendarIcon className="h-4 w-4" />
                            <span className="ml-1">OTs por local</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setCurrentClientId(client.id);
                              setCreateEquipmentDialogOpen(true);
                            }}
                            className="flex-1 sm:flex-none"
                          >
                            <Plus className="h-4 w-4 sm:mr-0" />
                            <span className="ml-1 sm:hidden">Equipamento</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setLocationsClient(client);
                              setLocationsDialogOpen(true);
                            }}
                            className="flex-1 sm:flex-none"
                          >
                            <Layers className="h-4 w-4 sm:mr-0" />
                            <span className="ml-1 sm:hidden">Locais</span>
                          </Button>
                          {isManager && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setConvertSource(client);
                                setConvertTargetId("");
                                setConvertDialogOpen(true);
                              }}
                              className="flex-1 sm:flex-none text-muted-foreground"
                              title="Converter em local de outro cliente"
                            >
                              <ArrowLeft className="h-4 w-4 sm:mr-0 rotate-180" />
                              <span className="ml-1 sm:hidden">Converter</span>
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setSelectedClient(client);
                              setEditDialogOpen(true);
                            }}
                            className="flex-1 sm:flex-none"
                          >
                            <Edit className="h-4 w-4 sm:mr-0" />
                            <span className="ml-1 sm:hidden">Editar</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setSelectedClient(client);
                              setDeleteDialogOpen(true);
                            }}
                            className="flex-1 sm:flex-none"
                          >
                            <Trash2 className="h-4 w-4 text-destructive sm:mr-0" />
                            <span className="ml-1 sm:hidden">Eliminar</span>
                          </Button>
                        </div>
                      </div>

                      <CollapsibleContent>
                        <div className="border-t bg-muted/30 p-4">
                          <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                            <h4 className="font-semibold flex items-center gap-2">
                              <Package className="h-4 w-4" />
                              Equipamentos
                              <span className="text-sm font-normal text-muted-foreground">
                                ({client.equipments?.length || 0})
                              </span>
                            </h4>
                            {client.equipments && client.equipments.length > 2 && (
                              <div className="relative sm:w-64">
                                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                  placeholder="Pesquisar equipamento..."
                                  value={equipmentSearch[client.id] || ""}
                                  onChange={(e) =>
                                    setEquipmentSearch((prev) => ({ ...prev, [client.id]: e.target.value }))
                                  }
                                  className="pl-9 h-8"
                                />
                              </div>
                            )}
                          </div>
                          {client.equipments && client.equipments.length > 0 ? (
                            (() => {
                              const term = (equipmentSearch[client.id] || "").toLowerCase().trim();
                              const visibleEquipments = client.equipments.filter((eq) =>
                                !term ||
                                eq.name.toLowerCase().includes(term) ||
                                (eq.brand || "").toLowerCase().includes(term) ||
                                (eq.model || "").toLowerCase().includes(term) ||
                                (eq.manufacture_year ? String(eq.manufacture_year).includes(term) : false) ||
                                (eq.serial_number || "").toLowerCase().includes(term) ||
                                (eq.location || "").toLowerCase().includes(term)
                              );
                              if (visibleEquipments.length === 0) {
                                return (
                                  <p className="text-sm text-muted-foreground text-center py-4">
                                    Nenhum equipamento corresponde à pesquisa
                                  </p>
                                );
                              }
                              return (
                            <div className="grid gap-3 md:grid-cols-2">
                              {visibleEquipments.map((equipment) => (
                                <div
                                  key={equipment.id}
                                  className="rounded-lg bg-background p-3 shadow-sm"
                                >
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="flex-1 space-y-2">
                                      <div className="font-semibold">{equipment.name}</div>
                                      <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                                        {(equipment as any).brand && (
                                          <div className="flex items-start gap-2">
                                            <span className="font-medium min-w-[80px]">Marca:</span>
                                            <span className="flex-1">{(equipment as any).brand}</span>
                                          </div>
                                        )}
                                        {equipment.model && (
                                          <div className="flex items-start gap-2">
                                            <span className="font-medium min-w-[80px]">Modelo:</span>
                                            <span className="flex-1">{equipment.model}</span>
                                          </div>
                                        )}
                                        {equipment.manufacture_year && (
                                          <div className="flex items-start gap-2">
                                            <span className="font-medium min-w-[80px]">Ano Fabrico:</span>
                                            <span className="flex-1">{equipment.manufacture_year}</span>
                                          </div>
                                        )}
                                        {equipment.serial_number && (
                                          <div className="flex items-start gap-2">
                                            <span className="font-medium min-w-[80px]">Nº Série:</span>
                                            <span className="flex-1">{equipment.serial_number}</span>
                                          </div>
                                        )}
                                        {equipment.location && (
                                          <div className="flex items-start gap-2">
                                            <span className="font-medium min-w-[80px]">Localização:</span>
                                            <span className="flex-1">{equipment.location}</span>
                                          </div>
                                        )}
                                        {equipment.notes && (
                                          <div className="flex items-start gap-2">
                                            <span className="font-medium min-w-[80px]">Notas:</span>
                                            <span className="flex-1">{equipment.notes}</span>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                    <div className="flex flex-col gap-2">
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                          setSelectedEquipment(equipment);
                                          setEditEquipmentDialogOpen(true);
                                        }}
                                      >
                                        <Edit className="h-4 w-4" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                          setSelectedEquipment(equipment);
                                          setDeleteEquipmentDialogOpen(true);
                                        }}
                                      >
                                        <Trash2 className="h-4 w-4 text-destructive" />
                                      </Button>
                                     </div>
                                   </div>
                                   <div className="mt-4">
                                     <EquipmentHistory equipmentId={equipment.id} />
                                   </div>
                                   <div className="mt-4"><EquipmentKnowledge brand={equipment.brand} model={equipment.model} name={equipment.name} /></div>
                                   {currentUserId && (
                                     <div className="mt-4">
                            <EquipmentAttachments 
                              equipmentId={equipment.id}
                              currentUserId={currentUserId}
                              canEdit={isManager}
                            />
                                     </div>
                                   )}
                                 </div>
                                ))}
                            </div>
                              );
                            })()
                          ) : (
                            <p className="text-sm text-muted-foreground text-center py-4">
                              Nenhum equipamento registado
                            </p>
                          )}
                          <div className="mt-4 flex justify-center">
                            <Button
                              size="sm"
                              onClick={() => {
                                setCurrentClientId(client.id);
                                setCreateEquipmentDialogOpen(true);
                              }}
                              className="w-full sm:w-auto"
                            >
                              <Plus className="h-4 w-4 mr-1" />
                              Adicionar Equipamento
                            </Button>
                          </div>
                        </div>
                      </CollapsibleContent>
                    </div>
                  </Collapsible>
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

        {selectedCalendarClient && (
          <div ref={calendarSectionRef} className="space-y-6 scroll-mt-20">
            <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-4 py-3">
              <h3 className="font-semibold flex items-center gap-2">
                <CalendarIcon className="h-4 w-4" />
                Calendário e horas — {selectedCalendarClient.company_name || selectedCalendarClient.name}
              </h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedCalendarClient(null)}
              >
                <X className="h-4 w-4 mr-1" />
                Fechar
              </Button>
            </div>
            {calendarLocations.length > 0 && (
              <div className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium">Filtrar OTs e horas por local</p>
                  <p className="text-xs text-muted-foreground">A escolha altera o calendário, as OTs do dia e todas as estatísticas.</p>
                </div>
                <LocationFilter
                  value={locationFilter}
                  onChange={setLocationFilter}
                  clientId={selectedCalendarClient.id}
                  allLabel="Todas as OTs"
                />
              </div>
            )}

            {/* Hours Statistics Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5" />
                  Estatísticas de Horas - {selectedCalendarClient.name}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {loadingHours ? (
                  <p className="text-center text-muted-foreground py-4">A carregar...</p>
                ) : hoursStats ? (
                  <Tabs defaultValue="summary" className="w-full">
                    <TabsList className="grid w-full grid-cols-3">
                      <TabsTrigger value="summary">Resumo</TabsTrigger>
                      <TabsTrigger value="monthly">Por Mês</TabsTrigger>
                      <TabsTrigger value="by-order">Por OT</TabsTrigger>
                    </TabsList>
                    <TabsContent value="summary" className="space-y-4 mt-4">
                      {/* Show selected month info */}
                      <div className="text-center mb-2">
                        <p className="text-sm text-muted-foreground">
                          Mês selecionado: <span className="font-medium capitalize">{format(calendarMonth, "MMMM 'de' yyyy", { locale: pt })}</span>
                        </p>
                      </div>
                      
                      {/* Hours for selected calendar month */}
                      <div className="rounded-lg border p-4 bg-primary/5">
                        <p className="text-sm text-muted-foreground mb-1 capitalize">
                          {format(calendarMonth, "MMMM 'de' yyyy", { locale: pt })}
                        </p>
                        <p className="text-3xl font-bold text-primary">
                          {formatHoursDetailed(hoursStats.monthlyHistory.find(m => isSameMonth(m.month, calendarMonth))?.hours || 0)}
                        </p>
                      </div>

                      {/* Laboral vs Pós-laboral */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="rounded-lg border p-4 bg-success/5">
                          <p className="text-sm text-muted-foreground mb-1">Horas laborais</p>
                          <p className="text-2xl font-bold text-success">
                            {formatHoursDetailed(hoursStats.monthlyHistory.find(m => isSameMonth(m.month, calendarMonth))?.labor || 0)}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            Total 12 meses: {formatHoursDetailed(hoursStats.totalLabor ?? 0)}
                          </p>
                        </div>
                        <div className="rounded-lg border p-4 bg-warning/5">
                          <p className="text-sm text-muted-foreground mb-1">Horas pós-laborais</p>
                          <p className="text-2xl font-bold text-warning">
                            {formatHoursDetailed(hoursStats.monthlyHistory.find(m => isSameMonth(m.month, calendarMonth))?.after || 0)}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            Total 12 meses: {formatHoursDetailed(hoursStats.totalAfter ?? 0)}
                          </p>
                        </div>
                      </div>


                      {/* Quick stats for current period */}
                      {isSameMonth(calendarMonth, new Date()) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="rounded-lg border p-4 bg-accent/5">
                            <p className="text-sm text-muted-foreground mb-1">Hoje</p>
                            <p className="text-2xl font-bold text-accent">
                              {formatHoursDetailed(hoursStats.today)}
                            </p>
                          </div>
                          <div className="rounded-lg border p-4 bg-green-500/5">
                            <p className="text-sm text-muted-foreground mb-1">Esta Semana</p>
                            <p className="text-2xl font-bold text-green-600">
                              {formatHoursDetailed(hoursStats.thisWeek)}
                            </p>
                          </div>
                        </div>
                      )}
                      
                      {/* Total all time */}
                      <div className="rounded-lg border p-4 bg-muted/50">
                        <p className="text-sm text-muted-foreground mb-1">Total (últimos 12 meses)</p>
                        <p className="text-2xl font-bold">
                          {formatHoursDetailed(hoursStats.monthlyHistory.reduce((sum, m) => sum + m.hours, 0))}
                        </p>
                      </div>
                    </TabsContent>
                    <TabsContent value="monthly" className="mt-4">
                      {hoursStats.monthlyHistory.length === 0 || hoursStats.monthlyHistory.every(m => m.hours === 0) ? (
                        <p className="text-center text-muted-foreground py-8">
                          Nenhuma hora registada
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {hoursStats.monthlyHistory
                            .filter(m => m.hours > 0)
                            .map((monthData, index) => (
                              <div
                                key={index}
                                className="flex items-center justify-between rounded-lg border p-3"
                              >
                                <div className="flex-1">
                                  <p className="font-medium text-sm capitalize">{monthData.label}</p>
                                </div>
                                <div className="text-right">
                                  <p className="text-lg font-bold text-primary">
                                    {formatHoursDetailed(monthData.hours)}
                                  </p>
                                </div>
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
                                    {formatHoursDetailed(data.hours)}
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
                  <CardTitle>Calendário - {selectedCalendarClient.name}</CardTitle>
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
                        backgroundColor: 'hsl(var(--primary) / 0.1)',
                        color: 'hsl(var(--primary))'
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
                            <div className="flex items-center gap-3 mt-1">
                              {order.scheduled_date && (
                                <p className="text-xs font-medium text-primary">
                                  {format(new Date(order.scheduled_date), "HH:mm", { locale: pt })}
                                </p>
                              )}
                              {order.total_hours !== undefined && order.total_hours > 0 && (
                                <p className="text-xs font-medium text-accent flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {formatHours(order.total_hours)}
                                </p>
                              )}
                            </div>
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
        employee={selectedClient}
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        onSuccess={fetchClients}
      />

      <CreateEquipmentDialog
        open={createEquipmentDialogOpen}
        onOpenChange={setCreateEquipmentDialogOpen}
        onSuccess={() => {
          fetchClients();
          setCreateEquipmentDialogOpen(false);
        }}
        clientId={currentClientId!}
      />

      <EditEquipmentDialog
        equipment={selectedEquipment}
        open={editEquipmentDialogOpen}
        onOpenChange={setEditEquipmentDialogOpen}
        onSuccess={() => {
          fetchClients();
          setEditEquipmentDialogOpen(false);
        }}
      />

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Eliminação</AlertDialogTitle>
            <AlertDialogDescription>
              Tem a certeza que deseja eliminar o cliente{" "}
              <strong>{selectedClient?.name}</strong>? Esta ação não pode ser revertida e
              todos os dados associados serão eliminados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSelectedClient(null)}>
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

      <AlertDialog open={deleteEquipmentDialogOpen} onOpenChange={setDeleteEquipmentDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Eliminação de Equipamento</AlertDialogTitle>
            <AlertDialogDescription>
              Tem a certeza que deseja eliminar o equipamento{" "}
              <strong>{selectedEquipment?.name}</strong>? Esta ação não pode ser revertida e
              todos os anexos associados serão eliminados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSelectedEquipment(null)}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteEquipment}
              className="bg-destructive text-destructive-foreground"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog — Locais do cliente */}
      {locationsClient && (
        <ClientLocationsDialog
          open={locationsDialogOpen}
          onOpenChange={(o) => { setLocationsDialogOpen(o); if (!o) setLocationsClient(null); }}
          clientId={locationsClient.id}
          clientName={locationsClient.company_name || locationsClient.name}
          isManager={isManager}
        />
      )}

      {/* Dialog — Converter cliente em local de outro */}
      <AlertDialog open={convertDialogOpen} onOpenChange={setConvertDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Converter em Local</AlertDialogTitle>
            <AlertDialogDescription>
              Converter <strong>{convertSource?.company_name || convertSource?.name}</strong> em local de outro cliente?
              As OTs, equipamentos, contratos e orçamentos serão movidos para o cliente de destino.
              O acesso deste cliente ficará bloqueado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="px-4 pb-2">
            <Select value={convertTargetId} onValueChange={setConvertTargetId}>
              <SelectTrigger>
                <SelectValue placeholder="Escolher cliente de destino..." />
              </SelectTrigger>
              <SelectContent className="bg-popover z-50">
                {clients
                  .filter((c) => c.id !== convertSource?.id)
                  .map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.company_name || c.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => { setConvertSource(null); setConvertTargetId(""); }}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={!convertTargetId || convertLoading}
              onClick={handleConvert}
              className="bg-destructive text-destructive-foreground"
            >
              {convertLoading ? "A converter..." : "Converter"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}
