import React, { useState, useEffect, useMemo } from 'react';
import {
  Wrench,
  Users,
  CheckCircle2,
  Clock,
  AlertTriangle,
  UserCheck,
  UserX,
  Sparkles,
  RefreshCw,
  PlusCircle,
  MapPin,
  Calendar,
  Send,
  Check,
  Filter,
  Search,
  MessageSquare,
  ShieldAlert,
  Building,
  FileText,
  ClipboardList
} from 'lucide-react';
import { UserProfile, RequestRecord, DEPARTMENTS } from '../types';
import { supabase } from '../supabase';

interface CampamentoMantenimientoProps {
  currentUser: UserProfile;
  showToast: (msg: string) => void;
  onRefreshData?: () => void;
}

interface WorkerAvailability {
  id: string;
  email: string;
  full_name: string;
  payroll_number: string;
  position: string;
  department: string;
  is_free: boolean;
  active_task?: {
    id: string;
    location: string;
    description: string;
    priority: string;
  };
  completed_count: number;
}

type TabType = 'bandeja' | 'personal' | 'mis_tareas' | 'mis_reportes' | 'nuevo';

export const CampamentoMantenimiento: React.FC<CampamentoMantenimientoProps> = ({
  currentUser,
  showToast,
  onRefreshData
}) => {
  // REGLA FUNDAMENTAL: Solo jefes y supervisores del departamento de CAMPAMENTO
  // reciben la bandeja de mantenimiento y tienen el control de asignar al personal.
  const isCampamentoBoss =
    currentUser.department === 'Campamento' &&
    ['supervisor', 'jefe_area', 'superintendente'].includes(currentUser.role);

  // Técnicos y colaboradores de Campamento (cuadrilla de campo)
  const isCampamentoTechnician =
    currentUser.department === 'Campamento' &&
    currentUser.role === 'colaborador';

  // Usuarios de otros departamentos (Mina, Planta, RH, Seguridad Industrial, etc.)
  const isExternalUser = !isCampamentoBoss && !isCampamentoTechnician;

  // Estado de la pestaña activa según el rol
  const [activeTab, setActiveTab] = useState<TabType>(() => {
    if (isCampamentoBoss) return 'bandeja';
    if (isCampamentoTechnician) return 'mis_tareas';
    return 'nuevo';
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reports, setReports] = useState<RequestRecord[]>([]);
  const [staff, setStaff] = useState<WorkerAvailability[]>([]);

  // Filtros de bandeja (solo jefes de Campamento)
  const [filterPriority, setFilterPriority] = useState<string>('TODAS');
  const [filterStatus, setFilterStatus] = useState<string>('TODOS');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Asignación de tarea
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [assignWorkerId, setAssignWorkerId] = useState<string>('');
  const [savingAssign, setSavingAssign] = useState(false);

  // Formulario de nuevo reporte
  const [newForm, setNewForm] = useState({
    unit: currentUser.unit || 'M.L.E',
    department: currentUser.department || 'Campamento',
    location: '',
    priority: 'normal' as 'normal' | 'urgente',
    description: ''
  });
  const [submittingNew, setSubmittingNew] = useState(false);

  // Resolución de tarea
  const [completionNotes, setCompletionNotes] = useState<{ [id: string]: string }>({});
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  // Cargar reportes y personal según permisos
  const loadData = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);

    try {
      // 1. Cargar solicitudes de mantenimiento
      let reqsQuery = supabase
        .from('requests')
        .select(`
          id, created_by, type, status, unit, department, area, priority, location, description,
          form, created_at, updated_at,
          profiles!requests_created_by_fkey (full_name, payroll_number, department)
        `)
        .eq('type', 'mantenimiento')
        .order('created_at', { ascending: false });

      // Si es usuario externo (no es de Campamento), solo consulta los reportes que él mismo ha creado
      if (isExternalUser) {
        reqsQuery = reqsQuery.eq('created_by', currentUser.id);
      }

      const { data: reqsData, error: reqsErr } = await reqsQuery;

      let mappedReports: RequestRecord[] = [];
      if (reqsData) {
        mappedReports = reqsData.map((r: any) => ({
          ...r,
          applicant_name: r.profiles?.full_name || r.form?.reported_by_name || 'Colaborador',
          applicant_payroll: r.profiles?.payroll_number || 'S/N',
          applicant_department: r.profiles?.department || r.department || 'General',
          assigned_worker_id: r.form?.assigned_worker_id || null,
          assigned_worker_name: r.form?.assigned_worker_name || null,
          assigned_worker_email: r.form?.assigned_worker_email || null,
          task_status:
            r.form?.task_status ||
            (r.status === 'terminado'
              ? 'terminado'
              : r.form?.assigned_worker_id
              ? 'en_proceso'
              : 'pendiente'),
          completed_at: r.form?.completed_at || null,
          completed_notes: r.form?.completed_notes || null
        }));
        setReports(mappedReports);
      }

      // 2. Cargar cuadrilla de Campamento (SOLO personal del departamento Campamento)
      if (isCampamentoBoss) {
        const { data: staffData, error: staffErr } = await supabase
          .from('employee_directory')
          .select('id, email, full_name, payroll_number, position, department, role, is_active')
          .eq('department', 'Campamento')
          .eq('role', 'colaborador')
          .eq('is_active', true)
          .order('full_name');

        if (staffData) {
          const calculatedStaff: WorkerAvailability[] = staffData.map((w: any) => {
            const activeTask = mappedReports.find(
              rep =>
                (rep.assigned_worker_email?.toLowerCase() === w.email.toLowerCase() ||
                  rep.assigned_worker_id === w.id) &&
                rep.task_status !== 'terminado' &&
                rep.status !== 'terminado'
            );

            const completedCount = mappedReports.filter(
              rep =>
                (rep.assigned_worker_email?.toLowerCase() === w.email.toLowerCase() ||
                  rep.assigned_worker_id === w.id) &&
                (rep.task_status === 'terminado' || rep.status === 'terminado')
            ).length;

            return {
              id: w.id,
              email: w.email,
              full_name: w.full_name,
              payroll_number: w.payroll_number,
              position: w.position,
              department: w.department,
              is_free: !activeTask,
              active_task: activeTask
                ? {
                    id: activeTask.id,
                    location: activeTask.location || 'Sin ubicación',
                    description: activeTask.description || 'Reparación en curso',
                    priority: activeTask.priority || 'normal'
                  }
                : undefined,
              completed_count: completedCount
            };
          });

          setStaff(calculatedStaff);
        }
      }
    } catch (err) {
      console.error('Error cargando datos de mantenimiento:', err);
      showToast('Error al conectar con la base de datos');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentUser]);

  // Filtrado de reportes en bandeja de Campamento
  const filteredReports = useMemo(() => {
    return reports.filter(r => {
      if (filterPriority !== 'TODAS' && r.priority !== filterPriority) return false;
      if (filterStatus === 'PENDIENTES' && (r.task_status === 'terminado' || r.status === 'terminado')) return false;
      if (filterStatus === 'TERMINADOS' && r.task_status !== 'terminado' && r.status !== 'terminado') return false;
      if (filterStatus === 'EN_PROCESO' && r.task_status !== 'en_proceso') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesLoc = r.location?.toLowerCase().includes(q);
        const matchesDesc = r.description?.toLowerCase().includes(q);
        const matchesApplicant = r.applicant_name?.toLowerCase().includes(q);
        const matchesWorker = r.assigned_worker_name?.toLowerCase().includes(q);
        return matchesLoc || matchesDesc || matchesApplicant || matchesWorker;
      }

      return true;
    });
  }, [reports, filterPriority, filterStatus, searchQuery]);

  // Tareas asignadas al usuario actual
  const myAssignedTasks = useMemo(() => {
    return reports.filter(
      r =>
        (r.assigned_worker_email?.toLowerCase() === currentUser.email.toLowerCase() ||
          r.assigned_worker_id === currentUser.id) &&
        r.task_status !== 'terminado' &&
        r.status !== 'terminado'
    );
  }, [reports, currentUser]);

  // Reportes creados por el usuario actual
  const myCreatedReports = useMemo(() => {
    return reports.filter(r => r.created_by === currentUser.id);
  }, [reports, currentUser]);

  // Lista de personal de Campamento LIBRE en este momento
  const freeWorkers = useMemo(() => {
    return staff.filter(w => w.is_free);
  }, [staff]);

  // Asignar reporte a un trabajador de Campamento (SOLO JEFES DE CAMPAMENTO)
  const handleAssignWorker = async (reportId: string, workerEmail: string) => {
    if (!isCampamentoBoss) {
      showToast('Solo los jefes de Campamento pueden asignar personal');
      return;
    }

    const targetWorker = staff.find(w => w.email === workerEmail);
    if (!targetWorker) {
      showToast('Selecciona un trabajador de Campamento para asignar');
      return;
    }

    setSavingAssign(true);
    try {
      const rep = reports.find(r => r.id === reportId);
      const updatedForm = {
        ...(rep?.form || {}),
        assigned_worker_id: targetWorker.id,
        assigned_worker_name: targetWorker.full_name,
        assigned_worker_email: targetWorker.email,
        assigned_at: new Date().toISOString(),
        assigned_by_name: currentUser.full_name,
        task_status: 'en_proceso'
      };

      const { error } = await supabase
        .from('requests')
        .update({
          status: 'en_proceso',
          form: updatedForm
        })
        .eq('id', reportId);

      if (error) {
        showToast('Error al asignar tarea: ' + error.message);
      } else {
        showToast(`✅ Tarea asignada a ${targetWorker.full_name}. Su estado ahora es OCUPADO.`);
        setSelectedReportId(null);
        setAssignWorkerId('');
        await loadData();
        if (onRefreshData) onRefreshData();
      }
    } catch {
      showToast('Error de conexión');
    } finally {
      setSavingAssign(false);
    }
  };

  // Auto-asignar al primer personal LIBRE de Campamento
  const handleAutoAssign = async (reportId: string) => {
    if (!isCampamentoBoss) {
      showToast('Solo los jefes de Campamento pueden asignar personal');
      return;
    }

    if (freeWorkers.length === 0) {
      showToast('⚠️ Todo el personal de Campamento está ocupado en este momento');
      return;
    }

    const firstFree = freeWorkers[0];
    await handleAssignWorker(reportId, firstFree.email);
  };

  // Marcar tarea como TERMINADA por el técnico
  const handleMarkAsCompleted = async (reportId: string) => {
    setResolvingId(reportId);
    try {
      const rep = reports.find(r => r.id === reportId);
      const notes = completionNotes[reportId]?.trim() || 'Reparación y atención completada con éxito';

      const updatedForm = {
        ...(rep?.form || {}),
        task_status: 'terminado',
        completed_at: new Date().toISOString(),
        completed_by: currentUser.full_name,
        completed_notes: notes
      };

      const { error: reqErr } = await supabase
        .from('requests')
        .update({
          status: 'terminado',
          form: updatedForm
        })
        .eq('id', reportId);

      // Actualizar también en maintenance_reports si existe
      await supabase
        .from('maintenance_reports')
        .update({
          resolution_notes: notes,
          resolved_at: new Date().toISOString()
        })
        .eq('request_id', reportId);

      if (reqErr) {
        showToast('Error al finalizar tarea: ' + reqErr.message);
      } else {
        showToast('🎉 ¡Tarea terminada exitosamente! Tu estado ahora es LIBRE.');
        await loadData();
        if (onRefreshData) onRefreshData();
      }
    } catch {
      showToast('Error de conexión');
    } finally {
      setResolvingId(null);
    }
  };

  // Enviar nuevo reporte
  const handleCreateNewReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.location.trim() || !newForm.description.trim()) {
      showToast('Ingresa la ubicación y la descripción de la anomalía');
      return;
    }

    setSubmittingNew(true);
    try {
      const { data, error } = await supabase
        .from('requests')
        .insert({
          created_by: currentUser.id,
          type: 'mantenimiento',
          status: 'pendiente',
          unit: newForm.unit,
          department: newForm.department,
          location: newForm.location.trim(),
          priority: newForm.priority,
          description: newForm.description.trim(),
          form: {
            reported_by_name: currentUser.full_name,
            reported_by_payroll: currentUser.payroll_number,
            task_status: 'pendiente'
          }
        })
        .select()
        .single();

      if (error) {
        showToast('Error al enviar reporte: ' + error.message);
      } else {
        showToast('✅ Reporte enviado a la jefatura de Campamento');
        setNewForm({
          unit: currentUser.unit || 'M.L.E',
          department: currentUser.department || 'Campamento',
          location: '',
          priority: 'normal',
          description: ''
        });
        await loadData();
        if (onRefreshData) onRefreshData();

        if (isCampamentoBoss) {
          setActiveTab('bandeja');
        } else {
          setActiveTab('mis_reportes');
        }
      }
    } catch {
      showToast('Error de conexión');
    } finally {
      setSubmittingNew(false);
    }
  };

  return (
    <div className="campamento-mantenimiento-view">
      {/* Encabezado Principal */}
      <div className="section-head" style={{ marginBottom: 18 }}>
        <div>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Wrench color="#0284c7" size={26} />
            {isCampamentoBoss
              ? 'Gestión y Despacho de Mantenimiento (Campamento)'
              : 'Reporte de Mantenimiento a Campamento'}
          </h2>
          <p>
            {isCampamentoBoss
              ? 'Control exclusivo de Campamento: recepción de fallas, monitoreo de disponibilidad y despacho de cuadrilla libre.'
              : 'Solicitud de atención a habitaciones e instalaciones generales en Campamento.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button
            className="btn ghost btn-sm"
            onClick={() => loadData(true)}
            disabled={refreshing}
            style={{ gap: 6 }}
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
            {refreshing ? 'Actualizando...' : 'Refrescar'}
          </button>
        </div>
      </div>

      {/* AVISO DE CANALIZACIÓN PARA USUARIOS DE OTRAS ÁREAS (RH, MINA, PLANTA, ETC.) */}
      {!isCampamentoBoss && (
        <div
          style={{
            background: '#f0f9ff',
            border: '1px solid #bae6fd',
            borderRadius: 12,
            padding: '14px 18px',
            marginBottom: 20,
            display: 'flex',
            alignItems: 'center',
            gap: 14
          }}
        >
          <Building size={24} color="#0284c7" style={{ flexShrink: 0 }} />
          <div style={{ fontSize: 13, color: '#0369a1', lineHeight: 1.5 }}>
            <strong>Canalización Exclusiva a Campamento:</strong> Todos los reportes de mantenimiento llegan directa y exclusivamente a los supervisores de <strong>Campamento</strong>. Únicamente la jefatura de Campamento tiene el control para despachar al personal técnico disponible de su cuadrilla.
          </div>
        </div>
      )}

      {/* Tarjetas Resumen de Cuadrilla (SOLO JEFES DE CAMPAMENTO) */}
      {isCampamentoBoss && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 14,
            marginBottom: 20
          }}
        >
          <div className="card pad" style={{ borderLeft: '4px solid #0284c7' }}>
            <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase' }}>
              Cuadrilla Campamento
            </div>
            <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--navy-950)', marginTop: 4 }}>
              {staff.length}
            </div>
            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
              Colaboradores de Campamento
            </div>
          </div>

          <div className="card pad" style={{ borderLeft: '4px solid #16a34a' }}>
            <div style={{ fontSize: 12, color: '#15803d', fontWeight: 700, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#16a34a', display: 'inline-block' }} />
              Personal Libre
            </div>
            <div style={{ fontSize: 26, fontWeight: 800, color: '#15803d', marginTop: 4 }}>
              {freeWorkers.length}
            </div>
            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
              Listos para asignación inmediata
            </div>
          </div>

          <div className="card pad" style={{ borderLeft: '4px solid #dc2626' }}>
            <div style={{ fontSize: 12, color: '#b91c1c', fontWeight: 700, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#dc2626', display: 'inline-block' }} />
              Personal Ocupado
            </div>
            <div style={{ fontSize: 26, fontWeight: 800, color: '#b91c1c', marginTop: 4 }}>
              {staff.length - freeWorkers.length}
            </div>
            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
              Atendiendo órdenes de trabajo
            </div>
          </div>

          <div className="card pad" style={{ borderLeft: '4px solid #7e22ce' }}>
            <div style={{ fontSize: 12, color: '#7e22ce', fontWeight: 700, textTransform: 'uppercase' }}>
              Reportes por Atender
            </div>
            <div style={{ fontSize: 26, fontWeight: 800, color: '#7e22ce', marginTop: 4 }}>
              {reports.filter(r => r.task_status !== 'terminado' && r.status !== 'terminado').length}
            </div>
            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
              {reports.filter(r => r.priority === 'urgente' && r.task_status !== 'terminado').length} urgentes
            </div>
          </div>
        </div>
      )}

      {/* Barra de Pestañas con Control de Acceso Estricto */}
      <div style={{ display: 'flex', gap: 10, borderBottom: '2px solid #e2e8f0', marginBottom: 20, flexWrap: 'wrap' }}>
        {/* Pestañas EXCLUSIVAS de Jefes de Campamento */}
        {isCampamentoBoss && (
          <>
            <button
              onClick={() => setActiveTab('bandeja')}
              style={{
                padding: '10px 18px',
                border: 'none',
                background: 'none',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: 14,
                color: activeTab === 'bandeja' ? '#071754' : '#64748b',
                borderBottom: activeTab === 'bandeja' ? '3px solid #071754' : '3px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              <ClipboardList size={16} /> Bandeja de Despacho ({reports.filter(r => r.task_status !== 'terminado' && r.status !== 'terminado').length})
            </button>

            <button
              onClick={() => setActiveTab('personal')}
              style={{
                padding: '10px 18px',
                border: 'none',
                background: 'none',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: 14,
                color: activeTab === 'personal' ? '#071754' : '#64748b',
                borderBottom: activeTab === 'personal' ? '3px solid #071754' : '3px solid transparent',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              <Users size={16} /> Disponibilidad Cuadrilla ({freeWorkers.length} Libres / {staff.length - freeWorkers.length} Ocupados)
            </button>
          </>
        )}

        {/* Pestaña para Técnicos con Tareas Asignadas */}
        {(isCampamentoTechnician || myAssignedTasks.length > 0) && (
          <button
            onClick={() => setActiveTab('mis_tareas')}
            style={{
              padding: '10px 18px',
              border: 'none',
              background: 'none',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: 14,
              color: activeTab === 'mis_tareas' ? '#15803d' : '#64748b',
              borderBottom: activeTab === 'mis_tareas' ? '3px solid #15803d' : '3px solid transparent',
              display: 'flex',
              alignItems: 'center',
              gap: 8
            }}
          >
            <Wrench size={16} /> Mis Órdenes Asignadas ({myAssignedTasks.length})
          </button>
        )}

        {/* Pestaña de Nuevo Reporte (para todos los usuarios) */}
        <button
          onClick={() => setActiveTab('nuevo')}
          style={{
            padding: '10px 18px',
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: 14,
            color: activeTab === 'nuevo' ? '#071754' : '#64748b',
            borderBottom: activeTab === 'nuevo' ? '3px solid #071754' : '3px solid transparent',
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          <PlusCircle size={16} /> Levantar Nuevo Reporte
        </button>

        {/* Pestaña para ver mis reportes levantados */}
        {myCreatedReports.length > 0 && (
          <button
            onClick={() => setActiveTab('mis_reportes')}
            style={{
              padding: '10px 18px',
              border: 'none',
              background: 'none',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: 14,
              color: activeTab === 'mis_reportes' ? '#071754' : '#64748b',
              borderBottom: activeTab === 'mis_reportes' ? '3px solid #071754' : '3px solid transparent',
              display: 'flex',
              alignItems: 'center',
              gap: 8
            }}
          >
            <FileText size={16} /> Mis Reportes Solicitados ({myCreatedReports.length})
          </button>
        )}
      </div>

      {/* PESTAÑA 1: BANDEJA DE DESPACHO (EXCLUSIVA DE JEFES DE CAMPAMENTO) */}
      {isCampamentoBoss && activeTab === 'bandeja' && (
        <div>
          {/* Filtros */}
          <div className="card pad" style={{ marginBottom: 18, background: '#fff' }}>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ flex: 1, minWidth: 260, position: 'relative' }}>
                <Search size={18} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
                <input
                  className="input"
                  style={{ paddingLeft: 38 }}
                  placeholder="Buscar por ubicación (habitación, casa), desperfecto o solicitante..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />
              </div>

              <div style={{ minWidth: 160 }}>
                <select
                  className="select"
                  value={filterPriority}
                  onChange={e => setFilterPriority(e.target.value)}
                  style={{ fontWeight: 600 }}
                >
                  <option value="TODAS">Todas las prioridades</option>
                  <option value="urgente">Solo Urgentes</option>
                  <option value="normal">Normal</option>
                </select>
              </div>

              <div style={{ minWidth: 180 }}>
                <select
                  className="select"
                  value={filterStatus}
                  onChange={e => setFilterStatus(e.target.value)}
                  style={{ fontWeight: 600 }}
                >
                  <option value="TODOS">Todos los estados</option>
                  <option value="PENDIENTES">Pendientes de atención</option>
                  <option value="EN_PROCESO">En atención por cuadrilla</option>
                  <option value="TERMINADOS">Terminados</option>
                </select>
              </div>
            </div>
          </div>

          {/* Listado de Reportes de Campamento */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {filteredReports.length === 0 ? (
              <div className="card pad" style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
                <CheckCircle2 size={40} style={{ opacity: 0.5, margin: '0 auto 12px', color: '#16a34a' }} />
                <p style={{ margin: 0, fontWeight: 700, fontSize: 16 }}>No hay reportes que requieran atención con estos filtros.</p>
                <p style={{ fontSize: 13, marginTop: 4 }}>Todas las órdenes de trabajo de Campamento están al día.</p>
              </div>
            ) : (
              filteredReports.map(rep => {
                const isUrgent = rep.priority === 'urgente';
                const isCompleted = rep.task_status === 'terminado' || rep.status === 'terminado';
                const isInProgress = rep.task_status === 'en_proceso' || rep.status === 'en_proceso';
                const isPending = !isCompleted && !isInProgress;

                return (
                  <div
                    key={rep.id}
                    className="card pad"
                    style={{
                      borderLeft: isUrgent ? '5px solid #dc2626' : isCompleted ? '5px solid #16a34a' : '5px solid #0284c7',
                      background: isUrgent && isPending ? '#fffafa' : '#fff'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
                      <div style={{ flex: 1, minWidth: 280 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                          <span
                            className="badge"
                            style={{
                              background: isUrgent ? '#fee2e2' : '#f1f5f9',
                              color: isUrgent ? '#dc2626' : '#475569',
                              fontWeight: 800,
                              fontSize: 11
                            }}
                          >
                            {isUrgent ? 'URGENTE' : 'NORMAL'}
                          </span>

                          <span
                            className="badge"
                            style={{
                              background: isCompleted ? '#dcfce7' : isInProgress ? '#e0f2fe' : '#fef3c7',
                              color: isCompleted ? '#15803d' : isInProgress ? '#0369a1' : '#b45309',
                              fontWeight: 800,
                              fontSize: 11
                            }}
                          >
                            {isCompleted ? 'TERMINADO' : isInProgress ? 'EN ATENCIÓN' : 'PENDIENTE DE ASIGNACIÓN'}
                          </span>

                          <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                            {new Date(rep.created_at).toLocaleDateString('es-MX')} a las{' '}
                            {new Date(rep.created_at).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>

                        <h3 style={{ margin: '0 0 6px', fontSize: 17, color: 'var(--navy-950)', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <MapPin size={18} color="#0284c7" />
                          {rep.location}
                        </h3>

                        <p style={{ margin: '0 0 8px', fontSize: 14, color: '#334155', lineHeight: 1.5 }}>
                          {rep.description}
                        </p>

                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                          Solicitado por: <strong>{rep.applicant_name}</strong> (Nómina: {rep.applicant_payroll} · {rep.applicant_department})
                        </div>

                        {/* Técnico de Campamento Asignado */}
                        {rep.assigned_worker_name && (
                          <div style={{ marginTop: 8, padding: '6px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                            <UserCheck size={16} color="#0284c7" />
                            <span>
                              Personal de Campamento asignado: <strong>{rep.assigned_worker_name}</strong>
                              {rep.task_status === 'en_proceso' && <span style={{ color: '#0369a1', marginLeft: 6 }}>(En servicio 🔴)</span>}
                            </span>
                          </div>
                        )}

                        {/* Notas de finalización */}
                        {isCompleted && rep.completed_notes && (
                          <div style={{ marginTop: 8, padding: '8px 12px', background: '#f0fdf4', borderRadius: 8, border: '1px solid #bbf7d0', fontSize: 12, color: '#166534' }}>
                            <strong>Solución efectuada:</strong> {rep.completed_notes}
                          </div>
                        )}
                      </div>

                      {/* Panel de Asignación Exclusivo de Jefes de Campamento */}
                      {!isCompleted && (
                        <div style={{ minWidth: 280, background: '#f8fafc', padding: 12, borderRadius: 10, border: '1px solid #e2e8f0' }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--navy-950)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Users size={16} color="#0284c7" /> Despachar Personal de Campamento
                          </div>

                          {/* 1-Click Auto-asignar al primer libre */}
                          {isPending && freeWorkers.length > 0 && (
                            <button
                              className="btn primary btn-sm"
                              style={{ width: '100%', marginBottom: 8, background: '#0284c7', borderColor: '#0284c7', gap: 6, fontWeight: 700 }}
                              disabled={savingAssign}
                              onClick={() => handleAutoAssign(rep.id)}
                            >
                              <Sparkles size={14} /> Auto-asignar a {freeWorkers[0].full_name.split(' ')[0]} (🟢 Libre)
                            </button>
                          )}

                          {/* Selector manual de cuadrilla */}
                          <div style={{ display: 'flex', gap: 6 }}>
                            <select
                              className="select"
                              style={{ fontSize: 12, padding: '6px 10px', flex: 1 }}
                              value={selectedReportId === rep.id ? assignWorkerId : ''}
                              onChange={e => {
                                setSelectedReportId(rep.id);
                                setAssignWorkerId(e.target.value);
                              }}
                            >
                              <option value="">Seleccionar de cuadrilla...</option>
                              {staff.map(w => (
                                <option key={w.id} value={w.email}>
                                  [{w.is_free ? 'Libre' : 'Ocupado'}] {w.full_name}
                                </option>
                              ))}
                            </select>

                            <button
                              className="btn secondary btn-sm"
                              style={{ padding: '6px 12px' }}
                              disabled={savingAssign || selectedReportId !== rep.id || !assignWorkerId}
                              onClick={() => handleAssignWorker(rep.id, assignWorkerId)}
                            >
                              Asignar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* PESTAÑA 2: ESTADO DE LA CUADRILLA (EXCLUSIVA DE JEFES DE CAMPAMENTO) */}
      {isCampamentoBoss && activeTab === 'personal' && (
        <div>
          <div className="section-head" style={{ marginBottom: 14 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 17, color: 'var(--navy-950)' }}>
                Disponibilidad de la Cuadrilla de Campamento
              </h3>
              <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
                Monitoreo en tiempo real de colaboradores de Campamento libres para asignación inmediata.
              </p>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 14 }}>
            {staff.map(worker => (
              <div
                key={worker.id}
                className="card pad"
                style={{
                  borderLeft: worker.is_free ? '5px solid #16a34a' : '5px solid #dc2626',
                  background: '#fff'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: 15, color: 'var(--navy-950)' }}>{worker.full_name}</h4>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      Nómina: {worker.payroll_number} · {worker.position}
                    </div>
                  </div>

                  <span
                    className="badge"
                    style={{
                      background: worker.is_free ? '#dcfce7' : '#fee2e2',
                      color: worker.is_free ? '#15803d' : '#b91c1c',
                      fontWeight: 800,
                      fontSize: 11
                    }}
                  >
                    {worker.is_free ? 'LIBRE' : 'OCUPADO'}
                  </span>
                </div>

                {worker.is_free ? (
                  <div style={{ fontSize: 12, color: '#15803d', display: 'flex', alignItems: 'center', gap: 6, marginTop: 10 }}>
                    <UserCheck size={16} /> Disponible para nueva orden de trabajo
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: '#b91c1c', background: '#fff5f5', padding: '8px 10px', borderRadius: 6, border: '1px solid #fed7d7', marginTop: 10 }}>
                    <strong>Atendiendo:</strong> {worker.active_task?.location}
                    <div style={{ fontSize: 11, color: '#4a5568', marginTop: 2 }}>{worker.active_task?.description}</div>
                  </div>
                )}

                <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--muted)' }}>
                  <span>Área: {worker.department}</span>
                  <span><strong>{worker.completed_count}</strong> tareas concluidas</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PESTAÑA 3: MIS ÓRDENES ASIGNADAS (PARA TÉCNICOS DE CAMPAMENTO) */}
      {(isCampamentoTechnician || myAssignedTasks.length > 0) && activeTab === 'mis_tareas' && (
        <div>
          <div className="section-head" style={{ marginBottom: 14 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 17, color: 'var(--navy-950)' }}>
                Órdenes de Trabajo Asignadas a Ti
              </h3>
              <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
                Revisa las fallas asignadas por tu jefatura. Al terminar, agrega tus notas y marca como concluido para liberar tu estatus.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {myAssignedTasks.length === 0 ? (
              <div className="card pad" style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
                <CheckCircle2 size={40} style={{ opacity: 0.5, margin: '0 auto 12px', color: '#16a34a' }} />
                <p style={{ margin: 0, fontWeight: 700, fontSize: 16 }}>¡No tienes órdenes de trabajo activas!</p>
                <p style={{ fontSize: 13, marginTop: 4 }}>Tu estatus actual en la cuadrilla de Campamento es 🟢 <strong>LIBRE</strong>.</p>
              </div>
            ) : (
              myAssignedTasks.map(task => (
                <div
                  key={task.id}
                  className="card pad"
                  style={{ borderLeft: task.priority === 'urgente' ? '5px solid #dc2626' : '5px solid #0284c7' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
                    <div style={{ flex: 1, minWidth: 280 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                        <span
                          className="badge"
                          style={{
                            background: task.priority === 'urgente' ? '#fee2e2' : '#f1f5f9',
                            color: task.priority === 'urgente' ? '#dc2626' : '#475569',
                            fontWeight: 800,
                            fontSize: 11
                          }}
                        >
                          {task.priority === 'urgente' ? 'URGENTE' : 'NORMAL'}
                        </span>
                        <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                          Asignada a ti por jefatura de Campamento
                        </span>
                      </div>

                      <h3 style={{ margin: '0 0 6px', fontSize: 18, color: 'var(--navy-950)', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <MapPin size={20} color="#0284c7" />
                        {task.location}
                      </h3>

                      <p style={{ margin: '0 0 10px', fontSize: 14, color: '#334155', lineHeight: 1.5 }}>
                        {task.description}
                      </p>

                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                        Reportado por: <strong>{task.applicant_name}</strong> ({task.applicant_department})
                      </div>
                    </div>

                    {/* Botón de Terminado */}
                    <div style={{ minWidth: 280, background: '#f8fafc', padding: 14, borderRadius: 10, border: '1px solid #e2e8f0' }}>
                      <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', display: 'block', marginBottom: 4 }}>
                        Notas de solución / Reparación efectuada:
                      </label>
                      <input
                        className="input"
                        style={{ fontSize: 12, marginBottom: 10 }}
                        placeholder="Ej: Se cambió empaque de regadera y chapa"
                        value={completionNotes[task.id] || ''}
                        onChange={e => setCompletionNotes({ ...completionNotes, [task.id]: e.target.value })}
                      />

                      <button
                        className="btn primary"
                        style={{ width: '100%', background: '#16a34a', borderColor: '#16a34a', gap: 8, fontWeight: 800 }}
                        disabled={resolvingId === task.id}
                        onClick={() => handleMarkAsCompleted(task.id)}
                      >
                        <Check size={18} />
                        {resolvingId === task.id ? 'Guardando...' : 'Marcar como Terminado'}
                      </button>
                      <div style={{ fontSize: 10.5, color: 'var(--muted)', textAlign: 'center', marginTop: 4 }}>
                        Al dar clic, tu estado en Campamento cambiará de vuelta a LIBRE.
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* PESTAÑA 4: MIS REPORTES SOLICITADOS (PARA CUALQUIER USUARIO QUE HAYA REPORTADO UNA FALLA) */}
      {activeTab === 'mis_reportes' && (
        <div>
          <div className="section-head" style={{ marginBottom: 14 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 17, color: 'var(--navy-950)' }}>
                Tus Reportes de Mantenimiento Enviados a Campamento
              </h3>
              <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
                Consulta el estado de atención y el técnico asignado por la jefatura de Campamento.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {myCreatedReports.length === 0 ? (
              <div className="card pad" style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
                <FileText size={40} style={{ opacity: 0.5, margin: '0 auto 12px' }} />
                <p style={{ margin: 0, fontWeight: 700, fontSize: 16 }}>No has enviado reportes de mantenimiento aún.</p>
                <p style={{ fontSize: 13, marginTop: 4 }}>Si detectas alguna falla en habitaciones o áreas de campamento, puedes levantar un reporte.</p>
              </div>
            ) : (
              myCreatedReports.map(rep => {
                const isCompleted = rep.task_status === 'terminado' || rep.status === 'terminado';
                const isInProgress = rep.task_status === 'en_proceso' || rep.status === 'en_proceso';

                return (
                  <div
                    key={rep.id}
                    className="card pad"
                    style={{
                      borderLeft: isCompleted ? '5px solid #16a34a' : isInProgress ? '5px solid #0284c7' : '5px solid #f59e0b'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                          <span
                            className="badge"
                            style={{
                              background: isCompleted ? '#dcfce7' : isInProgress ? '#e0f2fe' : '#fef3c7',
                              color: isCompleted ? '#15803d' : isInProgress ? '#0369a1' : '#b45309',
                              fontWeight: 800,
                              fontSize: 11
                            }}
                          >
                            {isCompleted
                              ? 'ATENCIÓN TERMINADA'
                              : isInProgress
                              ? 'EN ATENCIÓN POR CUADRILLA'
                              : 'RECIBIDO EN CAMPAMENTO (PENDIENTE)'}
                          </span>
                          <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                            {new Date(rep.created_at).toLocaleDateString('es-MX')}
                          </span>
                        </div>

                        <h3 style={{ margin: '0 0 6px', fontSize: 17, color: 'var(--navy-950)', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <MapPin size={18} color="#0284c7" />
                          {rep.location}
                        </h3>

                        <p style={{ margin: '0 0 8px', fontSize: 14, color: '#334155' }}>
                          {rep.description}
                        </p>

                        {rep.assigned_worker_name && (
                          <div style={{ fontSize: 12, color: '#0369a1', marginTop: 4 }}>
                            Técnico de Campamento asignado: <strong>{rep.assigned_worker_name}</strong>
                          </div>
                        )}

                        {isCompleted && rep.completed_notes && (
                          <div style={{ marginTop: 8, padding: '8px 12px', background: '#f0fdf4', borderRadius: 8, border: '1px solid #bbf7d0', fontSize: 12, color: '#166534' }}>
                            <strong>Solución efectuada:</strong> {rep.completed_notes}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* PESTAÑA 5: LEVANTAR NUEVO REPORTE (DISPONIBLE PARA TODOS) */}
      {activeTab === 'nuevo' && (
        <div className="card form-card" style={{ maxWidth: 720, margin: '0 auto' }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 18, color: 'var(--navy-950)' }}>
            Levantar Solicitud de Mantenimiento a Campamento
          </h3>
          <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: -10, marginBottom: 18 }}>
            Al enviarlo, llegará automáticamente a la jefatura de <strong>Campamento</strong> para su asignación al personal técnico disponible.
          </p>

          <form onSubmit={handleCreateNewReport}>
            <div className="form-grid">
              <div className="field span-6">
                <label>Unidad de negocio</label>
                <input className="input" type="text" value={newForm.unit} readOnly disabled />
              </div>

              <div className="field span-6">
                <label>Prioridad del reporte *</label>
                <select
                  className="select"
                  value={newForm.priority}
                  onChange={e => setNewForm({ ...newForm, priority: e.target.value as any })}
                >
                  <option value="normal">Normal</option>
                  <option value="urgente">Urgente (Afecta habitabilidad / seguridad)</option>
                </select>
              </div>

              <div className="field span-6">
                <label>Departamento o Área solicitante *</label>
                <select
                  className="select"
                  value={newForm.department}
                  onChange={e => setNewForm({ ...newForm, department: e.target.value })}
                >
                  {DEPARTMENTS.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              <div className="field span-6">
                <label>Ubicación exacta de la falla en Campamento *</label>
                <input
                  className="input"
                  required
                  placeholder="Ej: Habitación 204, Casa 51, Baños generales, Comedor"
                  value={newForm.location}
                  onChange={e => setNewForm({ ...newForm, location: e.target.value })}
                />
              </div>

              <div className="field span-12">
                <label>Descripción detallada de la anomalía o trabajo requerido *</label>
                <textarea
                  className="input"
                  required
                  rows={4}
                  placeholder="Describe la falla observada (ej. Fuga de agua en lavabo, no enciende aire acondicionado, chapa de puerta rota)..."
                  value={newForm.description}
                  onChange={e => setNewForm({ ...newForm, description: e.target.value })}
                />
              </div>
            </div>

            <div className="form-actions" style={{ marginTop: 20 }}>
              <button
                className="btn primary"
                type="submit"
                disabled={submittingNew}
                style={{ gap: 8 }}
              >
                <Send size={16} />
                {submittingNew ? 'Canalizando reporte a Campamento...' : 'Enviar Reporte a Campamento'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
