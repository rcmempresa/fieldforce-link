import { useCallback, useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { DataPagination } from "@/components/ui/data-pagination";
import { EquipmentHistory } from "@/components/equipments/EquipmentHistory";
import { EquipmentKnowledge } from "@/components/equipments/EquipmentKnowledge";
import { CreateEquipmentDialog } from "@/components/equipments/CreateEquipmentDialog";
import { EditEquipmentDialog } from "@/components/equipments/EditEquipmentDialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EQUIPMENT_CATEGORY_LABEL, equipmentCategoryLabel, type EquipmentCategory } from "@/lib/equipmentLabel";
import { Search, Loader2, HardDrive, MapPin, Building2, Plus, Pencil } from "lucide-react";

interface EquipmentRow {
  id: string;
  client_id: string;
  name: string;
  brand: string | null;
  model: string | null;
  manufacture_year: number | null;
  voltage?: string | null;
  power?: string | null;
  refrigerant?: string | null;
  refrigerant_charge_kg?: number | null;
  serial_number: string | null;
  location: string | null;
  location_id: string | null;
  notes: string | null;
  category: string | null;
  created_at: string;
  client_locations?: { name: string } | null;
}

interface ClientRow {
  id: string;
  name: string;
  company_name: string | null;
  address: string | null;
}

const PER_PAGE = 10;

export default function Equipments() {
  const [loading, setLoading] = useState(true);
  const [equipments, setEquipments] = useState<EquipmentRow[]>([]);
  const [clients, setClients] = useState<Record<string, ClientRow>>({});
  const [search, setSearch] = useState("");
  const [clientFilter, setClientFilter] = useState("all");
  const [catFilter, setCatFilter] = useState("all");
  const [sortBy, setSortBy] = useState("recent");
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<EquipmentRow | null>(null);
  const { toast } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    const [eqRes, clientRolesRes] = await Promise.all([
      supabase
        .from("equipments")
        .select(
          "id, client_id, name, brand, model, manufacture_year, serial_number, location, location_id, notes, category, created_at, voltage, power, refrigerant, refrigerant_charge_kg, client_locations(name)"
        )
        .order("created_at", { ascending: false }),
      supabase.from("user_roles").select("user_id").eq("role", "client"),
    ]);

    const clientIds = (clientRolesRes.data || []).map((r: any) => r.user_id);
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, name, company_name, address")
      .in("id", clientIds.length ? clientIds : ["00000000-0000-0000-0000-000000000000"]);

    const map: Record<string, ClientRow> = {};
    (profiles || []).forEach((p: any) => (map[p.id] = p));

    setClients(map);
    setEquipments((eqRes.data as any) || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const changeCategory = async (id: string, category: string) => {
    const prev = equipments;
    setEquipments((list) => list.map((e) => (e.id === id ? { ...e, category } : e)));
    const { error } = await supabase.from("equipments").update({ category }).eq("id", id);
    if (error) {
      setEquipments(prev);
      toast({ title: "Erro", description: "Não foi possível mudar a categoria", variant: "destructive" });
    } else {
      toast({ title: "Categoria atualizada" });
    }
  };

  const clientLabel = (id: string) => {
    const c = clients[id];
    if (!c) return "Cliente desconhecido";
    return c.company_name || c.name;
  };

  const clientOptions = useMemo(() => {
    const ids = Array.from(new Set(equipments.map((e) => e.client_id)));
    return ids
      .map((id) => ({ id, label: clientLabel(id) }))
      .sort((a, b) => a.label.localeCompare(b.label, "pt"));
  }, [equipments, clients]);

  const clientChoices = useMemo(
    () =>
      Object.values(clients)
        .map((c) => ({ id: c.id, label: c.company_name || c.name }))
        .sort((a, b) => a.label.localeCompare(b.label, "pt")),
    [clients]
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    let list = equipments.filter((e) => {
      if (clientFilter !== "all" && e.client_id !== clientFilter) return false;
      if (catFilter !== "all" && (e.category || "other") !== catFilter) return false;
      if (!term) return true;
      const haystack = [
        e.name,
        e.brand,
        e.model,
        e.manufacture_year ? String(e.manufacture_year) : null,
        e.serial_number,
        e.location,
        clientLabel(e.client_id),
        clients[e.client_id]?.address,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(term);
    });

    list = [...list].sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name, "pt");
      if (sortBy === "client")
        return clientLabel(a.client_id).localeCompare(clientLabel(b.client_id), "pt");
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    return list;
  }, [equipments, clients, search, clientFilter, catFilter, sortBy]);

  useEffect(() => {
    setPage(1);
  }, [search, clientFilter, catFilter, sortBy]);

  const totalPages = Math.ceil(filtered.length / PER_PAGE);
  const pageItems = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  return (
    <DashboardLayout title="Equipamentos">
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold">Equipamentos</h2>
            <p className="text-sm text-muted-foreground">
              Pesquise por cliente ou equipamento e consulte o histórico de intervenções.
            </p>
          </div>
          <Button onClick={() => setCreateOpen(true)} className="w-full sm:w-auto">
            <Plus className="mr-2 h-4 w-4" />
            Novo Equipamento
          </Button>
        </div>

        <Card>
          <CardContent className="pt-6">
            <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder="Pesquisar por nome, marca, nº série, morada ou cliente..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Select value={clientFilter} onValueChange={setClientFilter}>
                <SelectTrigger className="md:w-[240px]">
                  <SelectValue placeholder="Cliente" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os clientes</SelectItem>
                  {clientOptions.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="md:w-[180px]">
                  <SelectValue placeholder="Ordenar" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="recent">Mais recentes</SelectItem>
                  <SelectItem value="name">Nome (A-Z)</SelectItem>
                  <SelectItem value="client">Cliente (A-Z)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {["all", ...Object.keys(EQUIPMENT_CATEGORY_LABEL)].map((c) => (
                <button key={c} type="button" onClick={() => setCatFilter(c)}
                  className={`rounded-full border px-3 py-1.5 text-sm ${catFilter === c ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
                  {c === "all" ? "Todas" : equipmentCategoryLabel(c)}
                  {" "}({c === "all" ? equipments.length : equipments.filter((e) => (e.category || "other") === c).length})
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : filtered.length === 0 ? (
          <Card>
            <CardContent className="py-16 text-center text-muted-foreground">
              <HardDrive className="mx-auto mb-3 h-8 w-8 opacity-50" />
              Nenhum equipamento encontrado.
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="space-y-3">
              {pageItems.map((eq) => (
                <Card key={eq.id}>
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <CardTitle className="text-base">{eq.name}</CardTitle>
                        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Building2 className="h-3.5 w-3.5" />
                            {clientLabel(eq.client_id)}
                          </span>
                          {eq.client_locations?.name && (
                            <span className="flex items-center gap-1 font-semibold">
                              <MapPin className="h-3.5 w-3.5" />
                              {eq.client_locations.name}
                            </span>
                          )}
                          {eq.location && (
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" />
                              {eq.location}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1 px-2 text-xs"
                          onClick={() => {
                            setEditing(eq);
                            setEditOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Editar
                        </Button>
                        <Select value={eq.category || "other"} onValueChange={(v) => changeCategory(eq.id, v)}>
                          <SelectTrigger className="h-7 w-[150px] text-xs" aria-label="Categoria">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {!EQUIPMENT_CATEGORY_LABEL[(eq.category || "other") as EquipmentCategory] && (
                              <SelectItem key="legacy" value={eq.category || "other"}>{equipmentCategoryLabel(eq.category)}</SelectItem>
                            )}
                            {Object.entries(EQUIPMENT_CATEGORY_LABEL).map(([k, l]) => (
                              <SelectItem key={k} value={k}>{l}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {eq.brand && <Badge variant="secondary">{eq.brand}</Badge>}
                        {eq.model && <Badge variant="outline">{eq.model}</Badge>}
                        {eq.manufacture_year && (
                          <Badge variant="outline">Ano {eq.manufacture_year}</Badge>
                        )}
                        {eq.serial_number && (
                          <Badge variant="outline">Nº {eq.serial_number}</Badge>
                        )}
                        {eq.voltage && <Badge variant="outline">{eq.voltage}</Badge>}
                        {eq.power && <Badge variant="outline">{eq.power}</Badge>}
                        {eq.refrigerant && <Badge variant="outline">{eq.refrigerant}</Badge>}
                        {eq.refrigerant_charge_kg != null && (
                          <Badge variant="outline">Carga {String(eq.refrigerant_charge_kg).replace(".", ",")} kg</Badge>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {eq.notes && (
                      <p className="mb-3 text-sm text-muted-foreground">{eq.notes}</p>
                    )}
                    <EquipmentHistory equipmentId={eq.id} />
                    <div className="mt-3"><EquipmentKnowledge brand={eq.brand} model={eq.model} name={eq.name} /></div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <DataPagination
              currentPage={page}
              totalPages={totalPages}
              onPageChange={setPage}
              itemsPerPage={PER_PAGE}
              totalItems={filtered.length}
            />
          </>
        )}
      </div>

      <CreateEquipmentDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSuccess={load}
        clients={clientChoices}
      />

      {editing && (
        <EditEquipmentDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          equipment={editing}
          onSuccess={load}
        />
      )}
    </DashboardLayout>
  );
}
