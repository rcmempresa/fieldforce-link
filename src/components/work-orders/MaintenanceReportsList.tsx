import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { FileText, Plus, Zap, Wind, Eye, Trash2, Download, Cog, Camera, FilePenLine } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MaintenanceReportForm } from "./MaintenanceReportForm";
import { GeneratorReportForm } from "./GeneratorReportForm";
import { InterventionReportForm } from "./InterventionReportForm";

interface MaintenanceReport {
  id: string;
  report_type: string;
  report_date: string;
  technician_name: string | null;
  status: string;
  created_at: string;
  pdf_url: string | null;
}

interface Props {
  workOrderId: string;
  canEdit: boolean;
}

export function MaintenanceReportsList({ workOrderId, canEdit }: Props) {
  const [reports, setReports] = useState<MaintenanceReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editReportId, setEditReportId] = useState<string | null>(null);
  const [newReportType, setNewReportType] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    fetchReports();
  }, [workOrderId]);

  const fetchReports = async () => {
    const { data, error } = await supabase
      .from("maintenance_reports")
      .select("id, report_type, report_date, technician_name, status, created_at, pdf_url")
      .eq("work_order_id", workOrderId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching reports:", error);
    } else {
      setReports(data || []);
    }
    setLoading(false);
  };

  const handleDelete = async (reportId: string) => {
    const { error } = await supabase
      .from("maintenance_reports")
      .delete()
      .eq("id", reportId);

    if (error) {
      toast({ title: "Erro", description: "Erro ao eliminar relatório", variant: "destructive" });
    } else {
      toast({ title: "Sucesso", description: "Relatório eliminado" });
      fetchReports();
    }
  };

  const handleCreateReport = (type: string) => {
    setNewReportType(type);
    setEditReportId(null);
    setShowForm(true);
  };

  const handleViewReport = (reportId: string, reportType: string) => {
    setEditReportId(reportId);
    setNewReportType(reportType as any);
    setShowForm(true);
  };

  const handleDownloadPdf = async (pdfUrl: string) => {
    const { data, error } = await supabase.storage
      .from("work-order-attachments")
      .createSignedUrl(pdfUrl, 300);

    if (error || !data?.signedUrl) {
      toast({ title: "Erro", description: "Não foi possível obter o PDF. O ficheiro pode não existir. Abre o relatório e gera o PDF novamente.", variant: "destructive" });
      return;
    }

    const a = document.createElement("a");
    a.href = data.signedUrl;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.click();
  };

  const closeForm = () => {
    setShowForm(false);
    setEditReportId(null);
    setNewReportType(null);
    fetchReports();
  };

  if (showForm) {
    if (newReportType === "intervention") {
      return (
        <InterventionReportForm
          workOrderId={workOrderId}
          reportId={editReportId}
          canEdit={canEdit}
          onClose={closeForm}
        />
      );
    }

    if (newReportType === "generator") {
      return (
        <GeneratorReportForm
          workOrderId={workOrderId}
          reportId={editReportId}
          canEdit={canEdit}
          onClose={closeForm}
        />
      );
    }

    return (
      <MaintenanceReportForm
        workOrderId={workOrderId}
        reportId={editReportId}
        reportType={newReportType as "electricity" | "hvac" | "cctv" | null}
        canEdit={canEdit}
        onClose={closeForm}
      />
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Relatórios de Manutenção
          </CardTitle>
          {canEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4 mr-1" />
                  Novo Relatório
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="bg-popover">
                <DropdownMenuItem onClick={() => handleCreateReport("electricity")}>
                  <Zap className="h-4 w-4 mr-2 text-yellow-500" />
                  Eletricidade
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleCreateReport("hvac")}>
                  <Wind className="h-4 w-4 mr-2 text-blue-500" />
                  Climatização
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleCreateReport("generator")}>
                  <Cog className="h-4 w-4 mr-2 text-emerald-600" />
                  Grupo Gerador
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleCreateReport("cctv")}>
                  <Camera className="h-4 w-4 mr-2 text-purple-500" />
                  CCTV
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleCreateReport("intervention")}>
                  <FilePenLine className="h-4 w-4 mr-2 text-primary" />
                  Intervenção
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex justify-center py-8">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : reports.length === 0 ? (
          <p className="text-center text-muted-foreground py-6">
            Nenhum relatório de manutenção criado
          </p>
        ) : (
          <div className="space-y-3">
            {reports.map((report) => (
              <div
                key={report.id}
                className="flex items-center justify-between rounded-lg border p-3"
              >
                <div className="flex items-center gap-3">
                  {report.report_type === "electricity" ? (
                    <Zap className="h-5 w-5 text-yellow-500" />
                  ) : report.report_type === "generator" ? (
                    <Cog className="h-5 w-5 text-emerald-600" />
                  ) : report.report_type === "cctv" ? (
                    <Camera className="h-5 w-5 text-purple-500" />
                  ) : report.report_type === "intervention" ? (
                    <FilePenLine className="h-5 w-5 text-primary" />
                  ) : (
                    <Wind className="h-5 w-5 text-blue-500" />
                  )}
                  <div>
                    <p className="font-medium text-sm">
                      {report.report_type === "electricity" ? "Eletricidade" : report.report_type === "generator" ? "Grupo Gerador" : report.report_type === "cctv" ? "CCTV" : report.report_type === "intervention" ? "Intervenção" : "Climatização"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {report.report_date
                        ? new Date(report.report_date).toLocaleDateString("pt-PT")
                        : new Date(report.created_at).toLocaleDateString("pt-PT")}
                      {report.technician_name && ` • ${report.technician_name}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={report.status === "completed" ? "default" : "secondary"}>
                    {report.status === "completed" ? "Concluído" : "Rascunho"}
                  </Badge>
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={!report.pdf_url}
                    title={report.pdf_url ? "Descarregar PDF" : "PDF não disponível"}
                    onClick={() => report.pdf_url && handleDownloadPdf(report.pdf_url)}
                  >
                    <Download className="h-4 w-4" />
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => handleViewReport(report.id, report.report_type)}>
                    <Eye className="h-4 w-4" />
                  </Button>
                  {canEdit && (
                    <Button size="icon" variant="ghost" onClick={() => handleDelete(report.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
