import { formatDate, formatDateTime } from "@/lib/formatDate";
import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, Eye, Pencil, Trash2, ArrowLeft, Wrench, Users, MapPin } from "lucide-react";
import { fetchMissingMaterialIds } from "@/lib/missingMaterial";
import { DaysOpenBadge } from "@/components/work-orders/DaysOpenBadge";
import { equipmentLinkLabel } from "@/lib/equipmentLabel";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { CreateWorkOrderDialog } from "@/components/work-orders/CreateWorkOrderDialog";
import { EditWorkOrderDialog } from "@/components/work-orders/EditWorkOrderDialog";
import { WorkOrderFilters } from "@/components/work-orders/WorkOrderFilters";
import { WorkOrderPagination } from "@/components/work-orders/WorkOrderPagination";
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
import { useNavigate } from "react-router-dom";

interface WorkOrder {
  id: string;
  reference: string;
  title: string;
  status: string;
  priority: string;
  scheduled_date: string | null;
  created_at: string;
  needs_scheduling?: boolean | null;
  client_id: string;
  location_id?: string | null;
  profiles: {
    name: string;
  };
  client_locations?: { name: string } | null;
  work_order_equipments?: Array<{
    unit_part: string | null;
    equipments: { id: string; name: string; equipment_type: string | null; serial_number: string | null; outdoor_serial_number: string | null } | null;
  }>;
  work_order_assignments?: Array<{
    user_id: string;
    profiles: { name: string } | null;
  }> | null;
}

const ITEMS_PER_PAGE = 10;

export default function WorkOrders() {
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [filteredOrders, setFilteredOrders] = useState<WorkOrder[]>([]);
  const [paginatedOrders, setPaginatedOrders] = useState<WorkOrder[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState(() => new URLSearchParams(window.location.search).get("status") || "all");
  const [missingIds, setMissingIds] = useState<Set<string>>(new Set());
  useEffect(() => { fetchMissingMaterialIds().then(setMissingIds); }, []);
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [sortBy, setSortBy] = useState("recent");
  const [currentPage, setCurrentPage] = useState(1);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<WorkOrder | null>(null);
  const { toast } = useToast();
  const navigate = useNavigate();

  const totalPages = Math.ceil(filteredOrders.length / ITEMS_PER_PAGE);

  useEffect(() => {
    fetchWorkOrders();
  }, []);

  useEffect(() => {
    filterOrders();
  }, [searchTerm, statusFilter, priorityFilter, sortBy, workOrders, missingIds]);

  useEffect(() => {
    paginateOrders();
  }, [filteredOrders, currentPage]);

  const fetchWorkOrders = async () => {
    const { data, error } = await supabase
      .from("work_orders")
      .select(`
        id,
        reference,
        title,
        status,
        priority,
        scheduled_date,
        created_at,
        needs_scheduling,
        client_id,
        location_id,
        description,
        notes,
        profiles!work_orders_client_id_fkey (
          name,
          company_name
        ),
        client_locations ( name ),
        work_order_equipments (
          unit_part,
          equipments ( id, name, equipment_type, serial_number, outdoor_serial_number, brand, model, outdoor_model, location )
        ),
        work_order_assignments (
          user_id,
          profiles!work_order_assignments_user_id_fkey ( name )
        )
      `)
      .order("created_at", { ascending: false });

    if (error) {
      toast({
        title: "Erro",
        description: "Erro ao carregar ordens de trabalho",
        variant: "destructive",
      });
    } else if (data) {
      setWorkOrders(data as any);
    }
  };

  const filterOrders = () => {
    let filtered = [...workOrders];

    if (searchTerm) {
      const t = searchTerm.toLowerCase();
      filtered = filtered.filter((order) =>
        [
          order.reference,
          order.title,
          (order as any).description,
          (order as any).notes,
          order.profiles?.name,
          (order.profiles as any)?.company_name,
          ...(order.work_order_equipments || []).flatMap((l) => {
            const e = l.equipments as any;
            return e ? [e.name, e.brand, e.model, e.outdoor_model, e.location, e.serial_number, e.outdoor_serial_number] : [];
          }),
          ...(order.work_order_assignments || []).map((a) => a.profiles?.name),
        ].filter(Boolean).join(" ").toLowerCase().includes(t)
      );
    }

    if (statusFilter !== "all") {
      if (statusFilter === "missing_material") {
        filtered = filtered.filter((order) => missingIds.has(order.id));
      } else if (statusFilter === "needs_scheduling") {
        filtered = filtered.filter((order) => order.needs_scheduling && !order.scheduled_date);
      } else {
        filtered = filtered.filter((order) => order.status === statusFilter);
      }
    }

    if (priorityFilter !== "all") {
      filtered = filtered.filter((order) => order.priority === priorityFilter);
    }

    filtered.sort((a, b) => {
      switch (sortBy) {
        case "oldest":
          return (a.reference || "").localeCompare(b.reference || "", undefined, { numeric: true });
        case "reference":
          return (b.reference || "").localeCompare(a.reference || "", undefined, { numeric: true });
        case "title":
          return a.title.localeCompare(b.title);
        case "client":
          return (a.profiles?.name || "").localeCompare(b.profiles?.name || "");
        case "scheduled": {
          const da = a.scheduled_date ? new Date(a.scheduled_date).getTime() : Infinity;
          const db = b.scheduled_date ? new Date(b.scheduled_date).getTime() : Infinity;
          return da - db;
        }
        case "recent":
        default:
          return (b.reference || "").localeCompare(a.reference || "", undefined, { numeric: true });
      }
    });

    setFilteredOrders(filtered);
    setCurrentPage(1); // Reset to first page when filters change
  };

  const paginateOrders = () => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    const endIndex = startIndex + ITEMS_PER_PAGE;
    setPaginatedOrders(filteredOrders.slice(startIndex, endIndex));
  };

  const handleDelete = async () => {
    if (!selectedOrder) return;

    const { error } = await supabase
      .from("work_orders")
      .delete()
      .eq("id", selectedOrder.id);

    if (error) {
      toast({
        title: "Erro",
        description: "Erro ao eliminar ordem de trabalho",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Sucesso",
        description: "Ordem de trabalho eliminada com sucesso",
      });
      fetchWorkOrders();
      setDeleteDialogOpen(false);
      setSelectedOrder(null);
    }
  };

  const getTechnicians = (order: WorkOrder) => {
    const names: string[] = [];
    (order.work_order_assignments || []).forEach((a) => {
      const n = a.profiles?.name;
      if (n && !names.includes(n)) names.push(n);
    });
    return names;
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

  return (
    <DashboardLayout title="Ordens de Trabalho">
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" onClick={() => navigate("/")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-3xl font-bold text-primary">Ordens de Trabalho</h1>
        </div>
        
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Gerir Ordens de Trabalho</CardTitle>
              <Button onClick={() => setCreateDialogOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                Nova Ordem
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <WorkOrderFilters
              searchTerm={searchTerm}
              onSearchChange={setSearchTerm}
              statusFilter={statusFilter}
              onStatusChange={setStatusFilter}
              priorityFilter={priorityFilter}
              onPriorityChange={setPriorityFilter}
              sortBy={sortBy}
              onSortChange={setSortBy}
            />

            {/* Work Orders List */}
            {filteredOrders.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                Nenhuma ordem de trabalho encontrada
              </p>
            ) : (
              <div className="space-y-4">
                {paginatedOrders.map((order) => (
                  <div
                    key={order.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-lg border p-4"
                  >
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{order.reference}</p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-medium ${getStatusColor(
                            order.status
                          )}`}
                        >
                          {getStatusLabel(order.status)}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-medium ${getPriorityColor(
                            order.priority
                          )}`}
                        >
                          {getPriorityLabel(order.priority)}
                        </span>
                        <DaysOpenBadge createdAt={order.created_at} status={order.status} />
                        {order.needs_scheduling && !order.scheduled_date && (
                          <span className="rounded-full px-2 py-0.5 text-xs font-medium bg-amber-500/15 text-amber-600 border border-amber-500/30">
                            Aguarda data
                          </span>
                        )}
                        {missingIds.has(order.id) && (
                          <span className="rounded-full px-2 py-0.5 text-xs font-medium bg-destructive/10 text-destructive border border-destructive/30">
                            Sem material
                          </span>
                        )}
                      </div>
                      {order.work_order_equipments?.length ? (
                        <div className="flex flex-wrap gap-1.5">
                          {order.work_order_equipments.filter((l) => l.equipments).map((l, i) => (
                            <span key={i} className="inline-flex items-center gap-1 rounded-md border bg-muted/40 px-2 py-0.5 text-sm">
                              <Wrench className="h-3.5 w-3.5 text-muted-foreground" />
                              {equipmentLinkLabel(l.equipments!, l.unit_part)}
                              {(l.unit_part === "outdoor" ? l.equipments!.outdoor_serial_number : l.equipments!.serial_number) && (
                                <span className="text-xs text-muted-foreground">
                                  • S/N {l.unit_part === "outdoor" ? l.equipments!.outdoor_serial_number : l.equipments!.serial_number}
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">{order.title}</p>
                      )}
                      {(() => {
                        const techs = getTechnicians(order);
                        return (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                              <Users className="h-3.5 w-3.5" />
                              {techs.length ? (techs.length > 1 ? "Técnicos:" : "Técnico:") : "Sem técnico"}
                            </span>
                            {techs.map((n, i) => (
                              <span
                                key={i}
                                className="inline-flex items-center rounded-md border border-primary/25 bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"
                              >
                                {n}
                              </span>
                            ))}
                          </div>
                        );
                      })()}
                      <p className="text-xs text-muted-foreground">
                        Cliente: {order.profiles.name}
                        {(order as any).client_locations?.name && (
                          <> • <span className="inline-flex items-center gap-0.5"><MapPin className="h-3 w-3" />{(order as any).client_locations.name}</span></>
                        )}
                        {order.scheduled_date && (
                          <> • Agendado: {formatDateTime(order.scheduled_date)}</>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 justify-end sm:justify-start">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => navigate(`/work-orders/${order.id}`)}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setSelectedOrder(order);
                          setEditDialogOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setSelectedOrder(order);
                          setDeleteDialogOpen(true);
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {totalPages > 1 && (
              <WorkOrderPagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
                itemsPerPage={ITEMS_PER_PAGE}
                totalItems={filteredOrders.length}
              />
            )}
          </CardContent>
        </Card>
      </div>

      <CreateWorkOrderDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        onSuccess={fetchWorkOrders}
      />

      {selectedOrder && (
        <EditWorkOrderDialog
          open={editDialogOpen}
          onOpenChange={setEditDialogOpen}
          workOrder={selectedOrder}
          onSuccess={fetchWorkOrders}
        />
      )}

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Eliminação</AlertDialogTitle>
            <AlertDialogDescription>
              Tem a certeza que deseja eliminar a ordem de trabalho{" "}
              <strong>{selectedOrder?.reference}</strong>? Esta ação não pode ser revertida.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSelectedOrder(null)}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}
