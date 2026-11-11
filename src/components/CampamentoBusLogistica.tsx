import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Bus,
  Users,
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Search,
  Filter,
  RefreshCw,
  Printer,
  Download,
  Mail,
  Send,
  Copy,
  X,
  ArrowRight,
  ShieldCheck,
  Palmtree,
  UserCheck,
  ChevronRight,
  Sparkles,
  Info,
  PlusCircle,
  Building2,
  CalendarCheck,
  BedDouble,
  Layers,
  FileText,
  MessageCircle,
  ExternalLink,
  RotateCcw,
  UserPlus,
  Zap,
  QrCode,
  Target,
  LogIn,
  Check,
  CheckCheck,
  FileEdit
} from 'lucide-react';
import { UserProfile, RequestRecord, BUS_ROUTES, BusRouteInfo } from '../types';
import { supabase } from '../supabase';
import { useActiveBusRoutes } from '../utils/routesManager';
import { BusRoutesManagerModal } from './BusRoutesManagerModal';
import { QRModal } from './QRModal';
import { CorporateConfirmModal } from './CorporateConfirmModal';
import { isPassMatchingBusRoute, getStopsForDestination, OFFICIAL_CITIES_FOR_FORM } from '../utils/busStopsCatalog';

interface CampamentoBusLogisticaProps {
  currentUser: UserProfile;
  showToast: (msg: string) => void;
}

interface ActiveDrag {
  pass: RequestRecord;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  moved: boolean;
  width: number;
  height: number;
  grabOffsetX: number;
  grabOffsetY: number;
}

export const CampamentoBusLogistica: React.FC<CampamentoBusLogisticaProps> = ({
  currentUser,
  showToast
}) => {
  // Navegación de vistas principales de Campamento
  const [mainTab, setMainTab] = useState<'camiones' | 'censo_descansos' | 'relevos_jueves'>('camiones');

  const [selectedBusId, setSelectedBusId] = useState<string>('camion_1_dgo');
  const [tripDirection, setTripDirection] = useState<'salida' | 'regreso'>('salida');
  const [activeRunRole, setActiveRunRole] = useState<'A' | 'B' | 'C'>('A');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [approvedPasses, setApprovedPasses] = useState<RequestRecord[]>([]);

  // Filtros de Camiones
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterRole, setFilterRole] = useState<string>('TODOS');
  const [filterScope, setFilterScope] = useState<'sugeridos' | 'todos'>('sugeridos');
  const [showArchived, setShowArchived] = useState<boolean>(false);

  // Filtros de Censo de Personal en Descanso (Roles A, B y C)
  const [censoFilterRole, setCensoFilterRole] = useState<string>('TODOS');
  const [censoFilterType, setCensoFilterType] = useState<string>('TODOS');
  const [censoSearch, setCensoSearch] = useState<string>('');

  // Filtros de Reingresos de la Semana (Relevo de Jueves)
  const [relevoIncomingRole, setRelevoIncomingRole] = useState<string>('AUTO');
  const [relevoSearch, setRelevoSearch] = useState<string>('');
  const [relevoFilterCity, setRelevoFilterCity] = useState<string>('TODAS');
  const [relevoFilterSeatStatus, setRelevoFilterSeatStatus] = useState<string>('TODOS');

  // Selección para Drag & Drop y Click-to-Assign
  const [draggedPass, setDraggedPass] = useState<RequestRecord | null>(null);
  const [selectedPassForSeat, setSelectedPassForSeat] = useState<RequestRecord | null>(null);
  const [dropTargetSeat, setDropTargetSeat] = useState<number | null>(null);
  const [processingSeat, setProcessingSeat] = useState<boolean>(false);

  // Física de Arrastre fluida con inercia e inclinación (inspirado en Shredder - React Bits)
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);
  const activeDragRef = useRef<ActiveDrag | null>(null);
  activeDragRef.current = activeDrag;

  // Modal de Manifiesto para Impresión
  const [showManifest, setShowManifest] = useState<boolean>(false);
  const [manifestShowOnlyOccupied, setManifestShowOnlyOccupied] = useState<boolean>(true);
  // Modal de Envío por Correo a SEPMISA (Pruebas con partidagarciaemiliano1@gmail.com)
  const [showEmailModal, setShowEmailModal] = useState<boolean>(false);
  const [sepmisaEmail, setSepmisaEmail] = useState<string>('partidagarciaemiliano1@gmail.com');
  const [emailCopied, setEmailCopied] = useState<boolean>(false);
  // Modal de Gestión (Agregar / Eliminar Rutas)
  const [showRouteManager, setShowRouteManager] = useState<boolean>(false);

  // Modal de Pasajero de Última Hora (Salida Momentánea)
  const [showLastMinuteModal, setShowLastMinuteModal] = useState<boolean>(false);
  const [lastMinutePayroll, setLastMinutePayroll] = useState<string>('');
  const [lastMinuteName, setLastMinuteName] = useState<string>('');
  const [lastMinutePosition, setLastMinutePosition] = useState<string>('');
  const [lastMinuteDepartment, setLastMinuteDepartment] = useState<string>('Mina');
  const [lastMinuteRole, setLastMinuteRole] = useState<'A' | 'B' | 'C'>('A');
  const [lastMinuteDestination, setLastMinuteDestination] = useState<string>('Durango');
  const [lastMinuteDropoff, setLastMinuteDropoff] = useState<string>('');
  const [lastMinuteCustomDropoff, setLastMinuteCustomDropoff] = useState<string>('');
  const [lastMinuteReasonType, setLastMinuteReasonType] = useState<string>('Salida Momentánea');
  const [lastMinuteNote, setLastMinuteNote] = useState<string>('SALIDA MOMENTÁNEA — Registrado de última hora por Campamento');
  const [lastMinuteSeatTarget, setLastMinuteSeatTarget] = useState<'auto' | 'specific' | 'unseated'>('auto');
  const [lastMinuteSpecificSeat, setLastMinuteSpecificSeat] = useState<string>('');
  const [lastMinuteMarkBoarded, setLastMinuteMarkBoarded] = useState<boolean>(true);
  const [searchingEmployee, setSearchingEmployee] = useState<boolean>(false);
  const [employeeSearchResults, setEmployeeSearchResults] = useState<any[]>([]);
  const [foundEmployee, setFoundEmployee] = useState<any | null>(null);
  const [savingLastMinute, setSavingLastMinute] = useState<boolean>(false);
  const [selectedQRPass, setSelectedQRPass] = useState<RequestRecord | null>(null);

  // Modal de confirmación corporativo (reemplaza alertas nativas del navegador)
  const [confirmDialogConfig, setConfirmDialogConfig] = useState<{
    isOpen: boolean;
    title: string;
    subtitle?: string;
    message: string;
    notes?: string[];
    confirmText?: string;
    cancelText?: string;
    type?: 'primary' | 'success' | 'warning' | 'danger' | 'info';
    iconType?: 'bus' | 'check' | 'warning' | 'refresh' | 'trash' | 'info';
    onConfirm: () => void | Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {}
  });

  // Rutas activas dinámicas (sincronizadas entre Campamento y Pases de Salida)
  const activeRoutes = useActiveBusRoutes();

  const selectedBus = useMemo<BusRouteInfo>(() => {
    return activeRoutes.find(b => b.id === selectedBusId) || activeRoutes[0] || BUS_ROUTES[0];
  }, [selectedBusId, activeRoutes]);

  // Si la ruta seleccionada fue eliminada, seleccionar la primera ruta activa disponible
  useEffect(() => {
    if (activeRoutes.length > 0 && !activeRoutes.some(r => r.id === selectedBusId)) {
      setSelectedBusId(activeRoutes[0].id);
    }
  }, [activeRoutes, selectedBusId]);

  // Unidades hermanas que cubren el mismo destino (ej. 1er y 2do camión a Durango)
  const sisterBuses = useMemo(() => {
    return activeRoutes.filter(
      b => b.id !== selectedBusId && b.destination.toLowerCase() === selectedBus.destination.toLowerCase()
    );
  }, [activeRoutes, selectedBusId, selectedBus]);

  // Estado de confirmación de regreso por camión
  const [returnConfirmedBuses, setReturnConfirmedBuses] = useState<Record<string, boolean>>({});
  const isReturnConfirmed = !!returnConfirmedBuses[selectedBusId];

  // Cargar solicitudes de pases de salida autorizadas
  const loadPasses = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);

    try {
      const { data, error } = await supabase
        .from('requests')
        .select(`
          id, created_by, type, status, unit, department, area, start_date, return_date, days, form,
          destination, dropoff_location, departure_bus, departure_seat, return_bus, return_seat,
          boarded_at, boarded_by, returned_at, returned_by, returned_notes, created_at,
          profiles!requests_created_by_fkey (full_name, payroll_number, position, department, rotation)
        `)
        .in('type', ['descanso', 'salida'])
        .eq('status', 'aprobado')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error cargando pases autorizados:', error);
      } else if (data) {
        const mapped: RequestRecord[] = data.map((p: any) => ({
          ...p,
          role: p.form?.rotation || p.profiles?.rotation || p.role || 'A',
          applicant_role: p.form?.rotation || p.profiles?.rotation || p.role || 'A',
          rotation: p.form?.rotation || p.profiles?.rotation || p.role || 'A',
          applicant_name: p.form?.applicant_name || p.profiles?.full_name || 'Colaborador',
          applicant_payroll: p.form?.payroll || p.profiles?.payroll_number || 'S/N',
          applicant_position: p.form?.position || p.profiles?.position || 'Operador',
          applicant_department: p.form?.department || p.profiles?.department || p.department || 'Mina',
          destination: p.destination || p.form?.destination || 'Durango',
          dropoff_location: p.dropoff_location || p.form?.dropoff_location || p.destination || 'Durango',
          return_pickup_location: p.form?.return_pickup_location || p.dropoff_location || p.destination || null,
          departure_bus: p.departure_bus || p.form?.departure_bus || p.form?.preferred_bus || 'camion_1_dgo',
          departure_seat: p.departure_seat || p.form?.departure_seat || null,
          return_bus: p.return_bus || p.form?.return_bus || null,
          return_seat: p.return_seat || p.form?.return_seat || null
        }));
        setApprovedPasses(mapped);
      }
    } catch (err) {
      console.error('Error de conexión:', err);
      showToast('Error al conectar con la base de datos');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadPasses();
  }, []);

  // Rol efectivo para la corrida actual (considera rol oficial en salida, y desfase por vacaciones en regreso)
  const getEffectiveRunRole = (pass: RequestRecord, dir: 'salida' | 'regreso'): 'A' | 'B' | 'C' => {
    const rawRole = (pass.role || pass.applicant_role || pass.rotation || pass.form?.rotation || (pass as any).profiles?.rotation || 'A').toString().trim().toUpperCase();
    const contractRole: 'A' | 'B' | 'C' = rawRole.includes('B') ? 'B' : rawRole.includes('C') ? 'C' : 'A';

    if (dir === 'salida') {
      return contractRole;
    } else {
      // En regreso: si tomó vacaciones extendidas (> 8 días), su reingreso se empata con el siguiente rol en el ciclo
      if (!pass.start_date || !pass.return_date) return contractRole;
      const start = new Date(pass.start_date).getTime();
      const end = new Date(pass.return_date).getTime();
      const diffDays = Math.round((end - start) / (1000 * 60 * 60 * 24));

      const extraWeeks = Math.max(0, Math.round((diffDays - 7) / 7));
      const roleCycle: ('A' | 'B' | 'C')[] = ['A', 'B', 'C'];
      const currentIdx = roleCycle.indexOf(contractRole);
      if (currentIdx === -1) return contractRole;
      const targetIdx = (currentIdx + extraWeeks) % 3;
      return roleCycle[targetIdx];
    }
  };

  const isPassMatchingActiveRun = (p: RequestRecord, dir: 'salida' | 'regreso', role: 'A' | 'B' | 'C') => {
    return getEffectiveRunRole(p, dir) === role;
  };

  // Filtrado de pases según si ya concluyó su descanso (auto-limpieza de la bandeja)
  const activePasses = useMemo(() => {
    return approvedPasses.filter(p => {
      // Si el colaborador ya regresó (returned_at existe), se archiva automáticamente
      if (!showArchived && p.returned_at) {
        return false;
      }
      return true;
    });
  }, [approvedPasses, showArchived]);

  // Estadísticas de pases por rol (asignados y pendientes para planificar con tiempo)
  const roleStats = useMemo(() => {
    const stats: Record<'A' | 'B' | 'C', { seated: number; pending: number; departed: number }> = {
      A: { seated: 0, pending: 0, departed: 0 },
      B: { seated: 0, pending: 0, departed: 0 },
      C: { seated: 0, pending: 0, departed: 0 }
    };

    activePasses.forEach(p => {
      const role = getEffectiveRunRole(p, tripDirection);
      const hasSeat = tripDirection === 'salida' ? !!p.departure_seat : !!p.return_seat;
      if (hasSeat) {
        if (tripDirection === 'salida' && p.boarded_at) {
          stats[role].departed++;
        } else if (tripDirection === 'regreso' && p.returned_at) {
          stats[role].departed++;
        } else {
          stats[role].seated++;
        }
      } else if (!p.boarded_at) {
        stats[role].pending++;
      }
    });

    return stats;
  }, [activePasses, tripDirection]);

  // Mapa de asientos ocupados en el camión, dirección y ROL seleccionado
  // Asiento (1..50) -> RequestRecord
  const occupiedSeatsMap = useMemo(() => {
    const map = new Map<number, RequestRecord>();

    activePasses.forEach(p => {
      // Filtrar estrictamente por la corrida del ROL seleccionado
      if (!isPassMatchingActiveRun(p, tripDirection, activeRunRole)) {
        return;
      }

      if (tripDirection === 'salida') {
        if (p.departure_bus === selectedBusId && p.departure_seat) {
          map.set(Number(p.departure_seat), p);
        }
      } else {
        // Regreso
        if (p.return_bus === selectedBusId && p.return_seat) {
          map.set(Number(p.return_seat), p);
        }
      }
    });

    return map;
  }, [activePasses, selectedBusId, tripDirection, activeRunRole]);

  // Determinar si la corrida actual de este camión ya fue despachada
  const isBusDispatched = useMemo(() => {
    if (occupiedSeatsMap.size === 0) return false;
    if (tripDirection === 'salida') {
      return Array.from(occupiedSeatsMap.values()).every(p => !!p.boarded_at);
    } else {
      return Array.from(occupiedSeatsMap.values()).every(p => !!p.returned_at);
    }
  }, [occupiedSeatsMap, tripDirection]);

  // Asientos disponibles en la unidad actualmente seleccionada (1..50)
  const availableSeatsForSelectedBus = useMemo(() => {
    const list: number[] = [];
    for (let i = 1; i <= 50; i++) {
      if (!occupiedSeatsMap.has(i)) list.push(i);
    }
    return list;
  }, [occupiedSeatsMap]);

  // Opciones de paradas oficiales para la ciudad de bajada o abordaje del pasajero de última hora
  const lastMinuteDropoffOptions = useMemo(() => {
    const cat = getStopsForDestination(lastMinuteDestination);
    if (tripDirection === 'regreso') {
      if (cat && cat.returnPickupStops && cat.returnPickupStops.length > 0) {
        return cat.returnPickupStops.map(s => s.fullAddress || s.label);
      }
    } else {
      if (cat && cat.dropoffStops && cat.dropoffStops.length > 0) {
        return cat.dropoffStops.map(s => s.fullAddress || s.label);
      }
    }
    return [lastMinuteDestination];
  }, [lastMinuteDestination, tripDirection]);

  // Lista de pasajeros en espera de asiento para este camión, dirección y ROL seleccionado
  const waitingPassengers = useMemo(() => {
    return activePasses.filter(p => {
      // Filtrar estrictamente por la corrida del rol seleccionado
      if (!isPassMatchingActiveRun(p, tripDirection, activeRunRole)) {
        return false;
      }

      // Si estamos en salida:
      if (tripDirection === 'salida') {
        // Verificar si ya tiene asiento
        const hasSeat = !!p.departure_seat;
        if (hasSeat) return false;

        // Si ya abordó, ya salió
        if (p.boarded_at) return false;

        // Coincidencia inteligente de camión y paradas intermedias
        let matchesBus = true;
        if (filterScope === 'sugeridos') {
          matchesBus = isPassMatchingBusRoute(
            p,
            selectedBusId,
            selectedBus.destination,
            selectedBus.name,
            'salida',
            activeRoutes
          );
        }

        // Búsqueda de texto
        const q = searchQuery.toLowerCase().trim();
        const matchesSearch =
          !q ||
          (p.applicant_name && p.applicant_name.toLowerCase().includes(q)) ||
          (p.applicant_payroll && p.applicant_payroll.toLowerCase().includes(q)) ||
          (p.dropoff_location && p.dropoff_location.toLowerCase().includes(q)) ||
          (p.destination && p.destination.toLowerCase().includes(q));

        return matchesBus && matchesSearch;
      } else {
        // Estamos en regreso a mina:
        const hasReturnSeat = !!p.return_seat;
        if (hasReturnSeat) return false;

        let matchesBus = true;
        if (filterScope === 'sugeridos') {
          matchesBus = isPassMatchingBusRoute(
            p,
            selectedBusId,
            selectedBus.destination,
            selectedBus.name,
            'regreso',
            activeRoutes
          );
        }

        const q = searchQuery.toLowerCase().trim();
        const matchesSearch =
          !q ||
          (p.applicant_name && p.applicant_name.toLowerCase().includes(q)) ||
          (p.applicant_payroll && p.applicant_payroll.toLowerCase().includes(q)) ||
          (p.dropoff_location && p.dropoff_location.toLowerCase().includes(q)) ||
          (p.destination && p.destination.toLowerCase().includes(q));

        return matchesBus && matchesSearch;
      }
    });
  }, [activePasses, tripDirection, selectedBusId, selectedBus, activeRunRole, searchQuery, filterScope, activeRoutes]);

  // Asignar un asiento en la base de datos
  const handleAssignSeat = async (seatNumber: number, pass: RequestRecord) => {
    setProcessingSeat(true);
    try {
      const updateData: any = {};
      if (tripDirection === 'salida') {
        updateData.departure_bus = selectedBusId;
        updateData.departure_seat = seatNumber;
      } else {
        updateData.return_bus = selectedBusId;
        updateData.return_seat = seatNumber;
      }

      const { error } = await supabase
        .from('requests')
        .update(updateData)
        .eq('id', pass.id);

      if (error) {
        showToast('Error al asignar asiento: ' + error.message);
      } else {
        showToast(`✅ Asiento #${seatNumber} asignado a ${pass.applicant_name}`);
        // Actualizar estado local
        setApprovedPasses(prev =>
          prev.map(p => (p.id === pass.id ? { ...p, ...updateData } : p))
        );
        setSelectedPassForSeat(null);
        setDraggedPass(null);
        setDropTargetSeat(null);
      }
    } catch (e) {
      showToast('Error de conexión');
    } finally {
      setProcessingSeat(false);
    }
  };

  // Manejo de movimiento fluido tipo Shredder (React Bits) para arrastre con inercia e inclinación
  const handleCardPointerDown = (e: React.PointerEvent<HTMLDivElement>, pass: RequestRecord) => {
    if (e.button !== 0 || processingSeat) return;
    const cardRect = e.currentTarget.getBoundingClientRect();

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}

    const newDrag: ActiveDrag = {
      pass,
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY,
      moved: false,
      width: cardRect.width,
      height: cardRect.height,
      grabOffsetX: e.clientX - cardRect.left,
      grabOffsetY: e.clientY - cardRect.top
    };

    setActiveDrag(newDrag);
    setDraggedPass(pass);
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = activeDragRef.current;
    if (!drag) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const moved = drag.moved || Math.hypot(dx, dy) > 5;

    // Detección en tiempo real del asiento bajo el cursor
    let targetSeat: number | null = null;
    const elUnder = document.elementFromPoint(e.clientX, e.clientY);
    const seatEl = elUnder?.closest('[data-seat-num]') as HTMLElement | null;
    if (seatEl) {
      const sNum = Number(seatEl.getAttribute('data-seat-num'));
      if (sNum && !occupiedSeatsMap.has(sNum)) {
        targetSeat = sNum;
      }
    }

    setDropTargetSeat(targetSeat);
    setActiveDrag(prev =>
      prev
        ? {
            ...prev,
            currentX: e.clientX,
            currentY: e.clientY,
            moved
          }
        : null
    );
  };

  const handleCardPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = activeDragRef.current;
    if (!drag) return;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

    const targetSeat = dropTargetSeat;
    const pass = drag.pass;
    const wasMoved = drag.moved;

    setActiveDrag(null);
    setDraggedPass(null);
    setDropTargetSeat(null);

    // Si solo dio un clic sin arrastrar, conservar la selección para asignación manual
    if (!wasMoved) {
      if (selectedPassForSeat?.id === pass.id) {
        setSelectedPassForSeat(null);
      } else {
        setSelectedPassForSeat(pass);
      }
      return;
    }

    // Si fue arrastrado y soltado sobre un asiento desocupado
    if (targetSeat && !occupiedSeatsMap.has(targetSeat)) {
      handleAssignSeat(targetSeat, pass);
    }
  };

  // Liberar / desasignar asiento
  const handleUnseat = async (pass: RequestRecord) => {
    setProcessingSeat(true);
    try {
      const updateData: any = {};
      if (tripDirection === 'salida') {
        updateData.departure_seat = null;
      } else {
        updateData.return_seat = null;
      }

      const { error } = await supabase
        .from('requests')
        .update(updateData)
        .eq('id', pass.id);

      if (error) {
        showToast('Error al desasignar: ' + error.message);
      } else {
        showToast(`Asiento liberado para ${pass.applicant_name}`);
        setApprovedPasses(prev =>
          prev.map(p => (p.id === pass.id ? { ...p, ...updateData } : p))
        );
      }
    } catch (e) {
      showToast('Error de conexión');
    } finally {
      setProcessingSeat(false);
    }
  };

  // Auto-asignación rápida (asigna automáticamente a los que están en espera)
  const handleAutoAssign = async () => {
    if (waitingPassengers.length === 0) {
      showToast('No hay pasajeros en espera de asiento');
      return;
    }

    const availableSeats: number[] = [];
    for (let i = 1; i <= 50; i++) {
      if (!occupiedSeatsMap.has(i)) {
        availableSeats.push(i);
      }
    }

    if (availableSeats.length === 0) {
      showToast('El camión ya está lleno (50 asientos ocupados)');
      return;
    }

    const toAssign = Math.min(waitingPassengers.length, availableSeats.length);
    setProcessingSeat(true);

    try {
      for (let i = 0; i < toAssign; i++) {
        const pass = waitingPassengers[i];
        const seat = availableSeats[i];
        const updateData: any = {};
        if (tripDirection === 'salida') {
          updateData.departure_bus = selectedBusId;
          updateData.departure_seat = seat;
        } else {
          updateData.return_bus = selectedBusId;
          updateData.return_seat = seat;
        }

        await supabase.from('requests').update(updateData).eq('id', pass.id);
      }

      showToast(`✨ Se asignaron ${toAssign} asientos automáticamente`);
      await loadPasses();
    } catch {
      showToast('Error en auto-asignación');
    } finally {
      setProcessingSeat(false);
    }
  };

  // Cargar borrador de regreso con los mismos asientos de salida (solicitado por usuario)
  const handleLoadReturnDraft = async () => {
    // Buscar todos los pases que salieron en este camión y tienen asiento de salida, correspondientes a este rol de regreso
    const candidates = activePasses.filter(p => {
      return (
        p.departure_bus === selectedBusId &&
        !!p.departure_seat &&
        isPassMatchingActiveRun(p, 'regreso', activeRunRole)
      );
    });

    if (candidates.length === 0) {
      showToast(`No hay pases de salida registrados en este camión para el regreso del Rol ${activeRunRole}`);
      return;
    }

    setProcessingSeat(true);
    try {
      let count = 0;
      for (const pass of candidates) {
        const updateData: any = {
          return_bus: selectedBusId,
          return_seat: pass.departure_seat
        };
        const { error } = await supabase.from('requests').update(updateData).eq('id', pass.id);
        if (error) {
          console.error('Error al precargar asiento de regreso:', error);
        } else {
          count++;
        }
      }

      showToast(`📋 Se cargó el borrador de regreso de Rol ${activeRunRole} con ${count} trabajadores en sus mismos lugares`);
      await loadPasses();
    } catch {
      showToast('Error al cargar borrador de regreso');
    } finally {
      setProcessingSeat(false);
    }
  };

  // Cambiar a un pasajero a otro camión de la misma ruta (ej. entre 1er y 2do camión de Durango)
  const handleSwitchBusForPassenger = async (pass: RequestRecord, targetBusId: string) => {
    setProcessingSeat(true);
    try {
      const targetBus = activeRoutes.find(b => b.id === targetBusId);
      const updateData: any = {};
      if (tripDirection === 'salida') {
        updateData.departure_bus = targetBusId;
        updateData.departure_seat = null;
      } else {
        updateData.return_bus = targetBusId;
        updateData.return_seat = null;
      }

      const { error } = await supabase.from('requests').update(updateData).eq('id', pass.id);
      if (error) {
        showToast('Error al cambiar de camión: ' + error.message);
      } else {
        showToast(`⇄ ${pass.applicant_name} transferido a la lista de ${targetBus?.name || targetBusId}`);
        await loadPasses();
      }
    } catch {
      showToast('Error de conexión');
    } finally {
      setProcessingSeat(false);
    }
  };

  // Confirmar oficialmente la corrida de regreso por parte de Campamento
  const handleConfirmReturnRun = () => {
    setReturnConfirmedBuses(prev => ({ ...prev, [selectedBusId]: true }));
    showToast(`✅ Lista de Regreso de ${selectedBus.name} confirmada por Campamento`);
  };

  // Marcar llegada oficial del autobús de regreso a Mina La Encantada (Reingreso de colaboradores)
  const handleMarkBusReturned = () => {
    const seatedList = Array.from(occupiedSeatsMap.values());
    if (seatedList.length === 0) {
      showToast('No hay pasajeros asignados en esta unidad de regreso');
      return;
    }

    setConfirmDialogConfig({
      isOpen: true,
      title: 'Registrar Reingreso a Mina La Encantada',
      subtitle: `${selectedBus.name} (Rol ${activeRunRole}) · ${seatedList.length} colaboradores`,
      message: `¿Deseas registrar la llegada y reingreso oficial a Mina La Encantada para ${selectedBus.name} (Rol ${activeRunRole}) con ${seatedList.length} colaboradores?`,
      notes: [
        'Los colaboradores quedarán registrados formalmente con estatus "Reingresó a Mina".',
        'Concluye su período de descanso 14×7 e inician sus labores programadas.',
        'Sus pases se archivarán en la bitácora histórica liberando el ciclo para futuras salidas.'
      ],
      confirmText: 'Confirmar Reingreso',
      cancelText: 'Cancelar',
      type: 'success',
      iconType: 'check',
      onConfirm: async () => {
        setConfirmDialogConfig(prev => ({ ...prev, isOpen: false }));
        setProcessingSeat(true);
        try {
          const nowIso = new Date().toISOString();
          for (const pass of seatedList) {
            const updatePayload: any = {
              returned_at: nowIso,
              returned_notes: 'Reingreso registrado en Campamento MLE'
            };
            if (currentUser.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(currentUser.id)) {
              updatePayload.returned_by = currentUser.id;
            }

            const { error } = await supabase
              .from('requests')
              .update(updatePayload)
              .eq('id', pass.id);

            if (error) {
              await supabase
                .from('requests')
                .update({
                  returned_at: nowIso,
                  returned_notes: 'Reingreso registrado en Campamento MLE'
                })
                .eq('id', pass.id);
            }
          }
          showToast(`Reingreso a Mina registrado con éxito (${seatedList.length} colaboradores). Ciclo concluido e integrados a labores.`);
          await loadPasses();
        } catch {
          showToast('Error al registrar reingreso a mina');
        } finally {
          setProcessingSeat(false);
        }
      }
    });
  };

  // Marcar salida oficial de la unidad / despacho en pluma
  const handleMarkBusDeparted = () => {
    const seatedList = Array.from(occupiedSeatsMap.values());
    if (seatedList.length === 0) {
      showToast('No hay pasajeros asignados en esta unidad para despachar');
      return;
    }

    setConfirmDialogConfig({
      isOpen: true,
      title: 'Confirmar Despacho Oficial de Unidad',
      subtitle: `${selectedBus.name} (Corrida Rol ${activeRunRole})`,
      message: `¿Confirmar salida oficial de ${selectedBus.name} (Corrida Rol ${activeRunRole}) con ${seatedList.length} pasajeros a bordo?`,
      notes: [
        'Los colaboradores quedarán registrados formalmente con estatus "Abordó".',
        'Inician formalmente su período de descanso en el Censo 14×7.',
        'La unidad se marcará como "En Ruta" para supervisión en garita SEPMISA y RH.'
      ],
      confirmText: 'Confirmar Despacho',
      cancelText: 'Cancelar',
      type: 'primary',
      iconType: 'bus',
      onConfirm: async () => {
        setConfirmDialogConfig(prev => ({ ...prev, isOpen: false }));
        setProcessingSeat(true);
        try {
          const nowIso = new Date().toISOString();
          for (const pass of seatedList) {
            const updatePayload: any = {
              boarded_at: nowIso
            };
            if (currentUser.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(currentUser.id)) {
              updatePayload.boarded_by = currentUser.id;
            }

            const { error } = await supabase
              .from('requests')
              .update(updatePayload)
              .eq('id', pass.id);

            if (error) {
              await supabase
                .from('requests')
                .update({
                  boarded_at: nowIso
                })
                .eq('id', pass.id);
            }
          }
          showToast(`Corrida de Rol ${activeRunRole} despachada con éxito (${seatedList.length} pasajeros a bordo). Unidad en ruta.`);
          await loadPasses();
        } catch {
          showToast('Error al registrar salida de la unidad');
        } finally {
          setProcessingSeat(false);
        }
      }
    });
  };

  // Liberar asientos del camión para planificar la siguiente salida sin perder el registro de abordaje
  const handleResetBusSeatsForNextRun = () => {
    setConfirmDialogConfig({
      isOpen: true,
      title: 'Preparar Siguiente Salida de Unidad',
      subtitle: `${selectedBus.name}`,
      message: `¿Deseas preparar una nueva salida para ${selectedBus.name}?`,
      notes: [
        'Los 50 asientos de esta unidad quedarán libres para organizar a la próxima cuadrilla.',
        `La salida anterior y sus ${occupiedSeatsMap.size} abordajes quedan archivados en el historial digital.`
      ],
      confirmText: 'Liberar Asientos',
      cancelText: 'Cancelar',
      type: 'warning',
      iconType: 'refresh',
      onConfirm: async () => {
        setConfirmDialogConfig(prev => ({ ...prev, isOpen: false }));
        setProcessingSeat(true);
        try {
          const seatedList = Array.from(occupiedSeatsMap.values());
          for (const pass of seatedList) {
            await supabase
              .from('requests')
              .update({
                departure_seat: null
              })
              .eq('id', pass.id);
          }
          showToast(`${selectedBus.name} listo con 50 asientos libres para la próxima salida`);
          await loadPasses();
        } catch {
          showToast('Error al preparar siguiente corrida');
        } finally {
          setProcessingSeat(false);
        }
      }
    });
  };

  // Generar pases de prueba autorizados para el rol seleccionado (para probar planeación anticipada)
  const handleCreateTestPassesForRole = async (roleLetter: 'A' | 'B' | 'C') => {
    setProcessingSeat(true);
    try {
      const sampleWorkers = [
        { name: `Juan Pérez (Mina)`, payroll: `EMP10${roleLetter}1`, dest: 'Durango', drop: 'Central Camionera Durango', pos: 'Operador Scoop' },
        { name: `Carlos Soto (Planta)`, payroll: `EMP10${roleLetter}2`, dest: 'Torreón', drop: 'HEB Revolución', pos: 'Técnico Instrumentista' },
        { name: `Martín Rivas (Mtto)`, payroll: `EMP10${roleLetter}3`, dest: 'Gómez Palacio', drop: 'Carretera Cd. Juárez Km 2', pos: 'Mecánico Diesel' },
        { name: `Roberto Gómez (Seguridad)`, payroll: `EMP10${roleLetter}4`, dest: 'Durango', drop: 'Durango', pos: 'Inspector HSE' },
        { name: `Luis Morales (Mina)`, payroll: `EMP10${roleLetter}5`, dest: 'Torreón', drop: 'HEB Senderos', pos: 'Perforista' },
      ];

      const now = new Date();
      const startDate = now.toISOString().split('T')[0];
      const returnDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

      for (const w of sampleWorkers) {
        await supabase.from('requests').insert({
          created_by: currentUser.id,
          type: 'descanso',
          status: 'aprobado',
          unit: 'M.L.E',
          department: 'Mina',
          destination: w.dest,
          dropoff_location: w.drop,
          start_date: startDate,
          return_date: returnDate,
          departure_bus: selectedBusId,
          departure_seat: null,
          form: {
            applicant_name: w.name,
            payroll: w.payroll,
            position: w.pos,
            rotation: roleLetter,
            reason: 'Descanso 14x7',
            destination: w.dest,
            dropoff_location: w.drop
          }
        });
      }

      showToast(`✨ Se generaron 5 pases de prueba autorizados para el Rol ${roleLetter}`);
      await loadPasses();
    } catch (err: any) {
      showToast('Error al generar pases: ' + (err.message || err));
    } finally {
      setProcessingSeat(false);
    }
  };

  // Apertura y preparación del modal de Pasajero de Última Hora (Salida Momentánea o Reingreso a Mina)
  const handleOpenLastMinuteModal = () => {
    const defaultDest = selectedBus.destination || 'Durango';
    setLastMinutePayroll('');
    setLastMinuteName('');
    setLastMinutePosition('');
    setLastMinuteDepartment('Mina');
    setLastMinuteRole(activeRunRole);
    setLastMinuteDestination(defaultDest);

    const stopsData = getStopsForDestination(defaultDest);
    let defaultStop = defaultDest;
    if (tripDirection === 'regreso') {
      defaultStop = stopsData?.returnPickupStops?.[0]?.fullAddress || stopsData?.returnPickupStops?.[0]?.label || defaultDest;
      setLastMinuteReasonType('Reingreso de Última Hora');
      setLastMinuteNote('⚠️ REINGRESO DE ÚLTIMA HORA — Autorizado por Campamento');
    } else {
      defaultStop = stopsData?.dropoffStops?.[0]?.fullAddress || stopsData?.dropoffStops?.[0]?.label || defaultDest;
      setLastMinuteReasonType('Salida Momentánea');
      setLastMinuteNote('⚠️ SALIDA MOMENTÁNEA — Registrado de última hora por Campamento');
    }
    setLastMinuteDropoff(defaultStop);
    setLastMinuteCustomDropoff('');
    setLastMinuteSeatTarget('auto');
    setLastMinuteSpecificSeat('');
    setLastMinuteMarkBoarded(isBusDispatched);
    setSearchingEmployee(false);
    setEmployeeSearchResults([]);
    setFoundEmployee(null);
    setShowLastMinuteModal(true);
  };

  // Búsqueda en vivo de colaboradores por nómina o nombre en employee_directory y profiles
  const handleSearchEmployee = async (query: string) => {
    setLastMinutePayroll(query);
    const q = query.trim();
    if (q.length < 2) {
      setEmployeeSearchResults([]);
      return;
    }
    setSearchingEmployee(true);
    try {
      const { data: profs } = await supabase
        .from('profiles')
        .select('id, full_name, payroll_number, position, department, rotation')
        .or(`payroll_number.ilike.%${q}%,full_name.ilike.%${q}%`)
        .limit(8);

      const { data: emps } = await supabase
        .from('employee_directory')
        .select('id, full_name, payroll_number, position, department, rotation')
        .or(`payroll_number.ilike.%${q}%,full_name.ilike.%${q}%`)
        .limit(8);

      const map = new Map<string, any>();
      (profs || []).forEach(p => {
        const key = (p.payroll_number || p.full_name || '').toUpperCase();
        if (key) map.set(key, { ...p, source: 'profile' });
      });
      (emps || []).forEach(e => {
        const key = (e.payroll_number || e.full_name || '').toUpperCase();
        if (key && !map.has(key)) map.set(key, { ...e, source: 'directory' });
      });

      const results = Array.from(map.values());
      setEmployeeSearchResults(results);

      // Si hay coincidencia exacta de nómina, auto-seleccionar de inmediato
      const exact = results.find(r => r.payroll_number?.trim().toUpperCase() === q.toUpperCase());
      if (exact) {
        handleSelectFoundEmployee(exact);
      }
    } catch (err) {
      console.error('Error buscando colaborador:', err);
    } finally {
      setSearchingEmployee(false);
    }
  };

  const handleSelectFoundEmployee = (emp: any) => {
    setLastMinutePayroll(emp.payroll_number || '');
    setLastMinuteName(emp.full_name || '');
    setLastMinutePosition(emp.position || 'Operador');
    setLastMinuteDepartment(emp.department || 'Mina');
    const rawRot = (emp.rotation || 'A').toString().toUpperCase();
    const rot: 'A' | 'B' | 'C' = rawRot.includes('B') ? 'B' : rawRot.includes('C') ? 'C' : 'A';
    setLastMinuteRole(rot);
    setFoundEmployee(emp);
    setEmployeeSearchResults([]);
  };

  // Cambio de destino en formulario de última hora (actualiza catálogo de paradas disponibles)
  const handleLastMinuteDestinationChange = (dest: string) => {
    setLastMinuteDestination(dest);
    const stopsData = getStopsForDestination(dest);
    let defaultStop = dest;
    if (tripDirection === 'regreso') {
      defaultStop = stopsData?.returnPickupStops?.[0]?.fullAddress || stopsData?.returnPickupStops?.[0]?.label || dest;
    } else {
      defaultStop = stopsData?.dropoffStops?.[0]?.fullAddress || stopsData?.dropoffStops?.[0]?.label || dest;
    }
    setLastMinuteDropoff(defaultStop);
  };

  // Preajustes rápidos de motivo y nota importante
  const handleSelectReasonPreset = (type: string, noteTemplate: string) => {
    setLastMinuteReasonType(type);
    setLastMinuteNote(noteTemplate);
  };

  // Guardar y registrar formalmente al Pasajero de Última Hora en la base de datos
  const handleSaveLastMinutePassenger = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!lastMinutePayroll.trim() || !lastMinuteName.trim()) {
      showToast('Por favor ingresa o busca un número de nómina válido.');
      return;
    }

    const effectiveDropoff = (lastMinuteDropoff === 'OTRA' ? lastMinuteCustomDropoff : lastMinuteDropoff) || lastMinuteDestination;
    if (!effectiveDropoff.trim()) {
      showToast(tripDirection === 'salida' ? 'Por favor selecciona el lugar donde baja el colaborador.' : 'Por favor selecciona el punto de abordaje.');
      return;
    }

    setSavingLastMinute(true);
    try {
      const now = new Date();
      const nowIso = now.toISOString();
      const todayStr = nowIso.split('T')[0];
      const returnDateStr = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

      // Determinar asignación de asiento
      let assignedSeat: number | null = null;
      let assignedBusId: string | null = null;

      if (lastMinuteSeatTarget === 'auto') {
        assignedBusId = selectedBusId;
        for (let i = 1; i <= 50; i++) {
          if (!occupiedSeatsMap.has(i)) {
            assignedSeat = i;
            break;
          }
        }
      } else if (lastMinuteSeatTarget === 'specific') {
        const sNum = Number(lastMinuteSpecificSeat);
        if (sNum >= 1 && sNum <= 50 && !occupiedSeatsMap.has(sNum)) {
          assignedBusId = selectedBusId;
          assignedSeat = sNum;
        } else {
          showToast('El asiento seleccionado no está disponible.');
          setSavingLastMinute(false);
          return;
        }
      }

      // Obtener el ID del usuario autenticado en sesión para cumplir con RLS: WITH CHECK (auth.uid() = created_by)
      const { data: authData } = await supabase.auth.getUser();
      const currentAuthId = authData?.user?.id || currentUser.id;

      if (!currentAuthId) {
        showToast('Error: No se detectó una sesión activa para registrar el pase.');
        setSavingLastMinute(false);
        return;
      }

      if (tripDirection === 'regreso') {
        // MODO REGRESO (Ciudades ➔ MLE):
        const normalizedPayroll = lastMinutePayroll.trim().toUpperCase();
        const existingPass = approvedPasses.find(
          p =>
            (p.applicant_payroll?.trim().toUpperCase() === normalizedPayroll ||
              p.form?.payroll?.trim().toUpperCase() === normalizedPayroll) &&
            !p.returned_at
        );

        if (existingPass) {
          // Actualizar pase existente con su autobús de retorno y asiento
          const updatedForm = {
            ...(existingPass.form || {}),
            return_pickup_location: effectiveDropoff,
            is_last_minute: true,
            important_note: lastMinuteNote.trim() || '⚠️ REINGRESO DE ÚLTIMA HORA — Autorizado por Campamento',
            last_minute_return: true,
            return_registered_by: currentUser.full_name || currentUser.payroll_number || 'Campamento',
            return_registered_at: nowIso
          };

          const updatePayload: any = {
            return_bus: assignedSeat ? (assignedBusId || selectedBusId) : selectedBusId,
            return_seat: assignedSeat,
            form: updatedForm
          };

          if (isBusDispatched && assignedSeat && lastMinuteMarkBoarded) {
            updatePayload.returned_at = nowIso;
            updatePayload.returned_notes = 'Reingreso de última hora confirmado en Campamento';
            if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(currentAuthId)) {
              updatePayload.returned_by = currentAuthId;
            }
          }

          const { error: updateErr } = await supabase
            .from('requests')
            .update(updatePayload)
            .eq('id', existingPass.id);

          if (updateErr) {
            console.error('Error actualizando reingreso de última hora:', updateErr);
            showToast('Error al actualizar reingreso: ' + updateErr.message);
          } else {
            showToast(
              assignedSeat
                ? `⚡ ${lastMinuteName} asignado al Asiento #${assignedSeat} de Regreso en ${selectedBus.name}`
                : `⚡ ${lastMinuteName} agregado a la lista de espera de Regreso`
            );
            setShowLastMinuteModal(false);
            await loadPasses();
          }
        } else {
          // Crear nuevo pase autorizado de reingreso
          const newRequestPayload: any = {
            created_by: currentAuthId,
            type: 'salida',
            status: 'aprobado',
            unit: 'M.L.E',
            department: lastMinuteDepartment || 'Mina',
            destination: lastMinuteDestination || selectedBus.destination,
            dropoff_location: effectiveDropoff,
            start_date: todayStr,
            return_date: todayStr,
            boarded_at: nowIso,
            return_bus: assignedSeat ? (assignedBusId || selectedBusId) : selectedBusId,
            return_seat: assignedSeat,
            form: {
              applicant_name: lastMinuteName,
              payroll: lastMinutePayroll,
              position: lastMinutePosition || 'Operador',
              department: lastMinuteDepartment || 'Mina',
              rotation: lastMinuteRole,
              destination: lastMinuteDestination,
              dropoff_location: effectiveDropoff,
              return_pickup_location: effectiveDropoff,
              reason: lastMinuteReasonType,
              important_note: lastMinuteNote.trim() || '⚠️ REINGRESO DE ÚLTIMA HORA — Autorizado por Campamento',
              is_last_minute: true,
              last_minute_return: true,
              registered_by_campamento: true,
              registered_by_name: currentUser.full_name || currentUser.payroll_number || 'Campamento',
              registered_by_id: currentAuthId,
              passenger_employee_id: foundEmployee?.id || null,
              registered_at: nowIso
            }
          };

          if (isBusDispatched && assignedSeat && lastMinuteMarkBoarded) {
            newRequestPayload.returned_at = nowIso;
            newRequestPayload.returned_notes = 'Reingreso de última hora confirmado en Campamento';
            if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(currentAuthId)) {
              newRequestPayload.returned_by = currentAuthId;
            }
          }

          const { error: insertErr } = await supabase
            .from('requests')
            .insert(newRequestPayload);

          if (insertErr) {
            console.error('Error insertando pase de reingreso de última hora:', insertErr);
            showToast('Error al registrar colaborador: ' + insertErr.message);
          } else {
            showToast(
              assignedSeat
                ? `⚡ ${lastMinuteName} asignado al Asiento #${assignedSeat} de Regreso en ${selectedBus.name}`
                : `⚡ ${lastMinuteName} agregado a la lista de espera de Regreso`
            );
            setShowLastMinuteModal(false);
            await loadPasses();
          }
        }
      } else {
        // MODO SALIDA (MLE ➔ Ciudades):
        const shouldMarkBoarded = isBusDispatched && !!assignedSeat && lastMinuteMarkBoarded;

        const requestPayload: any = {
          created_by: currentAuthId,
          type: 'salida',
          status: 'aprobado',
          unit: 'M.L.E',
          department: lastMinuteDepartment || 'Mina',
          destination: lastMinuteDestination || selectedBus.destination,
          dropoff_location: effectiveDropoff,
          start_date: todayStr,
          return_date: returnDateStr,
          departure_bus: assignedSeat ? assignedBusId : selectedBusId,
          departure_seat: assignedSeat,
          form: {
            applicant_name: lastMinuteName,
            payroll: lastMinutePayroll,
            position: lastMinutePosition || 'Operador',
            department: lastMinuteDepartment || 'Mina',
            rotation: lastMinuteRole,
            destination: lastMinuteDestination,
            dropoff_location: effectiveDropoff,
            reason: lastMinuteReasonType,
            important_note: lastMinuteNote.trim() || '⚠️ SALIDA MOMENTÁNEA — Registrado de última hora por Campamento',
            is_last_minute: true,
            registered_by_campamento: true,
            registered_by_name: currentUser.full_name || currentUser.payroll_number || 'Campamento',
            registered_by_id: currentAuthId,
            passenger_employee_id: foundEmployee?.id || null,
            registered_at: nowIso
          }
        };

        if (shouldMarkBoarded) {
          requestPayload.boarded_at = nowIso;
          if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(currentAuthId)) {
            requestPayload.boarded_by = currentAuthId;
          }
        }

        const { error: insertErr } = await supabase
          .from('requests')
          .insert(requestPayload);

        if (insertErr) {
          console.error('Error insertando pase de última hora:', insertErr);
          showToast('Error al registrar colaborador: ' + insertErr.message);
        } else {
          showToast(
            assignedSeat
              ? `⚡ ${lastMinuteName} asignado al Asiento #${assignedSeat} (${lastMinuteReasonType})`
              : `⚡ ${lastMinuteName} agregado a la lista de espera de Rol ${lastMinuteRole}`
          );
          setShowLastMinuteModal(false);
          await loadPasses();
        }
      }
    } catch (err: any) {
      console.error('Error en proceso de última hora:', err);
      showToast('Error al registrar pasajero de última hora');
    } finally {
      setSavingLastMinute(false);
    }
  };

  // Exportar listado oficial a Excel Corporativo (.xls con formato formal y colores institucionales)
  const handleExportExcel = () => {
    const routeName = selectedBus.name.replace(/\s+/g, '_');
    const dirLabel = tripDirection === 'salida' ? 'SALIDA_MLE_A_CIUDADES' : 'REGRESO_CIUDADES_A_MLE';
    const filename = `Manifiesto_Oficial_${routeName}_Rol_${activeRunRole}_${dirLabel}_${new Date().toISOString().slice(0, 10)}.xls`;

    // Recopilar pasajeros asignados y asientos libres
    const occupiedList: { seatNum: number; pass: RequestRecord }[] = [];
    const availableSeatNumbers: number[] = [];
    for (let i = 1; i <= 50; i++) {
      const p = occupiedSeatsMap.get(i);
      if (p) {
        occupiedList.push({ seatNum: i, pass: p });
      } else {
        availableSeatNumbers.push(i);
      }
    }

    // Estadísticas de destino
    const cityCounts: Record<string, number> = {};
    occupiedList.forEach(({ pass }) => {
      const dest = pass.destination || 'Por confirmar';
      cityCounts[dest] = (cityCounts[dest] || 0) + 1;
    });
    const citySummaryText = Object.keys(cityCounts).length > 0
      ? Object.entries(cityCounts).map(([c, count]) => `${c}: ${count} ${count === 1 ? 'pasajero' : 'pasajeros'}`).join(' &nbsp;|&nbsp; ')
      : 'Sin pasajeros asignados';

    const dirTitle = tripDirection === 'salida' ? 'SALIDA DE MINA (MLE ➔ CIUDADES)' : 'REGRESO A MINA (CIUDADES ➔ MLE)';
    const schedule = tripDirection === 'salida' ? selectedBus.outbound.fullSchedule : selectedBus.inbound.fullSchedule;
    const dateFormatted = new Date().toLocaleDateString('es-MX', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    // Generar filas HTML con formato formal para los pasajeros asignados
    const passengerRowsHtml = occupiedList.map(({ seatNum, pass }) => {
      const rot = (pass.form?.rotation || (pass as any).profiles?.rotation || 'A').toUpperCase();
      const isVac = isVacationExtended(pass);
      const isLastMin = pass.form?.is_last_minute || pass.form?.important_note?.toLowerCase().includes('moment');
      const rotBg = isLastMin ? '#fef3c7' : isVac ? '#fef3c7' : (rot === 'A' ? '#e0f2fe' : rot === 'B' ? '#efe7ff' : '#dcfce7');
      const rotColor = isLastMin ? '#92400e' : isVac ? '#92400e' : (rot === 'A' ? '#0369a1' : rot === 'B' ? '#563098' : '#15803d');
      const rotText = isLastMin ? `Rol ${rot} (Momentánea)` : isVac ? `Rol ${rot} (Vacaciones)` : `Rol ${rot}`;

      const specificPoint = tripDirection === 'salida'
        ? (pass.dropoff_location || pass.destination || 'Por confirmar')
        : (pass.return_pickup_location || pass.form?.return_pickup_location || pass.dropoff_location || pass.destination || 'Por confirmar');

      const seatTag = seatNum < 10 ? `0${seatNum}` : `${seatNum}`;
      const noteHtml = pass.form?.important_note
        ? `<br/><span style="font-size: 8pt; color: #b45309; font-weight: bold;">⚡ ${pass.form.important_note}</span>`
        : '';

      return `
        <tr style="mso-height-source: auto;">
          <td class="xlWrap" style="text-align: center; font-weight: bold; background-color: #faf5ff; color: #563098; border: 1px solid #cbd5e1; font-size: 11pt; vertical-align: middle; white-space: normal;">#${seatTag}</td>
          <td class="xlWrap" style="font-weight: bold; color: #0f172a; border: 1px solid #cbd5e1; font-size: 10pt; padding: 6px 10px; vertical-align: middle; white-space: normal; word-wrap: break-word; mso-style-parent: style0;">${pass.applicant_name}${noteHtml}</td>
          <td class="xlWrap" style="font-family: Consolas, monospace; text-align: center; font-weight: bold; border: 1px solid #cbd5e1; font-size: 10pt; vertical-align: middle; white-space: normal;">${pass.applicant_payroll}</td>
          <td class="xlWrap" style="text-align: center; font-weight: bold; background-color: ${rotBg}; color: ${rotColor}; border: 1px solid #cbd5e1; font-size: 9.5pt; vertical-align: middle; white-space: normal;">${rotText}</td>
          <td class="xlWrap" style="color: #334155; border: 1px solid #cbd5e1; font-size: 9.5pt; padding: 6px 10px; vertical-align: middle; white-space: normal; word-wrap: break-word; mso-style-parent: style0;">${pass.applicant_department || 'Operaciones'}</td>
          <td class="xlWrap" style="color: #334155; border: 1px solid #cbd5e1; font-size: 9.5pt; padding: 6px 10px; vertical-align: middle; white-space: normal; word-wrap: break-word; mso-style-parent: style0;">${pass.applicant_position || 'Operador'}</td>
          <td class="xlWrap" style="text-align: center; font-weight: bold; color: #0369a1; border: 1px solid #cbd5e1; font-size: 10pt; vertical-align: middle; white-space: normal;">${pass.destination || '---'}</td>
          <td class="xlWrap" style="background-color: #fefce8; color: #713f12; font-weight: bold; border: 1px solid #cbd5e1; font-size: 9.5pt; padding: 6px 10px; vertical-align: middle; white-space: normal; word-wrap: break-word; mso-style-parent: style0;">${specificPoint}</td>
          <td class="xlWrap" style="text-align: center; font-weight: bold; color: ${pass.boarded_at ? '#15803d' : '#64748b'}; border: 1px solid #cbd5e1; font-size: 9pt; vertical-align: middle; white-space: normal;">
            ${pass.boarded_at ? '✓ ABORDÓ' : '[  ] Pendiente'}
          </td>
          <td class="xlWrap" style="border: 1px solid #cbd5e1; text-align: center; color: #94a3b8; font-size: 8pt; vertical-align: middle; white-space: normal;">____________________</td>
        </tr>
      `;
    }).join('');

    const excelHtml = `
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:x="urn:schemas-microsoft-com:office:excel"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
  <!--[if gte mso 9]>
  <xml>
    <x:ExcelWorkbook>
      <x:ExcelWorksheets>
        <x:ExcelWorksheet>
          <x:Name>Manifiesto Oficial MLE</x:Name>
          <x:WorksheetOptions>
            <x:DisplayGridlines/>
            <x:Print>
              <x:ValidPrinterInfo/>
              <x:PaperSizeIndex>9</x:PaperSizeIndex>
              <x:Orientation>Landscape</x:Orientation>
              <x:FitToPage/>
            </x:Print>
            <x:PageSetup>
              <x:Layout x:Orientation="Landscape"/>
              <x:FitToPage/>
              <x:FitToWidth>1</x:FitToWidth>
              <x:FitToHeight>0</x:FitToHeight>
            </x:PageSetup>
          </x:WorksheetOptions>
        </x:ExcelWorksheet>
      </x:ExcelWorksheets>
    </x:ExcelWorkbook>
  </xml>
  <![endif]-->
  <style>
    br { mso-data-placement: same-cell; }
    body { font-family: Calibri, 'Segoe UI', Arial, sans-serif; font-size: 11pt; }
    table { border-collapse: collapse; table-layout: fixed; width: 100%; }
    th {
      font-family: Calibri, 'Segoe UI', Arial, sans-serif;
      vertical-align: middle;
      white-space: normal;
      word-wrap: break-word;
      mso-style-parent: style0;
    }
    td {
      font-family: Calibri, 'Segoe UI', Arial, sans-serif;
      vertical-align: middle;
      white-space: normal;
      word-wrap: break-word;
      mso-style-parent: style0;
    }
    .xlWrap {
      white-space: normal !important;
      word-wrap: break-word !important;
      mso-style-parent: style0;
    }
  </style>
</head>
<body>
  <table border="1" cellpadding="6" cellspacing="0" style="border-collapse: collapse; table-layout: fixed;">
    <colgroup>
      <col width="70" style="width: 52pt;" />
      <col width="220" style="width: 165pt;" />
      <col width="90" style="width: 68pt;" />
      <col width="115" style="width: 86pt;" />
      <col width="125" style="width: 94pt;" />
      <col width="145" style="width: 109pt;" />
      <col width="110" style="width: 82pt;" />
      <col width="260" style="width: 195pt;" />
      <col width="110" style="width: 82pt;" />
      <col width="120" style="width: 90pt;" />
    </colgroup>
    <tr>
      <td colspan="10" style="background-color: #071754; color: #ffffff; text-align: center; font-size: 16pt; font-weight: bold; height: 40px; vertical-align: middle; border: 1px solid #071754;">
        FIRST MAJESTIC SILVER CORP. — OPERACIÓN LA ENCANTADA
      </td>
    </tr>
    <tr>
      <td colspan="10" style="background-color: #152f8a; color: #e0f2fe; text-align: center; font-size: 11.5pt; font-weight: bold; height: 26px; vertical-align: middle; border: 1px solid #152f8a;">
        SUPERVISIÓN DE CAMPAMENTO &amp; SEGURIDAD PATRIMONIAL (SEPMISA)
      </td>
    </tr>
    <tr>
      <td colspan="10" style="background-color: #563098; color: #ffffff; text-align: center; font-size: 12.5pt; font-weight: bold; height: 28px; vertical-align: middle; border: 1px solid #563098;">
        MANIFIESTO OFICIAL DE TRANSPORTE Y CONTROL DE ABORDAJE EN GARITA
      </td>
    </tr>

    <tr><td colspan="10" style="height: 10px; border: none;"></td></tr>

    <tr>
      <td colspan="2" style="background-color: #f1f5f9; color: #475569; font-weight: bold; font-size: 10pt; border: 1px solid #cbd5e1; vertical-align: middle;">UNIDAD DE TRANSPORTE:</td>
      <td colspan="3" style="font-weight: bold; color: #0f172a; font-size: 10.5pt; border: 1px solid #cbd5e1; vertical-align: middle;">${selectedBus.name} (Capacidad 50 Pasajeros)</td>
      <td colspan="2" style="background-color: #f1f5f9; color: #475569; font-weight: bold; font-size: 10pt; border: 1px solid #cbd5e1; vertical-align: middle;">SENTIDO DE RUTA:</td>
      <td colspan="3" style="font-weight: bold; color: #0f172a; font-size: 10.5pt; border: 1px solid #cbd5e1; vertical-align: middle;">${dirTitle}</td>
    </tr>
    <tr>
      <td colspan="2" style="background-color: #f1f5f9; color: #475569; font-weight: bold; font-size: 10pt; border: 1px solid #cbd5e1; vertical-align: middle;">HORARIO OFICIAL:</td>
      <td colspan="3" style="font-weight: bold; color: #0f172a; font-size: 10.5pt; border: 1px solid #cbd5e1; vertical-align: middle;">${schedule}</td>
      <td colspan="2" style="background-color: #f1f5f9; color: #475569; font-weight: bold; font-size: 10pt; border: 1px solid #cbd5e1; vertical-align: middle;">FECHA OFICIAL:</td>
      <td colspan="3" style="font-weight: bold; color: #0f172a; font-size: 10.5pt; border: 1px solid #cbd5e1; vertical-align: middle;">${dateFormatted}</td>
    </tr>
    <tr>
      <td colspan="2" style="background-color: #f1f5f9; color: #475569; font-weight: bold; font-size: 10pt; border: 1px solid #cbd5e1; vertical-align: middle;">CHOFER ASIGNADO:</td>
      <td colspan="3" style="font-weight: bold; color: #0f172a; font-size: 10.5pt; border: 1px solid #cbd5e1; vertical-align: middle;">Chofer Oficial MLE</td>
      <td colspan="2" style="background-color: #f1f5f9; color: #475569; font-weight: bold; font-size: 10pt; border: 1px solid #cbd5e1; vertical-align: middle;">RESUMEN DE OCUPACIÓN:</td>
      <td colspan="3" style="background-color: #f0fdf4; color: #166534; font-weight: bold; font-size: 10.5pt; border: 1px solid #86efac; vertical-align: middle;">
        ${occupiedList.length} Asientos Asignados &nbsp;|&nbsp; ${availableSeatNumbers.length} Asientos Libres
      </td>
    </tr>

    <tr><td colspan="10" style="height: 12px; border: none;"></td></tr>

    <tr style="height: 32px;">
      <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; font-size: 10pt; text-align: center; border: 1px solid #475569; width: 70px;">Asiento</th>
      <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; font-size: 10pt; text-align: left; border: 1px solid #475569; width: 220px; padding-left: 10px;">Nombre del Colaborador</th>
      <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; font-size: 10pt; text-align: center; border: 1px solid #475569; width: 90px;">No. Nómina</th>
      <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; font-size: 10pt; text-align: center; border: 1px solid #475569; width: 115px;">Rol Operativo</th>
      <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; font-size: 10pt; text-align: left; border: 1px solid #475569; width: 125px; padding-left: 10px;">Departamento</th>
      <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; font-size: 10pt; text-align: left; border: 1px solid #475569; width: 145px; padding-left: 10px;">Puesto / Cargo</th>
      <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; font-size: 10pt; text-align: center; border: 1px solid #475569; width: 110px;">Destino</th>
      <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; font-size: 10pt; text-align: left; border: 1px solid #475569; width: 260px; padding-left: 10px;">${tripDirection === 'salida' ? 'Lugar donde Baja (Descenso)' : 'Punto donde Aborda (Regreso)'}</th>
      <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; font-size: 10pt; text-align: center; border: 1px solid #475569; width: 110px;">Estatus Abordaje</th>
      <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; font-size: 10pt; text-align: center; border: 1px solid #475569; width: 120px;">Firma / Gafete</th>
    </tr>

    ${occupiedList.length > 0 ? passengerRowsHtml : `
      <tr>
        <td colspan="10" style="text-align: center; padding: 18px; color: #64748b; font-style: italic; border: 1px solid #cbd5e1;">
          (No hay pasajeros asignados actualmente en esta corrida)
        </td>
      </tr>
    `}

    <tr>
      <td colspan="10" style="background-color: #f1f5f9; color: #0f172a; font-weight: bold; font-size: 10pt; padding: 6px 12px; border: 1px solid #cbd5e1; vertical-align: middle;">
        💺 ASIENTOS DISPONIBLES EN ESTA UNIDAD (${availableSeatNumbers.length} LIBRES DE 50):
      </td>
    </tr>
    <tr style="mso-height-source: auto;">
      <td colspan="10" class="xlWrap" style="background-color: #f8fafc; color: #475569; font-size: 9.5pt; padding: 8px 12px; border: 1px solid #cbd5e1; vertical-align: middle; white-space: normal; word-wrap: break-word; mso-style-parent: style0; line-height: 1.5;">
        ${availableSeatNumbers.length > 0 ? availableSeatNumbers.map(n => `#${n < 10 ? '0' + n : n}`).join(', ') : 'Unidad completamente llena (50/50)'}
      </td>
    </tr>

    <tr>
      <td colspan="10" style="background-color: #f0fdf4; color: #166534; font-weight: bold; font-size: 9.5pt; padding: 8px 12px; border: 1.5px solid #86efac; vertical-align: middle;">
        📊 <strong>DESGLOSE DE PASAJEROS POR DESTINO:</strong> &nbsp; ${citySummaryText}
      </td>
    </tr>

    <tr>
      <td colspan="10" style="background-color: #f0fdf4; color: #166534; font-weight: bold; font-size: 9.5pt; padding: 8px 12px; border: 1.5px solid #86efac;">
        📊 <strong>DESGLOSE DE PASAJEROS POR DESTINO:</strong> &nbsp; ${citySummaryText}
      </td>
    </tr>

    <tr><td colspan="10" style="height: 35px; border: none;"></td></tr>

    <tr>
      <td colspan="3" style="text-align: center; vertical-align: bottom; height: 75px; border: none;">
        <div style="border-top: 1.5px solid #0f172a; margin: 0 15px; padding-top: 6px;">
          <strong style="font-size: 10pt; color: #0f172a;">SUPERVISIÓN DE CAMPAMENTO</strong><br>
          <span style="font-size: 8.5pt; color: #64748b;">Emisión y Asignación de Pasajes MLE</span>
        </div>
      </td>
      <td colspan="4" style="text-align: center; vertical-align: bottom; height: 75px; border: none;">
        <div style="border-top: 1.5px solid #0f172a; margin: 0 20px; padding-top: 6px;">
          <strong style="font-size: 10pt; color: #0f172a;">OPERADOR / CHOFER DE RUTA</strong><br>
          <span style="font-size: 8.5pt; color: #64748b;">Recepción de Pasaje y Unidad</span>
        </div>
      </td>
      <td colspan="3" style="text-align: center; vertical-align: bottom; height: 75px; border: none;">
        <div style="border-top: 1.5px solid #0f172a; margin: 0 15px; padding-top: 6px;">
          <strong style="font-size: 10pt; color: #0f172a;">OFICIAL DE GARITA SEPMISA</strong><br>
          <span style="font-size: 8.5pt; color: #64748b;">Cotejo de Gafete y Salida en Pluma</span>
        </div>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    const blob = new Blob([excelHtml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('📊 Manifiesto corporativo descargado en formato Excel oficial (.xls)');
  };

  // Exportar listado CSV clásico delimitado por punto y coma (para compatibilidad total con Excel en México)
  const handleExportCsv = () => {
    const routeName = selectedBus.name.replace(/\s+/g, '_');
    const dirLabel = tripDirection === 'salida' ? 'SALIDA_MLE_A_CIUDADES' : 'REGRESO_CIUDADES_A_MLE';
    const filename = `Manifiesto_${routeName}_${dirLabel}_${new Date().toISOString().slice(0, 10)}.csv`;

    const headers = [
      'No. Asiento',
      'Nombre del Colaborador',
      'No. Nómina',
      'Rol Oficial (14×7)',
      'Puesto',
      'Departamento',
      'Destino General',
      tripDirection === 'salida' ? 'Lugar donde Baja (Descenso)' : 'Punto donde Aborda (Regreso)',
      'Unidad de Transporte',
      'Horario Oficial',
      'Estatus de Abordaje'
    ];

    const occupiedList: { seatNum: number; pass: RequestRecord }[] = [];
    for (let i = 1; i <= 50; i++) {
      const p = occupiedSeatsMap.get(i);
      if (p) occupiedList.push({ seatNum: i, pass: p });
    }

    const rows = occupiedList.map(({ seatNum, pass }) => {
      const specificPoint = tripDirection === 'salida'
        ? (pass.dropoff_location || pass.destination || 'Por confirmar')
        : (pass.return_pickup_location || pass.form?.return_pickup_location || pass.dropoff_location || pass.destination || 'Por confirmar');

      const rot = (pass.form?.rotation || (pass as any).profiles?.rotation || 'A').toUpperCase();
      const isVac = isVacationExtended(pass);
      const rotLabel = isVac ? `Rol ${rot} (Vacaciones)` : `Rol ${rot}`;

      return [
        `#${seatNum < 10 ? '0' + seatNum : seatNum}`,
        pass.applicant_name,
        pass.applicant_payroll,
        rotLabel,
        pass.applicant_position || 'Operador',
        pass.applicant_department,
        pass.destination || '---',
        specificPoint,
        selectedBus.name,
        tripDirection === 'salida' ? selectedBus.outbound.fullSchedule : selectedBus.inbound.fullSchedule,
        pass.boarded_at ? 'Abordó' : 'Pendiente por abordar'
      ];
    });

    const csvContent =
      '\uFEFFsep=;\r\n' +
      [
        headers.join(';'),
        ...rows.map(r => r.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
      ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('📥 Listado CSV delimitado por punto y coma descargado');
  };

  // Generar cuerpo de texto estructurado para el correo oficial a SEPMISA
  const generateManifestEmailBody = () => {
    const dirLabel = tripDirection === 'salida' ? 'Salida de Mina (MLE ➔ Ciudades)' : 'Regreso de Ciudades a Mina (MLE)';
    const schedule = tripDirection === 'salida' ? selectedBus.outbound.fullSchedule : selectedBus.inbound.fullSchedule;
    const seatedCount = occupiedSeatsMap.size;

    let text = `MANIFIESTO OFICIAL DE TRANSPORTE DE PERSONAL\n`;
    text += `MINERA LA ENCANTADA — SEGURIDAD PATRIMONIAL (SEPMISA)\n\n`;
    text += `• Unidad de Transporte: ${selectedBus.name}\n`;
    text += `• Sentido de Corrida: ${dirLabel}\n`;
    text += `• Horario Oficial: ${schedule}\n`;
    text += `• Ocupación Actual: ${seatedCount} de 50 Asientos Asignados\n`;
    text += `• Fecha del Reporte: ${new Date().toLocaleDateString('es-MX', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}\n\n`;
    text += `LISTADO DETALLADO DE PASAJEROS ASIGNADOS:\n`;
    text += `---------------------------------------------------------\n`;

    let count = 0;
    for (let i = 1; i <= 50; i++) {
      const pass = occupiedSeatsMap.get(i);
      if (pass) {
        count++;
        const seatTag = i < 10 ? `#0${i}` : `#${i}`;
        const rot = (pass.form?.rotation || (pass as any).profiles?.rotation || 'A').toUpperCase();
        const isVac = isVacationExtended(pass);
        const isLastMin = pass.form?.is_last_minute || pass.form?.important_note?.toLowerCase().includes('moment');
        const rotTag = isLastMin ? `[Rol ${rot} · SALIDA MOMENTÁNEA]` : isVac ? `[Rol ${rot} · Reingreso Vacaciones]` : `[Rol ${rot}]`;
        const specificPoint = tripDirection === 'salida'
          ? (pass.dropoff_location || pass.destination)
          : (pass.return_pickup_location || pass.form?.return_pickup_location || pass.dropoff_location || pass.destination);
        const noteTag = pass.form?.important_note ? ` (⚡ ${pass.form.important_note})` : '';
        text += `${seatTag} | ${pass.applicant_name} (Nómina: ${pass.applicant_payroll}) | ${rotTag} | ${pass.applicant_department} | Baja/Aborda: ${specificPoint}${noteTag}\n`;
      }
    }

    if (count === 0) {
      text += `(Sin pasajeros asignados actualmente en esta unidad)\n`;
    }

    text += `---------------------------------------------------------\n`;
    text += `* NOTA PARA GARITA SEPMISA: Se anexa archivo Excel oficial para cotejo en pluma con el gafete de cada trabajador.\n`;
    text += `Supervisión de Campamento — Minera La Encantada\n`;

    return text;
  };

  // Copiar el texto del manifiesto al portapapeles
  const handleCopyEmailText = () => {
    const text = generateManifestEmailBody();
    navigator.clipboard.writeText(text);
    setEmailCopied(true);
    showToast('📋 Texto del manifiesto copiado al portapapeles');
    setTimeout(() => setEmailCopied(false), 2500);
  };

  // 1. Abrir en Gmail Web directamente (ideal para usuarios con Gmail en Chrome)
  const handleSendViaGmail = () => {
    handleExportExcel();
    const dirLabel = tripDirection === 'salida' ? 'Salida MLE ➔ Ciudades' : 'Regreso Ciudades ➔ MLE';
    const subject = `Manifiesto de Transporte MLE - ${selectedBus.name} (${dirLabel}) - ${new Date().toISOString().slice(0, 10)}`;
    const body = generateManifestEmailBody();

    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(sepmisaEmail.trim())}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    window.open(gmailUrl, '_blank');
    showToast(`✉️ Abriendo Gmail con manifiesto preparado. Adjunta el Excel descargado y da clic en Enviar.`);
    setShowEmailModal(false);
  };

  // 2. Abrir en Outlook Web
  const handleSendViaOutlook = () => {
    handleExportExcel();
    const dirLabel = tripDirection === 'salida' ? 'Salida MLE ➔ Ciudades' : 'Regreso Ciudades ➔ MLE';
    const subject = `Manifiesto de Transporte MLE - ${selectedBus.name} (${dirLabel}) - ${new Date().toISOString().slice(0, 10)}`;
    const body = generateManifestEmailBody();

    const outlookUrl = `https://outlook.office.com/mail/deeplink/compose?to=${encodeURIComponent(sepmisaEmail.trim())}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    window.open(outlookUrl, '_blank');
    showToast(`✉️ Abriendo Outlook Web con el manifiesto.`);
    setShowEmailModal(false);
  };

  // 3. Abrir en app de correo local (Windows Mail / Outlook desktop)
  const handleSendViaMailto = () => {
    handleExportExcel();
    const dirLabel = tripDirection === 'salida' ? 'Salida MLE ➔ Ciudades' : 'Regreso Ciudades ➔ MLE';
    const subject = `Manifiesto de Transporte MLE - ${selectedBus.name} (${dirLabel}) - ${new Date().toISOString().slice(0, 10)}`;
    const body = generateManifestEmailBody();

    const mailtoUrl = `mailto:${encodeURIComponent(sepmisaEmail.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = mailtoUrl;
    showToast(`✉️ Abriendo aplicación de correo de tu equipo...`);
    setShowEmailModal(false);
  };

  // 4. Compartir por WhatsApp Web / Móvil a Garita o Chofer
  const handleSendViaWhatsApp = () => {
    const body = generateManifestEmailBody();
    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(body)}`;
    window.open(waUrl, '_blank');
    showToast(`📲 Abriendo WhatsApp con el listado oficial de pasajeros`);
  };

  // 5. Copiar tabla enriquecida (HTML) al portapapeles para pegar con diseño completo en Gmail (Ctrl+V)
  const handleCopyFormattedTable = async () => {
    try {
      const dirLabel = tripDirection === 'salida' ? 'Salida de Mina (MLE ➔ Ciudades)' : 'Regreso de Ciudades a Mina (MLE)';
      const schedule = tripDirection === 'salida' ? selectedBus.outbound.fullSchedule : selectedBus.inbound.fullSchedule;

      let rows = '';
      for (let i = 1; i <= 50; i++) {
        const pass = occupiedSeatsMap.get(i);
        if (pass) {
          const seatTag = i < 10 ? `#0${i}` : `#${i}`;
          const rot = (pass.form?.rotation || (pass as any).profiles?.rotation || 'A').toUpperCase();
          const isVac = isVacationExtended(pass);
          const isLastMin = pass.form?.is_last_minute || pass.form?.important_note?.toLowerCase().includes('moment');
          const rotText = isLastMin ? `Rol ${rot} (Momentánea)` : isVac ? `Rol ${rot} (Vacaciones)` : `Rol ${rot}`;
          const specificPoint = tripDirection === 'salida'
            ? (pass.dropoff_location || pass.destination)
            : (pass.return_pickup_location || pass.form?.return_pickup_location || pass.dropoff_location || pass.destination);
          const noteHtml = pass.form?.important_note ? `<div style="font-size: 8.5pt; color: #b45309; font-weight: bold;">⚡ ${pass.form.important_note}</div>` : '';

          rows += `
            <tr style="border-bottom: 1px solid #cbd5e1; height: 28px;">
              <td style="padding: 6px 8px; text-align: center; font-weight: bold; color: #563098;">${seatTag}</td>
              <td style="padding: 6px 8px; font-weight: bold; color: #0f172a;">${pass.applicant_name}${noteHtml}</td>
              <td style="padding: 6px 8px; text-align: center; font-family: monospace;">${pass.applicant_payroll}</td>
              <td style="padding: 6px 8px; text-align: center; font-weight: bold; background-color: ${isLastMin ? '#fef3c7' : '#fff'}; color: ${isLastMin ? '#92400e' : 'inherit'};">${rotText}</td>
              <td style="padding: 6px 8px;">${pass.applicant_department || 'Operaciones'}</td>
              <td style="padding: 6px 8px; font-weight: bold; color: #0369a1;">${pass.destination || '---'}</td>
              <td style="padding: 6px 8px; background-color: #fefce8; color: #713f12; font-weight: bold;">${specificPoint}</td>
            </tr>
          `;
        }
      }

      const fullHtml = `
        <div style="font-family: Calibri, 'Segoe UI', Arial, sans-serif; max-width: 800px; color: #0f172a;">
          <div style="background-color: #071754; color: #ffffff; padding: 10px 14px; font-size: 15pt; font-weight: bold; text-align: center;">
            FIRST MAJESTIC SILVER CORP. &mdash; OPERACI&Oacute;N LA ENCANTADA
          </div>
          <div style="background-color: #563098; color: #ffffff; padding: 6px 14px; font-size: 11pt; font-weight: bold; text-align: center;">
            MANIFIESTO OFICIAL DE TRANSPORTE Y CONTROL EN GARITA SEPMISA
          </div>
          <div style="padding: 10px 12px; background-color: #f8fafc; border: 1px solid #cbd5e1; margin: 8px 0; font-size: 11pt; line-height: 1.5;">
            <strong>Unidad de Transporte:</strong> ${selectedBus.name} (Capacidad 50 Pax)<br>
            <strong>Sentido de Corrida:</strong> ${dirLabel}<br>
            <strong>Horario Oficial:</strong> ${schedule}<br>
            <strong>Ocupaci&oacute;n:</strong> ${occupiedSeatsMap.size} Asientos Asignados &nbsp;|&nbsp; ${50 - occupiedSeatsMap.size} Libres
          </div>
          <table border="1" cellpadding="6" cellspacing="0" style="border-collapse: collapse; width: 100%; font-size: 10pt; font-family: Calibri, 'Segoe UI', Arial, sans-serif;">
            <thead>
              <tr style="background-color: #1e293b; color: #ffffff;">
                <th style="padding: 6px 8px;">Asiento</th>
                <th style="padding: 6px 8px; text-align: left;">Colaborador</th>
                <th style="padding: 6px 8px;">N&oacute;mina</th>
                <th style="padding: 6px 8px;">Rol Oficial</th>
                <th style="padding: 6px 8px; text-align: left;">Departamento</th>
                <th style="padding: 6px 8px;">Destino</th>
                <th style="padding: 6px 8px; text-align: left;">Punto Baja / Aborda</th>
              </tr>
            </thead>
            <tbody>
              ${rows || '<tr><td colspan="7" style="text-align: center; padding: 12px; color: #64748b;">(Sin pasajeros asignados)</td></tr>'}
            </tbody>
          </table>
          <p style="margin-top: 10px; font-size: 9.5pt; color: #64748b;">
            Supervisi&oacute;n de Campamento &mdash; Operaci&oacute;n La Encantada
          </p>
        </div>
      `;

      const plainText = generateManifestEmailBody();

      if (navigator.clipboard && window.ClipboardItem) {
        const blobHtml = new Blob([fullHtml], { type: 'text/html' });
        const blobText = new Blob([plainText], { type: 'text/plain' });
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': blobHtml,
            'text/plain': blobText
          })
        ]);
        setEmailCopied(true);
        showToast('📋 ¡Tabla con diseño visual copiada! Dale Ctrl+V en Gmail para pegarla.');
        setTimeout(() => setEmailCopied(false), 3000);
      } else {
        navigator.clipboard.writeText(plainText);
        setEmailCopied(true);
        showToast('📋 Texto copiado');
        setTimeout(() => setEmailCopied(false), 2500);
      }
    } catch {
      handleCopyEmailText();
    }
  };

  // Alias para retrocompatibilidad
  const handleSendEmailSubmit = () => {
    handleSendViaGmail();
  };

  // Calcular si un colaborador tiene vacaciones / permiso extendido (> 7 días)
  const isVacationExtended = (pass: RequestRecord) => {
    if (!pass.start_date || !pass.return_date) return false;
    const start = new Date(pass.start_date).getTime();
    const end = new Date(pass.return_date).getTime();
    const diffDays = Math.round((end - start) / (1000 * 60 * 60 * 24));
    return diffDays > 8; // Más de una semana de descanso
  };

  const getVacationDays = (pass: RequestRecord) => {
    if (!pass.start_date || !pass.return_date) return 7;
    const start = new Date(pass.start_date).getTime();
    const end = new Date(pass.return_date).getTime();
    return Math.round((end - start) / (1000 * 60 * 60 * 24));
  };

  // Clasificación de descansos (14x7, Vacaciones, Salida Diferida por Jefatura)
  const getRestClassification = (pass: RequestRecord) => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    let start = pass.start_date ? new Date(pass.start_date + 'T00:00:00') : new Date(now);
    if (isNaN(start.getTime())) start = new Date(now);

    let end = pass.return_date ? new Date(pass.return_date + 'T00:00:00') : new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
    if (isNaN(end.getTime())) end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);

    const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
    const daysRemaining = Math.round((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    const isOverdue = daysRemaining < 0;

    const startDay = start.getDay(); // 0: Dom, 1: Lun, 2: Mar, 3: Mié, 4: Jue, 5: Vie, 6: Sáb
    const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const startDayName = dayNames[startDay];

    const startFormatted = start.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' });
    const returnFormatted = end.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });

    // 1. Vacaciones extendidas (> 10 días, típicamente 14 o 21 días)
    if (totalDays > 10) {
      return {
        type: 'vacaciones',
        label: `🌴 Vacaciones (${totalDays} días)`,
        badgeColor: '#92400e',
        badgeBg: '#fef3c7',
        totalDays,
        daysRemaining,
        isOverdue,
        startDayName,
        startFormatted,
        returnFormatted
      };
    }

    // 2. Salida diferida por requerimiento de jefatura (salió viernes, sábado, domingo o lunes posterior al jueves de corte)
    const isDeferred = startDay === 5 || startDay === 6 || startDay === 0 || startDay === 1;
    if (isDeferred) {
      return {
        type: 'diferida',
        label: `🕒 Salida Diferida (${startDayName})`,
        badgeColor: '#6b21a8',
        badgeBg: '#f3e8ff',
        totalDays,
        daysRemaining,
        isOverdue,
        startDayName,
        startFormatted,
        returnFormatted
      };
    }

    // 3. Descanso regular oficial 14x7
    return {
      type: 'regular',
      label: '🟢 Descanso Regular (14×7)',
      badgeColor: '#15803d',
      badgeBg: '#f0fdf4',
      totalDays,
      daysRemaining,
      isOverdue,
      startDayName,
      startFormatted,
      returnFormatted
    };
  };

  // Colaboradores que están actualmente de descanso fuera de la unidad
  const currentRestPasses = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return approvedPasses.filter(p => {
      // Si ya reingresó formalmente a mina, ya no está fuera
      if (p.returned_at) return false;

      // 1. Si ya abordó el camión oficial y no ha regresado -> ESTÁ EN DESCANSO FUERA DE MINA
      if (p.boarded_at) return true;

      // 2. Si es salida autorizada y su fecha de inicio ya comenzó
      if (p.start_date) {
        const start = new Date(p.start_date + 'T00:00:00');
        if (!isNaN(start.getTime()) && today >= start) return true;
      }

      return false;
    });
  }, [approvedPasses]);

  // Métricas del Censo de Descanso
  const censoMetrics = useMemo(() => {
    let rolACount = 0;
    let rolAVac = 0;
    let rolADif = 0;

    let rolBCount = 0;
    let rolBVac = 0;
    let rolBDif = 0;

    let rolCCount = 0;
    let rolCVac = 0;
    let rolCDif = 0;

    let totalVac = 0;
    let totalDif = 0;

    currentRestPasses.forEach(p => {
      const rot = (p.role || p.applicant_role || p.rotation || p.form?.rotation || (p as any).profiles?.rotation || 'A').toString().toUpperCase();
      const cls = getRestClassification(p);

      if (cls.type === 'vacaciones') totalVac++;
      if (cls.type === 'diferida') totalDif++;

      if (rot.includes('B')) {
        rolBCount++;
        if (cls.type === 'vacaciones') rolBVac++;
        if (cls.type === 'diferida') rolBDif++;
      } else if (rot.includes('C')) {
        rolCCount++;
        if (cls.type === 'vacaciones') rolCVac++;
        if (cls.type === 'diferida') rolCDif++;
      } else {
        rolACount++;
        if (cls.type === 'vacaciones') rolAVac++;
        if (cls.type === 'diferida') rolADif++;
      }
    });

    return {
      total: currentRestPasses.length,
      rolACount,
      rolAVac,
      rolADif,
      rolBCount,
      rolBVac,
      rolBDif,
      rolCCount,
      rolCVac,
      rolCDif,
      totalVac,
      totalDif
    };
  }, [currentRestPasses]);

  // Filtrado de la lista del Censo
  const filteredCensoPasses = useMemo(() => {
    return currentRestPasses.filter(p => {
      const rot = (p.role || p.applicant_role || p.rotation || p.form?.rotation || (p as any).profiles?.rotation || 'A').toString().toUpperCase();
      if (censoFilterRole !== 'TODOS' && !rot.includes(censoFilterRole)) return false;

      const cls = getRestClassification(p);
      if (censoFilterType !== 'TODOS' && cls.type !== censoFilterType) return false;

      if (censoSearch.trim()) {
        const q = censoSearch.toLowerCase().trim();
        const matches =
          (p.applicant_name && p.applicant_name.toLowerCase().includes(q)) ||
          (p.applicant_payroll && p.applicant_payroll.toLowerCase().includes(q)) ||
          (p.applicant_position && p.applicant_position.toLowerCase().includes(q)) ||
          (p.applicant_department && p.applicant_department.toLowerCase().includes(q)) ||
          (p.destination && p.destination.toLowerCase().includes(q)) ||
          (p.dropoff_location && p.dropoff_location.toLowerCase().includes(q));
        if (!matches) return false;
      }

      return true;
    });
  }, [currentRestPasses, censoFilterRole, censoFilterType, censoSearch]);

  // Cálculo de la fecha de relevo oficial de este próximo Jueves
  const relevoThursday = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const day = now.getDay(); // 0=Dom, 4=Jue
    const daysUntilThu = (4 - day + 7) % 7;
    const thu = new Date(now);
    thu.setDate(now.getDate() + daysUntilThu);
    return thu;
  }, []);

  const relevoThursdayStr = useMemo(() => {
    return relevoThursday.toLocaleDateString('es-MX', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }, [relevoThursday]);

  // Colaboradores que deben reingresar en este relevo de Jueves (ventana de -3 a +3 días del Jueves)
  const reenteringPasses = useMemo(() => {
    const thu = new Date(relevoThursday);
    const windowStart = new Date(thu);
    windowStart.setDate(windowStart.getDate() - 3); // Lunes/Martes
    const windowEnd = new Date(thu);
    windowEnd.setDate(windowEnd.getDate() + 3); // Domingo

    return approvedPasses.filter(p => {
      if (p.returned_at) return false;
      if (!p.return_date) return false;

      const retDate = new Date(p.return_date + 'T00:00:00');
      return retDate >= windowStart && retDate <= windowEnd;
    });
  }, [approvedPasses, relevoThursday]);

  // Detección automática del rol que está reingresando mayoritariamente en este relevo
  const detectedIncomingRole = useMemo(() => {
    const counts: Record<string, number> = { A: 0, B: 0, C: 0 };
    reenteringPasses.forEach(p => {
      const rot = (p.form?.rotation || (p as any).profiles?.rotation || 'A').toUpperCase();
      if (counts[rot] !== undefined) counts[rot]++;
    });

    let maxR = 'C';
    let maxC = -1;
    (['A', 'B', 'C'] as const).forEach(r => {
      if (counts[r] > maxC) {
        maxC = counts[r];
        maxR = r;
      }
    });
    return maxR;
  }, [reenteringPasses]);

  const activeRelevoRole = relevoIncomingRole === 'AUTO' ? detectedIncomingRole : relevoIncomingRole;

  // Filtrado de reingresos del relevo
  const filteredRelevoPasses = useMemo(() => {
    return reenteringPasses.filter(p => {
      const isParticular = p.form?.requires_bus === false || p.destination === 'Particular';

      if (relevoFilterSeatStatus === 'asignado') {
        if (!p.return_seat || isParticular) return false;
      } else if (relevoFilterSeatStatus === 'pendiente') {
        if (p.return_seat || isParticular) return false;
      } else if (relevoFilterSeatStatus === 'particular') {
        if (!isParticular) return false;
      }

      if (relevoFilterCity !== 'TODAS') {
        const destNorm = (p.destination || '').toLowerCase();
        const dropNorm = (p.dropoff_location || '').toLowerCase();
        const pickNorm = (p.form?.return_pickup_location || '').toLowerCase();
        const qCity = relevoFilterCity.toLowerCase();
        if (!destNorm.includes(qCity) && !dropNorm.includes(qCity) && !pickNorm.includes(qCity)) {
          return false;
        }
      }

      if (relevoSearch.trim()) {
        const q = relevoSearch.toLowerCase().trim();
        const matches =
          (p.applicant_name && p.applicant_name.toLowerCase().includes(q)) ||
          (p.applicant_payroll && p.applicant_payroll.toLowerCase().includes(q)) ||
          (p.applicant_position && p.applicant_position.toLowerCase().includes(q)) ||
          (p.applicant_department && p.applicant_department.toLowerCase().includes(q)) ||
          (p.form?.return_pickup_location && p.form?.return_pickup_location.toLowerCase().includes(q)) ||
          (p.destination && p.destination.toLowerCase().includes(q));
        if (!matches) return false;
      }

      return true;
    });
  }, [reenteringPasses, relevoFilterSeatStatus, relevoFilterCity, relevoSearch]);

  // Agrupación por ciudad / destino de abordaje para la vista de reingreso
  const relevoGroupedByCity = useMemo(() => {
    const groups = new Map<string, RequestRecord[]>();

    filteredRelevoPasses.forEach(p => {
      const city = p.destination || 'Durango';
      if (!groups.has(city)) {
        groups.set(city, []);
      }
      groups.get(city)!.push(p);
    });

    return Array.from(groups.entries()).map(([cityName, passes]) => ({
      cityName,
      passes
    }));
  }, [filteredRelevoPasses]);

  // Conteos de estatus para el relevo
  const relevoSeatedCount = useMemo(() => {
    return filteredRelevoPasses.filter(p => !!p.return_seat && p.destination !== 'Particular').length;
  }, [filteredRelevoPasses]);

  const relevoUnseatedCount = useMemo(() => {
    return filteredRelevoPasses.filter(p => !p.return_seat && p.destination !== 'Particular' && p.form?.requires_bus !== false).length;
  }, [filteredRelevoPasses]);

  const relevoParticularCount = useMemo(() => {
    return filteredRelevoPasses.filter(p => p.destination === 'Particular' || p.form?.requires_bus === false).length;
  }, [filteredRelevoPasses]);

  // Exportar Censo de Personal en Descanso a Excel Corporativo (.xls)
  const handleExportCensoExcel = () => {
    const filename = `Censo_Personal_Descanso_Roles_${new Date().toISOString().slice(0, 10)}.xls`;
    const todayStr = new Date().toLocaleDateString('es-MX', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    const rowsHtml = filteredCensoPasses.map((p, idx) => {
      const cls = getRestClassification(p);
      const rot = (p.form?.rotation || (p as any).profiles?.rotation || 'A').toUpperCase();
      const isVacation = cls.type === 'vacaciones';
      const bgColor = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      const statusBg = isVacation ? '#fef3c7' : '#e0f2fe';
      const statusColor = isVacation ? '#92400e' : '#0369a1';

      return `
        <tr style="mso-height-source: auto; background-color: ${bgColor};">
          <td class="xlWrap" style="text-align: center; border: 1px solid #cbd5e1; font-weight: bold; vertical-align: middle;">${idx + 1}</td>
          <td class="xlWrap" style="text-align: left; border: 1px solid #cbd5e1; font-weight: bold; padding: 6px 8px; vertical-align: middle;">${p.applicant_name}</td>
          <td class="xlWrap" style="text-align: center; border: 1px solid #cbd5e1; vertical-align: middle; font-family: Consolas, monospace;">${p.applicant_payroll}</td>
          <td class="xlWrap" style="text-align: center; border: 1px solid #cbd5e1; font-weight: bold; background-color: #f1f5f9; vertical-align: middle;">Rol ${rot}</td>
          <td class="xlWrap" style="text-align: left; border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: middle;">${p.applicant_position || '---'}</td>
          <td class="xlWrap" style="text-align: left; border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: middle;">${p.applicant_department || '---'}</td>
          <td class="xlWrap" style="text-align: center; border: 1px solid #cbd5e1; background-color: ${statusBg}; color: ${statusColor}; font-weight: bold; vertical-align: middle;">${cls.label}</td>
          <td class="xlWrap" style="text-align: center; border: 1px solid #cbd5e1; vertical-align: middle;">${p.start_date || '---'}</td>
          <td class="xlWrap" style="text-align: center; border: 1px solid #cbd5e1; font-weight: bold; vertical-align: middle;">${p.return_date || '---'}</td>
          <td class="xlWrap" style="text-align: center; border: 1px solid #cbd5e1; vertical-align: middle;">${cls.totalDays} d&iacute;as</td>
          <td class="xlWrap" style="text-align: center; border: 1px solid #cbd5e1; font-weight: bold; color: ${cls.daysRemaining < 0 ? '#dc2626' : '#15803d'}; vertical-align: middle;">
            ${cls.daysRemaining < 0 ? `Vencido (${Math.abs(cls.daysRemaining)}d)` : `${cls.daysRemaining} d&iacute;as`}
          </td>
          <td class="xlWrap" style="text-align: center; border: 1px solid #cbd5e1; vertical-align: middle;">${p.destination || '---'}</td>
          <td class="xlWrap" style="text-align: left; border: 1px solid #cbd5e1; padding: 6px 8px; background-color: #fffbeb; vertical-align: middle;">${p.dropoff_location || p.destination || '---'}</td>
        </tr>
      `;
    }).join('');

    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
        <!--[if gte mso 9]>
        <xml>
          <x:ExcelWorkbook>
            <x:ExcelWorksheets>
              <x:ExcelWorksheet>
                <x:Name>Censo de Descanso</x:Name>
                <x:WorksheetOptions>
                  <x:DisplayGridlines/>
                  <x:Print>
                    <x:ValidPrinterInfo/>
                    <x:PaperSizeIndex>9</x:PaperSizeIndex>
                    <x:Orientation>Landscape</x:Orientation>
                    <x:FitToPage/>
                  </x:Print>
                  <x:PageSetup>
                    <x:Layout x:Orientation="Landscape"/>
                    <x:FitToPage/>
                    <x:FitToWidth>1</x:FitToWidth>
                    <x:FitToHeight>0</x:FitToHeight>
                  </x:PageSetup>
                </x:WorksheetOptions>
              </x:ExcelWorksheet>
            </x:ExcelWorksheets>
          </x:ExcelWorkbook>
        </xml>
        <![endif]-->
        <style>
          br { mso-data-placement: same-cell; }
          body { font-family: Calibri, 'Segoe UI', Arial, sans-serif; font-size: 11pt; }
          table { border-collapse: collapse; table-layout: fixed; width: 100%; }
          th { font-family: Calibri, 'Segoe UI', Arial, sans-serif; font-size: 9.5pt; vertical-align: middle; white-space: normal; word-wrap: break-word; mso-style-parent: style0; }
          td { font-family: Calibri, 'Segoe UI', Arial, sans-serif; font-size: 9.5pt; vertical-align: middle; white-space: normal; word-wrap: break-word; mso-style-parent: style0; }
          .xlWrap { white-space: normal !important; word-wrap: break-word !important; mso-style-parent: style0; }
        </style>
      </head>
      <body>
        <table border="1" cellpadding="6" cellspacing="0" style="border-collapse: collapse; table-layout: fixed;">
          <colgroup>
            <col width="45" style="width: 34pt;" />
            <col width="220" style="width: 165pt;" />
            <col width="90" style="width: 68pt;" />
            <col width="75" style="width: 56pt;" />
            <col width="140" style="width: 105pt;" />
            <col width="130" style="width: 98pt;" />
            <col width="140" style="width: 105pt;" />
            <col width="100" style="width: 75pt;" />
            <col width="110" style="width: 82pt;" />
            <col width="85" style="width: 64pt;" />
            <col width="100" style="width: 75pt;" />
            <col width="110" style="width: 82pt;" />
            <col width="240" style="width: 180pt;" />
          </colgroup>
          <tr>
            <th colspan="13" style="background-color: #071754; color: #ffffff; font-size: 15pt; font-weight: bold; text-align: center; height: 38px; border: 1.5px solid #071754;">
              FIRST MAJESTIC SILVER CORP. &mdash; OPERACI&Oacute;N LA ENCANTADA
            </th>
          </tr>
          <tr>
            <th colspan="13" style="background-color: #0d2370; color: #e2e8f0; font-size: 11pt; font-weight: bold; text-align: center; height: 26px; border: 1px solid #071754;">
              CENSO DE PERSONAL EN PERIODO DE DESCANSO Y VACACIONES (SISTEMA 14&times;7)
            </th>
          </tr>
          <tr><td colspan="13" style="height: 10px; border: none;"></td></tr>
          <tr>
            <td colspan="3" style="background-color: #f1f5f9; color: #475569; font-weight: bold; border: 1px solid #cbd5e1;">FECHA DE CORTE:</td>
            <td colspan="4" style="border: 1px solid #cbd5e1; font-weight: bold; text-transform: capitalize;">${todayStr}</td>
            <td colspan="3" style="background-color: #f1f5f9; color: #475569; font-weight: bold; border: 1px solid #cbd5e1;">TOTAL COLABORADORES EN CENSO:</td>
            <td colspan="3" style="background-color: #f0fdf4; color: #166534; font-weight: bold; border: 1px solid #86efac; text-align: center;">${filteredCensoPasses.length} Registros</td>
          </tr>
          <tr><td colspan="13" style="height: 10px; border: none;"></td></tr>
          <tr style="height: 30px;">
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #475569; width: 45px;">No.</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: left; border: 1px solid #475569; width: 220px; padding-left: 8px;">Colaborador</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #475569; width: 90px;">N&oacute;mina</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #475569; width: 75px;">Rol</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: left; border: 1px solid #475569; width: 140px; padding-left: 8px;">Puesto</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: left; border: 1px solid #475569; width: 130px; padding-left: 8px;">Departamento</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #475569; width: 140px;">Tipo de Ausencia</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #475569; width: 100px;">Fecha Salida</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #475569; width: 110px;">Programado Regreso</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #475569; width: 85px;">D&iacute;as Tot.</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #475569; width: 100px;">D&iacute;as Rest.</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #475569; width: 110px;">Ciudad</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: left; border: 1px solid #475569; width: 200px; padding-left: 8px;">Lugar de Bajada</th>
          </tr>
          ${filteredCensoPasses.length > 0 ? rowsHtml : `
            <tr><td colspan="13" style="text-align: center; padding: 16px; color: #64748b; border: 1px solid #cbd5e1;">No hay registros en descanso actualmente</td></tr>
          `}
        </table>
      </body>
      </html>
    `;

    const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('📊 Censo corporativo exportado a Excel (.xls)');
  };

  // Exportar Manifiesto de Reingreso (Jueves) a Excel Corporativo (.xls)
  const handleExportRelevoExcel = () => {
    const filename = `Manifiesto_Reingreso_Relevo_Rol_${activeRelevoRole}_${new Date().toISOString().slice(0, 10)}.xls`;
    const todayStr = new Date().toLocaleDateString('es-MX', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    const rowsHtml = filteredRelevoPasses.map((p, idx) => {
      const rot = (p.form?.rotation || (p as any).profiles?.rotation || 'A').toUpperCase();
      const isVacationReturn = isVacationExtended(p);
      const isOtherRole = rot !== activeRelevoRole;
      const condition = isVacationReturn
        ? `Reingreso Vacaciones (Rol ${rot})`
        : isOtherRole
        ? `Reingreso Especial (Rol ${rot})`
        : `Rol Oficial ${rot}`;
      const busName = p.return_bus ? (activeRoutes.find(b => b.id === p.return_bus)?.name || p.return_bus) : 'Por Asignar';
      const seat = p.return_seat ? `#${p.return_seat < 10 ? '0' + p.return_seat : p.return_seat}` : 'Sin Asiento';
      const isParticular = p.form?.requires_bus === false || p.destination === 'Particular';
      const bgColor = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      const conditionBg = isVacationReturn ? '#fef3c7' : isOtherRole ? '#f1f5f9' : '#e0f2fe';
      const conditionColor = isVacationReturn ? '#92400e' : isOtherRole ? '#475569' : '#0369a1';

      return `
        <tr style="mso-height-source: auto; background-color: ${bgColor};">
          <td class="xlWrap" style="text-align: center; border: 1px solid #cbd5e1; font-weight: bold; vertical-align: middle;">${idx + 1}</td>
          <td class="xlWrap" style="text-align: left; border: 1px solid #cbd5e1; font-weight: bold; padding: 6px 8px; vertical-align: middle;">${p.applicant_name}</td>
          <td class="xlWrap" style="text-align: center; border: 1px solid #cbd5e1; vertical-align: middle; font-family: Consolas, monospace;">${p.applicant_payroll}</td>
          <td class="xlWrap" style="text-align: left; border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: middle;">${p.applicant_position || '---'}</td>
          <td class="xlWrap" style="text-align: left; border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: middle;">${p.applicant_department || '---'}</td>
          <td class="xlWrap" style="text-align: center; border: 1px solid #cbd5e1; font-weight: bold; vertical-align: middle;">Rol ${rot}</td>
          <td class="xlWrap" style="text-align: center; border: 1px solid #cbd5e1; background-color: ${conditionBg}; color: ${conditionColor}; font-weight: bold; vertical-align: middle;">${condition}</td>
          <td class="xlWrap" style="text-align: left; border: 1px solid #cbd5e1; padding: 6px 8px; background-color: #fffbeb; vertical-align: middle;">${p.form?.return_pickup_location || p.dropoff_location || p.destination || 'Por confirmar'}</td>
          <td class="xlWrap" style="text-align: left; border: 1px solid #cbd5e1; padding: 6px 8px; font-weight: bold; color: #0d2370; vertical-align: middle;">${isParticular ? 'Veh&iacute;culo Propio' : busName}</td>
          <td class="xlWrap" style="text-align: center; border: 1px solid #cbd5e1; font-weight: bold; color: ${p.return_seat ? '#15803d' : '#dc2626'}; vertical-align: middle;">${isParticular ? 'N/A' : seat}</td>
          <td class="xlWrap" style="text-align: center; border: 1px solid #cbd5e1; vertical-align: middle;">${isParticular ? 'Particular' : 'Autob&uacute;s Oficial'}</td>
        </tr>
      `;
    }).join('');

    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
        <!--[if gte mso 9]>
        <xml>
          <x:ExcelWorkbook>
            <x:ExcelWorksheets>
              <x:ExcelWorksheet>
                <x:Name>Reingresos Relevo</x:Name>
                <x:WorksheetOptions>
                  <x:DisplayGridlines/>
                  <x:Print>
                    <x:ValidPrinterInfo/>
                    <x:PaperSizeIndex>9</x:PaperSizeIndex>
                    <x:Orientation>Landscape</x:Orientation>
                    <x:FitToPage/>
                  </x:Print>
                  <x:PageSetup>
                    <x:Layout x:Orientation="Landscape"/>
                    <x:FitToPage/>
                    <x:FitToWidth>1</x:FitToWidth>
                    <x:FitToHeight>0</x:FitToHeight>
                  </x:PageSetup>
                </x:WorksheetOptions>
              </x:ExcelWorksheet>
            </x:ExcelWorksheets>
          </x:ExcelWorkbook>
        </xml>
        <![endif]-->
        <style>
          br { mso-data-placement: same-cell; }
          body { font-family: Calibri, 'Segoe UI', Arial, sans-serif; font-size: 11pt; }
          table { border-collapse: collapse; table-layout: fixed; width: 100%; }
          th { font-family: Calibri, 'Segoe UI', Arial, sans-serif; font-size: 9.5pt; vertical-align: middle; white-space: normal; word-wrap: break-word; mso-style-parent: style0; }
          td { font-family: Calibri, 'Segoe UI', Arial, sans-serif; font-size: 9.5pt; vertical-align: middle; white-space: normal; word-wrap: break-word; mso-style-parent: style0; }
          .xlWrap { white-space: normal !important; word-wrap: break-word !important; mso-style-parent: style0; }
        </style>
      </head>
      <body>
        <table border="1" cellpadding="6" cellspacing="0" style="border-collapse: collapse; table-layout: fixed;">
          <colgroup>
            <col width="45" style="width: 34pt;" />
            <col width="220" style="width: 165pt;" />
            <col width="90" style="width: 68pt;" />
            <col width="140" style="width: 105pt;" />
            <col width="130" style="width: 98pt;" />
            <col width="65" style="width: 49pt;" />
            <col width="170" style="width: 128pt;" />
            <col width="240" style="width: 180pt;" />
            <col width="180" style="width: 135pt;" />
            <col width="85" style="width: 64pt;" />
            <col width="110" style="width: 82pt;" />
          </colgroup>
          <tr>
            <th colspan="11" style="background-color: #071754; color: #ffffff; font-size: 15pt; font-weight: bold; text-align: center; height: 38px; border: 1.5px solid #071754;">
              FIRST MAJESTIC SILVER CORP. &mdash; OPERACI&Oacute;N LA ENCANTADA
            </th>
          </tr>
          <tr>
            <th colspan="11" style="background-color: #0d2370; color: #e2e8f0; font-size: 11pt; font-weight: bold; text-align: center; height: 26px; border: 1px solid #071754;">
              MANIFIESTO OFICIAL DE REINGRESO A MINA &mdash; RELEVO DEL JUEVES (ROL ${activeRelevoRole})
            </th>
          </tr>
          <tr><td colspan="11" style="height: 10px; border: none;"></td></tr>
          <tr>
            <td colspan="2" style="background-color: #f1f5f9; color: #475569; font-weight: bold; border: 1px solid #cbd5e1;">FECHA PROGRAMADA:</td>
            <td colspan="3" style="border: 1px solid #cbd5e1; font-weight: bold; text-transform: capitalize;">${todayStr}</td>
            <td colspan="2" style="background-color: #f1f5f9; color: #475569; font-weight: bold; border: 1px solid #cbd5e1;">RESUMEN DE VIAJEROS:</td>
            <td colspan="4" style="background-color: #f0fdf4; color: #166534; font-weight: bold; border: 1px solid #86efac;">
              ${filteredRelevoPasses.length} Total Colaboradores &nbsp;|&nbsp; ${relevoSeatedCount + relevoUnseatedCount} en Autob&uacute;s &nbsp;|&nbsp; ${relevoParticularCount} Veh&iacute;culo Propio
            </td>
          </tr>
          <tr><td colspan="11" style="height: 10px; border: none;"></td></tr>
          <tr style="height: 30px;">
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #475569; width: 45px;">No.</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: left; border: 1px solid #475569; width: 220px; padding-left: 8px;">Colaborador</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #475569; width: 90px;">N&oacute;mina</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: left; border: 1px solid #475569; width: 140px; padding-left: 8px;">Puesto</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: left; border: 1px solid #475569; width: 130px; padding-left: 8px;">Departamento</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #475569; width: 65px;">Rol</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #475569; width: 170px;">Condici&oacute;n Reingreso</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: left; border: 1px solid #475569; width: 220px; padding-left: 8px;">Punto Oficial de Abordaje</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: left; border: 1px solid #475569; width: 180px; padding-left: 8px;">Cami&oacute;n Asignado</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #475569; width: 85px;">Asiento</th>
            <th style="background-color: #1e293b; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #475569; width: 110px;">Transporte</th>
          </tr>
          ${filteredRelevoPasses.length > 0 ? rowsHtml : `
            <tr><td colspan="11" style="text-align: center; padding: 16px; color: #64748b; border: 1px solid #cbd5e1;">No hay reingresos registrados para este relevo</td></tr>
          `}
          <tr><td colspan="11" style="height: 35px; border: none;"></td></tr>
          <tr>
            <td colspan="4" style="text-align: center; vertical-align: bottom; height: 70px; border: none;">
              <div style="border-top: 1.5px solid #0f172a; margin: 0 20px; padding-top: 6px;">
                <strong style="font-size: 10pt; color: #0f172a;">SUPERVISI&Oacute;N DE CAMPAMENTO</strong><br>
                <span style="font-size: 8.5pt; color: #64748b;">Coordinaci&oacute;n de Reingresos</span>
              </div>
            </td>
            <td colspan="3" style="text-align: center; vertical-align: bottom; height: 70px; border: none;">
              <div style="border-top: 1.5px solid #0f172a; margin: 0 15px; padding-top: 6px;">
                <strong style="font-size: 10pt; color: #0f172a;">GARITA SEPMISA</strong><br>
                <span style="font-size: 8.5pt; color: #64748b;">Control de Acceso</span>
              </div>
            </td>
            <td colspan="4" style="text-align: center; vertical-align: bottom; height: 70px; border: none;">
              <div style="border-top: 1.5px solid #0f172a; margin: 0 20px; padding-top: 6px;">
                <strong style="font-size: 10pt; color: #0f172a;">OPERADORES DE RUTA</strong><br>
                <span style="font-size: 8.5pt; color: #64748b;">Cotejo en Abordaje</span>
              </div>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `;

    const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('📋 Manifiesto de relevo corporativo exportado a Excel (.xls)');
  };

  // Redirigir a asignación de asiento de regreso para un colaborador
  const handleGoAssignReturnSeat = (pass: RequestRecord) => {
    setMainTab('camiones');
    setTripDirection('regreso');
    if (pass.return_bus) {
      setSelectedBusId(pass.return_bus);
    } else if (pass.departure_bus) {
      setSelectedBusId(pass.departure_bus);
    }
    setSelectedPassForSeat(pass);
    showToast(`📍 Selecciona o arrastra el asiento de regreso para ${pass.applicant_name}`);
  };

  // Renderizar las filas de asientos (50 asientos en total: 12 filas de 4 = 48 + Fila 13: 49, 50 y Sanitario)
  const renderBusSeats = () => {
    const rows = [];
    // 12 filas regulares de 4 asientos (1 a 48)
    for (let r = 0; r < 12; r++) {
      const s1 = r * 4 + 1; // Ventana Izq
      const s2 = r * 4 + 2; // Pasillo Izq
      const s3 = r * 4 + 3; // Pasillo Der
      const s4 = r * 4 + 4; // Ventana Der

      rows.push(
        <div key={`row-${r}`} className="bus-row">
          {renderSingleSeat(s1, 'Ventana')}
          {renderSingleSeat(s2, 'Pasillo')}
          <div className="bus-aisle-space">{r + 1}</div>
          {renderSingleSeat(s3, 'Pasillo')}
          {renderSingleSeat(s4, 'Ventana')}
        </div>
      );
    }

    // Fila 13: Asientos 49 y 50 a la izquierda + Pasillo + Baño / WC a la derecha
    rows.push(
      <div key="row-12" className="bus-row last-row">
        {renderSingleSeat(49, 'Ventana')}
        {renderSingleSeat(50, 'Pasillo')}
        <div className="bus-aisle-space">13</div>
        <div className="bus-wc-slot" title="Sanitario de la unidad">
          Sanitario / WC
        </div>
      </div>
    );

    return rows;
  };

  const renderSingleSeat = (seatNum: number, positionType: string) => {
    const occupant = occupiedSeatsMap.get(seatNum);
    const isOccupied = !!occupant;
    const isBoarded = tripDirection === 'salida' ? !!occupant?.boarded_at : !!occupant?.returned_at;
    const isLastMinute = !!occupant?.form?.is_last_minute || occupant?.form?.important_note?.toLowerCase().includes('moment');
    const isDragActive = !!(activeDrag && activeDrag.moved);
    const isTarget = dropTargetSeat === seatNum;
    const isSelected = selectedPassForSeat && occupant?.id === selectedPassForSeat.id;

    return (
      <div
        key={`seat-${seatNum}`}
        data-seat-num={seatNum}
        className={`seat-slot ${isOccupied ? 'occupied' : 'empty'} ${isBoarded ? 'seat-boarded' : ''} ${isLastMinute ? 'seat-last-minute' : ''} ${isDragActive ? 'is-drag-active' : ''} ${isTarget ? 'seat-drop-active' : ''} ${isSelected ? 'selected' : ''}`}
        style={
          isBoarded
            ? isLastMinute
              ? {
                  background: '#fffdf0',
                  borderColor: '#f59e0b',
                  boxShadow: '0 1px 4px rgba(245, 158, 11, 0.28)'
                }
              : {
                  background: '#f0fdf4',
                  borderColor: '#86efac',
                  boxShadow: '0 1px 3px rgba(34, 197, 94, 0.18)'
                }
            : isLastMinute
            ? {
                background: '#fffdf5',
                borderColor: '#f59e0b'
              }
            : undefined
        }
        onDragOver={e => {
          e.preventDefault();
          setDropTargetSeat(seatNum);
        }}
        onDragLeave={() => {
          if (dropTargetSeat === seatNum) setDropTargetSeat(null);
        }}
        onDrop={e => {
          e.preventDefault();
          if (draggedPass && !isBoarded) {
            handleAssignSeat(seatNum, draggedPass);
          }
        }}
        onClick={() => {
          if (selectedPassForSeat && !isOccupied) {
            handleAssignSeat(seatNum, selectedPassForSeat);
          }
        }}
        title={
          isOccupied
            ? `${occupant.applicant_name} (Nómina: ${occupant.applicant_payroll}) · Baja en: ${occupant.dropoff_location || occupant.destination}${occupant.form?.important_note ? ` · [NOTA: ${occupant.form.important_note}]` : ''}${isBoarded ? ' [Abordó Oficialmente]' : ''}`
            : `Asiento #${seatNum} (${positionType}) - Libre`
        }
      >
        <div className="seat-number-tag">
          <span>#{seatNum < 10 ? `0${seatNum}` : seatNum}</span>
          <span style={{ fontSize: 9, opacity: 0.65 }}>{positionType[0]}</span>
          {isOccupied && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  setSelectedQRPass(occupant);
                }}
                style={{
                  border: 'none',
                  background: isLastMinute ? '#fef3c7' : '#efe7ff',
                  borderRadius: 4,
                  cursor: 'pointer',
                  color: isLastMinute ? '#b45309' : '#563098',
                  padding: '1px 3px',
                  fontSize: 9,
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center'
                }}
                title="Ver Código QR Oficial del Pasajero"
              >
                <QrCode size={11} />
              </button>

              {isBoarded ? (
                <span
                  style={{
                    background: '#dcfce7',
                    color: '#15803d',
                    border: '1px solid #86efac',
                    borderRadius: 4,
                    padding: '1px 5px',
                    fontSize: 9,
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 2
                  }}
                  title={
                    occupant.boarded_at
                      ? `Abordó: ${new Date(occupant.boarded_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                      : 'Abordó oficialmente la unidad'
                  }
                >
                  ✓ Abordó
                </span>
              ) : (
                <>
                  {tripDirection === 'regreso' && sisterBuses.length > 0 && (
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        handleSwitchBusForPassenger(occupant, sisterBuses[0].id);
                      }}
                      style={{
                        border: 'none',
                        background: '#f1f5f9',
                        borderRadius: 4,
                        cursor: 'pointer',
                        color: '#0284c7',
                        padding: '1px 3px',
                        fontSize: 9,
                        fontWeight: 800,
                        display: 'flex',
                        alignItems: 'center'
                      }}
                      title={`Mover a ${sisterBuses[0].name}`}
                    >
                      ⇄
                    </button>
                  )}
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      handleUnseat(occupant);
                    }}
                    style={{
                      border: 'none',
                      background: 'none',
                      cursor: 'pointer',
                      color: '#ef4444',
                      padding: 0,
                      display: 'flex',
                      alignItems: 'center'
                    }}
                    title="Quitar pasajero del asiento"
                  >
                    <X size={12} />
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {isOccupied ? (
          <div>
            <div
              className="seat-passenger-name"
              style={{ color: isBoarded ? '#14532d' : undefined, fontWeight: isBoarded ? 800 : undefined }}
            >
              {occupant.applicant_name?.split(' ')[0]} {occupant.applicant_name?.split(' ')[1] || ''}
            </div>
            <div style={{ marginTop: 2, display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
              <span
                className="seat-dest-tag"
                style={{
                  background: isBoarded ? '#bbf7d0' : undefined,
                  color: isBoarded ? '#166534' : undefined,
                  border: isBoarded ? '1px solid #86efac' : undefined
                }}
              >
                {occupant.dropoff_location?.split(' ')[0] || occupant.destination || 'DGO'}
              </span>

              {isLastMinute && (
                <span
                  style={{
                    background: '#fef3c7',
                    color: '#92400e',
                    border: '1px solid #f59e0b',
                    borderRadius: 4,
                    padding: '0 4px',
                    fontSize: 8.5,
                    fontWeight: 900,
                    letterSpacing: '-0.02em',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 1
                  }}
                  title={occupant.form?.important_note || 'Salida Momentánea'}
                >
                  <Zap size={9} style={{ marginRight: 2 }} />
                  Momentánea
                </span>
              )}
            </div>
          </div>
        ) : (
          <div style={{ textAlign: 'center', opacity: 0.5, fontSize: 10 }}>
            {selectedPassForSeat ? (
              <span style={{ color: '#563098', fontWeight: 800 }}>+ Asignar</span>
            ) : (
              'Disponible'
            )}
          </div>
        )}
      </div>
    );
  };

  const isCampamentoAuthorized =
    currentUser.department === 'Campamento' &&
    ['supervisor', 'jefe_area', 'superintendente'].includes(currentUser.role);

  if (!isCampamentoAuthorized) {
    return (
      <div className="card pad" style={{ textAlign: 'center', padding: '50px 20px', maxWidth: 640, margin: '40px auto' }}>
        <AlertTriangle size={52} color="#dc2626" style={{ margin: '0 auto 16px' }} />
        <h2 style={{ fontSize: 20, color: 'var(--navy-950)', marginBottom: 8 }}>Acceso Restringido a Logística de Campamento</h2>
        <p style={{ color: 'var(--muted)', fontSize: 14, lineHeight: 1.6 }}>
          La asignación y distribución de asientos en los camiones de transporte es responsabilidad exclusiva del personal de <strong>Campamento</strong> (Supervisores, Jefes de Área y Superintendentes).
        </p>
        <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: 12 }}>
          Los Jefes de Área de otros departamentos y Recursos Humanos únicamente tienen facultades para autorizar los pases de salida.
        </p>
      </div>
    );
  }

  const occupancyCount = occupiedSeatsMap.size;
  const occupancyPercentage = Math.round((occupancyCount / 50) * 100);

  return (
    <div className="campamento-bus-view">
      {/* PESTAÑAS PRINCIPALES Y BARRA DE HERRAMIENTAS UNIFICADA */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 14,
          marginBottom: 20,
          borderBottom: '1px solid #e2e8f0',
          paddingBottom: 14,
          flexWrap: 'wrap'
        }}
      >
        {/* Pestañas de Navegación a la Izquierda */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className={`btn ${mainTab === 'camiones' ? 'primary' : 'ghost'}`}
            style={{
              fontWeight: 800,
              fontSize: 13,
              padding: '8px 16px',
              borderRadius: 12,
              gap: 8,
              background: mainTab === 'camiones' ? '#071754' : '#f8fafc',
              color: mainTab === 'camiones' ? '#ffffff' : '#475569',
              border: mainTab === 'camiones' ? 'none' : '1px solid #cbd5e1',
              cursor: 'pointer'
            }}
            onClick={() => setMainTab('camiones')}
          >
            <Bus size={16} /> Asignación de Camiones
          </button>

          <button
            type="button"
            className={`btn ${mainTab === 'censo_descansos' ? 'primary' : 'ghost'}`}
            style={{
              fontWeight: 800,
              fontSize: 13,
              padding: '8px 16px',
              borderRadius: 12,
              gap: 8,
              background: mainTab === 'censo_descansos' ? '#563098' : '#f8fafc',
              color: mainTab === 'censo_descansos' ? '#ffffff' : '#475569',
              border: mainTab === 'censo_descansos' ? 'none' : '1px solid #cbd5e1',
              cursor: 'pointer'
            }}
            onClick={() => setMainTab('censo_descansos')}
          >
            <Users size={16} /> Personal en Descanso (Censo 14×7)
            <span
              style={{
                background: mainTab === 'censo_descansos' ? 'rgba(255,255,255,0.25)' : '#efe7ff',
                color: mainTab === 'censo_descansos' ? '#ffffff' : '#563098',
                fontSize: 11,
                fontWeight: 800,
                padding: '2px 8px',
                borderRadius: 999
              }}
            >
              {currentRestPasses.length}
            </span>
          </button>

          <button
            type="button"
            className={`btn ${mainTab === 'relevos_jueves' ? 'primary' : 'ghost'}`}
            style={{
              fontWeight: 800,
              fontSize: 13,
              padding: '8px 16px',
              borderRadius: 12,
              gap: 8,
              background: mainTab === 'relevos_jueves' ? '#15803d' : '#f8fafc',
              color: mainTab === 'relevos_jueves' ? '#ffffff' : '#475569',
              border: mainTab === 'relevos_jueves' ? 'none' : '1px solid #cbd5e1',
              cursor: 'pointer'
            }}
            onClick={() => setMainTab('relevos_jueves')}
          >
            <CalendarCheck size={16} /> Reingresos del Relevo (Jueves)
            <span
              style={{
                background: mainTab === 'relevos_jueves' ? 'rgba(255,255,255,0.25)' : '#dcfce7',
                color: mainTab === 'relevos_jueves' ? '#ffffff' : '#15803d',
                fontSize: 11,
                fontWeight: 800,
                padding: '2px 8px',
                borderRadius: 999
              }}
            >
              {reenteringPasses.length}
            </span>
          </button>
        </div>

        {/* Botones de Acción Operativa a la Derecha */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            className="btn ghost btn-sm"
            onClick={() => loadPasses(true)}
            disabled={refreshing}
            style={{ gap: 6 }}
            title="Refrescar datos en vivo de la base de datos"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            {refreshing ? 'Actualizando...' : 'Refrescar'}
          </button>

          {mainTab === 'camiones' && (
            <>
              <button
                className="btn primary btn-sm"
                onClick={() => setShowRouteManager(true)}
                style={{ gap: 6, background: '#563098', borderColor: '#563098' }}
                title="Agregar o eliminar rutas de transporte y paradas oficiales de los camiones"
              >
                <PlusCircle size={14} /> Rutas y Paradas
              </button>

              <button
                className="btn primary btn-sm"
                onClick={handleExportExcel}
                style={{ gap: 6, background: '#15803d', borderColor: '#15803d' }}
                title="Descargar listado oficial en formato Excel / CSV para control en Garita SEPMISA"
              >
                <Download size={14} /> Exportar Excel
              </button>

              <button
                className="btn primary btn-sm"
                onClick={() => setShowManifest(true)}
                style={{ gap: 6, background: '#0284c7', borderColor: '#0284c7' }}
                title="Ver e imprimir manifiesto formal con firmas para Chofer y Garita SEPMISA"
              >
                <Printer size={14} /> Imprimir Manifiesto
              </button>

              <button
                className="btn primary btn-sm"
                onClick={() => setShowEmailModal(true)}
                style={{ gap: 6, background: '#0d9488', borderColor: '#0d9488' }}
                title="Enviar manifiesto oficial por correo electrónico a SEPMISA (pruebas con partidagarciaemiliano1@gmail.com)"
              >
                <Mail size={14} /> Enviar a SEPMISA
              </button>
            </>
          )}

          {mainTab === 'censo_descansos' && (
            <button
              className="btn primary btn-sm"
              onClick={handleExportCensoExcel}
              style={{ gap: 6, background: '#563098', borderColor: '#563098' }}
              title="Descargar censo completo de personal en descanso en formato Excel"
            >
              <Download size={15} /> Exportar Censo a Excel
            </button>
          )}

          {mainTab === 'relevos_jueves' && (
            <button
              className="btn primary btn-sm"
              onClick={handleExportRelevoExcel}
              style={{ gap: 6, background: '#15803d', borderColor: '#15803d' }}
              title="Descargar manifiesto de reingreso para choferes y garita SEPMISA"
            >
              <Download size={15} /> Exportar Manifiesto de Reingreso
            </button>
          )}
        </div>
      </div>

      {/* VISTA 1: ASIGNACIÓN DE CAMIONES */}
      {mainTab === 'camiones' && (
        <>
          {/* Switcher de Dirección del Viaje (Salida vs Regreso) */}
          <div className="card pad" style={{ marginBottom: 18, background: 'linear-gradient(135deg, #071754 0%, #152f8a 100%)', color: '#fff' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <span style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(255,255,255,0.7)', fontWeight: 800 }}>
              Dirección de la Corrida
            </span>
            <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
              <button
                className="btn"
                style={{
                  background: tripDirection === 'salida' ? '#fff' : 'rgba(255,255,255,0.15)',
                  color: tripDirection === 'salida' ? '#071754' : '#fff',
                  fontWeight: 800,
                  fontSize: 14,
                  gap: 8,
                  padding: '8px 18px',
                  borderRadius: 12
                }}
                onClick={() => {
                  setTripDirection('salida');
                  setSelectedPassForSeat(null);
                }}
              >
                <ArrowRight size={17} /> Salida de Mina (MLE ➔ Ciudades)
              </button>

              <button
                className="btn"
                style={{
                  background: tripDirection === 'regreso' ? '#fff' : 'rgba(255,255,255,0.15)',
                  color: tripDirection === 'regreso' ? '#071754' : '#fff',
                  fontWeight: 800,
                  fontSize: 14,
                  gap: 8,
                  padding: '8px 18px',
                  borderRadius: 12
                }}
                onClick={() => {
                  setTripDirection('regreso');
                  setSelectedPassForSeat(null);
                }}
              >
                <ArrowRight size={17} style={{ transform: 'rotate(180deg)' }} /> Regreso de Descanso (Ciudades ➔ MLE)
              </button>
            </div>
          </div>

          <div style={{ textAlign: 'right', minWidth: 200 }}>
            <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)' }}>Horario oficial del viaje:</span>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#fef08a' }}>
              {tripDirection === 'salida'
                ? selectedBus.outbound.fullSchedule
                : selectedBus.inbound.fullSchedule}
            </div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.65)', marginTop: 2 }}>
              Ruta: {selectedBus.name} &nbsp;|&nbsp; <strong>Corrida Rol {activeRunRole}</strong>
            </div>
          </div>
        </div>

        {/* Selector de Rol a Planificar con Tiempo (14x7) */}
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(255,255,255,0.85)', fontWeight: 800 }}>
              📅 Turno / Rol a Planificar (14×7):
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              {(['A', 'B', 'C'] as const).map(roleLetter => {
                const isSelected = activeRunRole === roleLetter;
                const stats = roleStats[roleLetter];
                return (
                  <button
                    key={roleLetter}
                    type="button"
                    onClick={() => {
                      setActiveRunRole(roleLetter);
                      setSelectedPassForSeat(null);
                    }}
                    style={{
                      background: isSelected ? '#ffffff' : 'rgba(255,255,255,0.12)',
                      color: isSelected ? '#071754' : '#ffffff',
                      border: isSelected ? '2px solid #fef08a' : '1px solid rgba(255,255,255,0.25)',
                      borderRadius: 10,
                      padding: '7px 16px',
                      fontWeight: 800,
                      fontSize: 13,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      boxShadow: isSelected ? '0 2px 8px rgba(0,0,0,0.2)' : 'none',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <span>Rol {roleLetter}</span>
                    <span
                      style={{
                        background: isSelected ? '#071754' : 'rgba(255,255,255,0.22)',
                        color: isSelected ? '#fef08a' : '#ffffff',
                        padding: '2px 7px',
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 900
                      }}
                    >
                      {stats.seated > 0 ? `${stats.seated} en camión` : stats.pending > 0 ? `${stats.pending} por armar` : '0'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ fontSize: 11.5, color: '#fef08a', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Clock size={13} /> Cambia de rol para organizar camiones con anticipación
          </div>
        </div>
      </div>

      {/* Selector de Camiones Disponibles (Dinámico: incluye rutas agregadas por Campamento) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14, marginBottom: 20 }}>
        {activeRoutes.map(bus => {
          const isSelected = selectedBusId === bus.id;
          const schedule = tripDirection === 'salida' ? bus.outbound.fullSchedule : bus.inbound.fullSchedule;
          const totalSeatsLimit = bus.totalSeats || 50;

          // Contar ocupación y pasajeros en espera para este camión y para el rol seleccionado
          let seatedCount = 0;
          let waitingForThisBus = 0;
          activePasses.forEach(p => {
            if (!isPassMatchingActiveRun(p, tripDirection, activeRunRole)) return;
            const hasSeat = tripDirection === 'salida' ? !!p.departure_seat : !!p.return_seat;
            const assignedBus = tripDirection === 'salida' ? p.departure_bus : p.return_bus;
            if (hasSeat && assignedBus === bus.id) {
              seatedCount++;
            } else if (!hasSeat && !p.boarded_at) {
              if (isPassMatchingBusRoute(p, bus.id, bus.destination, bus.name, tripDirection, activeRoutes)) {
                waitingForThisBus++;
              }
            }
          });

          return (
            <div
              key={bus.id}
              className="card pad"
              style={{
                cursor: 'pointer',
                borderColor: isSelected ? '#563098' : undefined,
                borderWidth: isSelected ? 2 : 1,
                background: isSelected ? '#faf7ff' : '#fff',
                transition: 'all 0.15s ease'
              }}
              onClick={() => {
                setSelectedBusId(bus.id);
                setSelectedPassForSeat(null);
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      background: isSelected ? '#563098' : '#efe7ff',
                      color: isSelected ? '#fff' : '#563098',
                      padding: 10,
                      borderRadius: 12
                    }}
                  >
                    <Bus size={22} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 15, color: 'var(--navy-950)' }}>{bus.name}</h3>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>Destino: {bus.destination}</span>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                  <span
                    className="badge"
                    style={{
                      background: seatedCount >= totalSeatsLimit ? '#fee2e2' : seatedCount > (totalSeatsLimit * 0.84) ? '#fef3c7' : '#e0f2fe',
                      color: seatedCount >= totalSeatsLimit ? '#b91c1c' : seatedCount > (totalSeatsLimit * 0.84) ? '#b45309' : '#0369a1',
                      fontWeight: 800
                    }}
                  >
                    {seatedCount} / {totalSeatsLimit} asientos
                  </span>
                  {waitingForThisBus > 0 && (
                    <span
                      className="badge"
                      style={{
                        background: '#fef3c7',
                        color: '#b45309',
                        fontSize: 10,
                        fontWeight: 800,
                        padding: '2px 6px'
                      }}
                      title={`${waitingForThisBus} colaborador(es) esperando asignación de asiento`}
                    >
                      {waitingForThisBus} por asignar
                    </span>
                  )}
                </div>
              </div>

              <div
                style={{
                  marginTop: 12,
                  padding: '8px 10px',
                  background: isSelected ? '#efe7ff' : '#f8fafc',
                  borderRadius: 8,
                  fontSize: 12,
                  color: isSelected ? '#563098' : '#475569',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                <Clock size={14} />
                <span>{schedule}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Barra Superior Rápida de Rol / Turno 14x7 (Siempre visible encima del camión y de la lista de pasajeros) */}
      <div
        className="card pad"
        style={{
          marginBottom: 16,
          background: '#ffffff',
          border: '1.5px solid #cbd5e1',
          borderRadius: 14,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          boxShadow: '0 2px 6px rgba(0,0,0,0.04)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Calendar size={18} color="#071754" />
            <strong style={{ fontSize: 13.5, color: '#071754', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Turno a Planificar (14×7):
            </strong>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(['A', 'B', 'C'] as const).map(roleLetter => {
              const isSelected = activeRunRole === roleLetter;
              const stats = roleStats[roleLetter];
              const isRoleDispatched = stats.departed > 0 && stats.seated === 0;

              return (
                <button
                  key={roleLetter}
                  type="button"
                  onClick={() => {
                    setActiveRunRole(roleLetter);
                    setSelectedPassForSeat(null);
                  }}
                  style={{
                    background: isSelected ? '#071754' : '#f8fafc',
                    color: isSelected ? '#ffffff' : '#334155',
                    border: isSelected ? '2px solid #071754' : '1px solid #cbd5e1',
                    borderRadius: 10,
                    padding: '7px 16px',
                    fontWeight: 800,
                    fontSize: 13,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    boxShadow: isSelected ? '0 2px 6px rgba(7, 23, 84, 0.25)' : 'none',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <span>Rol {roleLetter}</span>
                  <span
                    style={{
                      background: isSelected
                        ? (isRoleDispatched ? '#22c55e' : '#fef08a')
                        : (isRoleDispatched ? '#dcfce7' : '#e2e8f0'),
                      color: isSelected
                        ? (isRoleDispatched ? '#ffffff' : '#071754')
                        : (isRoleDispatched ? '#15803d' : '#475569'),
                      padding: '2px 7px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 900
                    }}
                  >
                    {isRoleDispatched
                      ? `✓ Despachada (${stats.departed})`
                      : stats.seated > 0
                      ? `${stats.seated} en camión`
                      : stats.pending > 0
                      ? `${stats.pending} por armar`
                      : '0 asignados'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, color: '#64748b' }}>
            {isBusDispatched ? (
              <span style={{ color: '#16a34a', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#22c55e', display: 'inline-block' }} />
                Unidad en Ruta (Corrida Despachada)
              </span>
            ) : (
              <span>Planificando: <strong style={{ color: '#071754' }}>Rol {activeRunRole}</strong> · {selectedBus.name}</span>
            )}
          </span>

          <button
            type="button"
            className="btn btn-sm"
            onClick={handleOpenLastMinuteModal}
            style={{
              background: '#fef3c7',
              color: '#92400e',
              border: '1.5px solid #f59e0b',
              fontSize: 11.5,
              fontWeight: 800,
              gap: 5,
              boxShadow: '0 1px 3px rgba(245, 158, 11, 0.2)'
            }}
            title="Registrar a un colaborador de última hora por número de nómina para salida momentánea"
          >
            <Zap size={13} color="#d97706" /> + Pasajero de Última Hora
          </button>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => handleCreateTestPassesForRole(activeRunRole)}
            disabled={processingSeat}
            style={{
              background: '#f1f5f9',
              color: '#071754',
              border: '1px solid #cbd5e1',
              fontSize: 11.5,
              fontWeight: 800,
              gap: 5
            }}
            title={`Generar 5 colaboradores de prueba autorizados para el Rol ${activeRunRole} para organizar su salida`}
          >
            <UserPlus size={13} color="#0284c7" /> + Simular Pases Rol {activeRunRole}
          </button>
        </div>
      </div>

      {/* Contenedor Principal: Simulador de Asientos (Izquierda) + Pasajeros en Espera (Derecha) */}
      <div className="bus-logistics-grid">
        {/* COLUMNA IZQUIERDA: EL SIMULADOR DEL AUTOBÚS */}
        <div>
          {/* Banner y Botones de Borrador de Regreso */}
          {tripDirection === 'regreso' && (
            <div
              className="card pad"
              style={{
                marginBottom: 16,
                background: isReturnConfirmed ? '#f0fdf4' : '#fffbeb',
                border: isReturnConfirmed ? '1.5px solid #86efac' : '1.5px solid #fde68a',
                borderRadius: 14
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {isReturnConfirmed ? <CheckCheck size={16} color="#166534" /> : <FileEdit size={16} color="#92400e" />}
                    <strong style={{ color: isReturnConfirmed ? '#166534' : '#92400e', fontSize: 13.5 }}>
                      {isReturnConfirmed ? 'Lista Oficial de Regreso Confirmada por Campamento' : 'Borrador de Asientos para el Viaje de Regreso'}
                    </strong>
                    <span
                      className="badge"
                      style={{
                        background: isReturnConfirmed ? '#dcfce7' : '#fef3c7',
                        color: isReturnConfirmed ? '#15803d' : '#92400e',
                        fontWeight: 800,
                        fontSize: 10.5
                      }}
                    >
                      {isReturnConfirmed ? 'Validado para SEPMISA y Chofer' : 'Borrador Editable'}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: isReturnConfirmed ? '#15803d' : '#b45309', marginTop: 4, lineHeight: 1.45 }}>
                    {isReturnConfirmed
                      ? 'Esta corrida de regreso ya fue confirmada. El archivo Excel y el manifiesto están listos para enviarse a SEPMISA y al Chofer.'
                      : 'Puedes precargar en 1 clic los mismos lugares en que salieron los trabajadores. Si necesitas cambiar a alguien de asiento o moverlo a otro camión, puedes hacerlo antes de confirmar.'}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={handleLoadReturnDraft}
                    disabled={processingSeat}
                    style={{ background: '#ffffff', color: '#1e293b', border: '1px solid #cbd5e1', gap: 6, fontWeight: 700 }}
                    title="Precarga automáticamente los mismos asientos en que salieron los trabajadores a descansar"
                  >
                    <RefreshCw size={13} className={processingSeat ? 'animate-spin' : ''} />
                    Cargar Asientos de Salida (Borrador)
                  </button>

                  <button
                    type="button"
                    className="btn primary btn-sm"
                    onClick={handleConfirmReturnRun}
                    style={{ background: isReturnConfirmed ? '#15803d' : '#d97706', borderColor: isReturnConfirmed ? '#15803d' : '#d97706', gap: 6, fontWeight: 800 }}
                    title="Confirma oficialmente los lugares asignados para enviar al Chofer y SEPMISA"
                  >
                    <CheckCircle2 size={14} />
                    {isReturnConfirmed ? '✓ Lista Confirmada' : 'Confirmar Lista de Regreso'}
                  </button>

                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={handleMarkBusReturned}
                    disabled={processingSeat || occupiedSeatsMap.size === 0}
                    style={{ background: '#047857', borderColor: '#047857', color: '#fff', gap: 6, fontWeight: 800 }}
                    title="Registrar llegada oficial de los colaboradores a Mina La Encantada y concluir su ciclo de descanso para iniciar sus 14 días laborales"
                  >
                    <CheckCircle2 size={14} />
                    Registrar Llegada a Mina ({occupiedSeatsMap.size})
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Barra de Capacidad del Autobús */}
          <div className="card pad" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <div>
                <strong style={{ fontSize: 15, color: 'var(--navy-950)' }}>
                  Capacidad de {selectedBus.name}
                </strong>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                  {50 - occupancyCount} asientos libres de 50 totales
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                {tripDirection === 'salida' && occupiedSeatsMap.size > 0 && (
                  isBusDispatched ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span
                        style={{
                          background: '#dcfce7',
                          color: '#15803d',
                          border: '1.5px solid #86efac',
                          padding: '6px 14px',
                          borderRadius: 8,
                          fontWeight: 800,
                          fontSize: 12.5,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6
                        }}
                      >
                        <CheckCircle2 size={16} color="#16a34a" />
                        Corrida Rol {activeRunRole} Despachada ({occupiedSeatsMap.size} a bordo)
                      </span>

                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          const nextRole = activeRunRole === 'A' ? 'B' : activeRunRole === 'B' ? 'C' : 'A';
                          setActiveRunRole(nextRole);
                          setSelectedPassForSeat(null);
                          showToast(`Cambiando a planeación anticipada de Rol ${nextRole}`);
                        }}
                        style={{
                          gap: 6,
                          background: '#0284c7',
                          borderColor: '#0284c7',
                          color: '#fff',
                          fontWeight: 800
                        }}
                        title="Pasar a organizar los camiones del siguiente rol con tiempo"
                      >
                        Planificar Rol {activeRunRole === 'A' ? 'B' : activeRunRole === 'B' ? 'C' : 'A'} ➔
                      </button>

                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={handleResetBusSeatsForNextRun}
                        disabled={processingSeat}
                        style={{
                          gap: 5,
                          background: '#f8fafc',
                          borderColor: '#cbd5e1',
                          color: '#475569',
                          fontWeight: 700
                        }}
                        title="Liberar asientos para preparar la siguiente corrida de salida de este camión"
                      >
                        <RotateCcw size={13} />
                        Nueva Salida de esta Unidad
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={handleMarkBusDeparted}
                      disabled={processingSeat}
                      style={{ gap: 6, background: '#0284c7', borderColor: '#0284c7', color: '#fff', fontWeight: 800 }}
                      title="Marcar salida oficial de la unidad y confirmar abordaje de los pasajeros asignados"
                    >
                      <Send size={14} /> Despachar Salida ({occupiedSeatsMap.size})
                    </button>
                  )
                )}

                {!isBusDispatched && (
                  <button
                    className="btn primary btn-sm"
                    onClick={handleAutoAssign}
                    disabled={processingSeat || waitingPassengers.length === 0}
                    style={{ gap: 6, background: '#127407', borderColor: '#127407' }}
                    title="Asigna automáticamente los primeros asientos libres a los pasajeros en espera"
                  >
                    <Sparkles size={15} /> Asignar Automático ({waitingPassengers.length})
                  </button>
                )}
              </div>
            </div>

            {/* Barra de progreso visual */}
            <div style={{ width: '100%', height: 10, background: '#e2e8f0', borderRadius: 999, overflow: 'hidden' }}>
              <div
                style={{
                  width: `${occupancyPercentage}%`,
                  height: '100%',
                  background:
                    occupancyPercentage >= 100
                      ? '#ef4444'
                      : occupancyPercentage >= 80
                      ? '#f59e0b'
                      : '#10b981',
                  transition: 'width 0.3s ease'
                }}
              />
            </div>
          </div>

          {/* CHASSIS DEL AUTOBÚS */}
          <div className="bus-chassis">
            {/* Frente del Camión */}
            <div
              className="bus-front-header"
              style={{
                background: isBusDispatched
                  ? 'linear-gradient(135deg, #064e3b 0%, #047857 100%)'
                  : undefined
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Bus size={20} color={isBusDispatched ? '#a7f3d0' : '#38bdf8'} />
                <strong style={{ fontSize: 14, letterSpacing: '0.04em' }}>
                  {selectedBus.name.toUpperCase()} · CORRIDA ROL {activeRunRole}
                  {isBusDispatched ? ' · ✅ DESPACHADA (EN RUTA)' : ' · MINERA LA ENCANTADA'}
                </strong>
              </div>
              <span
                style={{
                  fontSize: 11,
                  background: isBusDispatched ? '#065f46' : '#334155',
                  color: isBusDispatched ? '#a7f3d0' : '#fff',
                  border: isBusDispatched ? '1px solid #34d399' : 'none',
                  padding: '2px 8px',
                  borderRadius: 6,
                  fontWeight: 800
                }}
              >
                {isBusDispatched ? `${occupiedSeatsMap.size} A BORDO` : 'UNIDAD 50 PAX'}
              </span>
            </div>

            {/* Parabrisas y Cabina del Conductor */}
            <div style={{ padding: '0 16px' }}>
              <div
                className="bus-windshield"
                style={{
                  background: isBusDispatched
                    ? 'linear-gradient(180deg, #059669 0%, #10b981 100%)'
                    : undefined,
                  color: isBusDispatched ? '#ffffff' : undefined,
                  fontWeight: isBusDispatched ? 800 : undefined
                }}
              >
                <span>
                  {isBusDispatched ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#22c55e', display: 'inline-block' }} />
                      UNIDAD EN RUTA A DESTINO · DESPACHO CONFIRMADO EN GARITA
                    </span>
                  ) : (
                    'FRENTE DEL CAMIÓN · CABINA DE RUTA'
                  )}
                </span>
              </div>
            </div>

            <div className="bus-cockpit">
              <div className="driver-seat">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <UserCheck size={14} /> Chofer Oficial MLE
                </span>
              </div>
              <div className="bus-aisle-label">Pasillo Central</div>
              <div className="bus-door">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <LogIn size={14} /> Puerta Ascenso
                </span>
              </div>
            </div>

            {/* Cabina con los 50 Asientos */}
            <div className="bus-cabin">{renderBusSeats()}</div>

            {/* Parte trasera del autobús (Baño / Motor) */}
            <div className="bus-rear">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={13} /> Sanitario Trasero
              </span>
              <span style={{ fontSize: 11, opacity: 0.7 }}>PARTE TRASERA DEL AUTOBÚS</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <ShieldCheck size={14} /> Botiquín / Extintor
              </span>
            </div>
          </div>
        </div>

        {/* COLUMNA DERECHA: BANDEJA DE PASAJEROS PENDIENTES DE ASIENTO */}
        <div>
          <div className="card pad" style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, color: 'var(--navy-950)' }}>
                  Pasajeros por Asignar — Corrida Rol {activeRunRole} ({waitingPassengers.length})
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                  {tripDirection === 'salida'
                    ? `Colaboradores de Rol ${activeRunRole} con pase de salida autorizado para esta corrida.`
                    : `Colaboradores con retorno programado en la fecha del Rol ${activeRunRole} (incluye descansos y vacaciones extra).`}
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleOpenLastMinuteModal}
                  style={{
                    background: '#fef3c7',
                    color: '#92400e',
                    border: '1px solid #f59e0b',
                    fontWeight: 800,
                    fontSize: 11,
                    gap: 4,
                    padding: '4px 9px'
                  }}
                  title="Registrar a un colaborador de última hora por nómina para salida momentánea"
                >
                  <Zap size={12} color="#d97706" /> + Última Hora
                </button>

                <label style={{ fontSize: 11, color: 'var(--muted)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={showArchived}
                    onChange={e => setShowArchived(e.target.checked)}
                    style={{ marginRight: 4 }}
                  />
                  Histórico
                </label>
              </div>
            </div>

            {/* Selector de Ámbito: Sugeridos vs Todos */}
            <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
              <button
                type="button"
                className="btn btn-sm"
                style={{
                  background: filterScope === 'sugeridos' ? '#563098' : '#f1f5f9',
                  color: filterScope === 'sugeridos' ? '#fff' : '#475569',
                  fontSize: 11,
                  padding: '5px 12px',
                  borderRadius: 8,
                  fontWeight: 700,
                  border: filterScope === 'sugeridos' ? 'none' : '1px solid #e2e8f0'
                }}
                onClick={() => setFilterScope('sugeridos')}
              >
                <Target size={12} style={{ display: 'inline-block', verticalAlign: '-1px', marginRight: 4 }} />
                Sugeridos ({selectedBus.destination})
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{
                  background: filterScope === 'todos' ? '#563098' : '#f1f5f9',
                  color: filterScope === 'todos' ? '#fff' : '#475569',
                  fontSize: 11,
                  padding: '5px 12px',
                  borderRadius: 8,
                  fontWeight: 700,
                  border: filterScope === 'todos' ? 'none' : '1px solid #e2e8f0'
                }}
                onClick={() => setFilterScope('todos')}
              >
                🌐 Ver todos los pendientes
              </button>
            </div>

            {/* Buscador y filtro de rol */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search
                  size={14}
                  style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }}
                />
                <input
                  type="text"
                  className="input"
                  placeholder="Buscar nombre, nómina, bajada..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  style={{ paddingLeft: 30, height: 36, fontSize: 12 }}
                />
              </div>

              <select
                className="select"
                value={filterRole}
                onChange={e => setFilterRole(e.target.value)}
                style={{ width: 110, height: 36, fontSize: 12 }}
              >
                <option value="TODOS">Todos roles</option>
                <option value="A">Rol A</option>
                <option value="B">Rol B</option>
                <option value="C">Rol C</option>
              </select>
            </div>

            {selectedPassForSeat && (
              <div
                style={{
                  background: '#efe7ff',
                  border: '1.5px solid #563098',
                  borderRadius: 10,
                  padding: '8px 12px',
                  marginBottom: 12,
                  fontSize: 12,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <div>
                  Seleccionado: <strong>{selectedPassForSeat.applicant_name}</strong>
                  <div style={{ fontSize: 11, color: '#563098' }}>
                    👉 Haz clic en cualquier asiento libre a la izquierda para asignarlo.
                  </div>
                </div>
                <button
                  className="btn ghost btn-sm"
                  onClick={() => setSelectedPassForSeat(null)}
                  style={{ padding: '2px 6px', fontSize: 11 }}
                >
                  Cancelar
                </button>
              </div>
            )}

            {/* Lista de Colaboradores Arrastrables / Seleccionables */}
            <div style={{ maxHeight: 600, overflowY: 'auto', paddingRight: 4 }}>
              {waitingPassengers.length === 0 ? (
                <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--muted)', background: '#f8fafc', borderRadius: 12, border: '1px dashed #cbd5e1' }}>
                  <UserCheck size={38} color="#0284c7" style={{ opacity: 0.7, margin: '0 auto 8px' }} />
                  <div style={{ fontWeight: 800, fontSize: 14, color: '#0f172a' }}>
                    No hay pasajeros pendientes para Rol {activeRunRole}
                  </div>
                  <p style={{ fontSize: 12, color: '#64748b', margin: '6px 0 14px', lineHeight: 1.55 }}>
                    {tripDirection === 'salida'
                      ? `En la operación 14×7, los colaboradores del Rol ${activeRunRole} solicitan su pase de salida en el portal con anticipación. Cuando su Superintendente o Jefe de Área lo autoriza, entra automáticamente aquí para que Campamento le asigne su lugar con días de margen.`
                      : `Los colaboradores con fecha programada para regresar en el turno de Rol ${activeRunRole} aparecerán aquí automáticamente.`}
                  </p>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 300, margin: '0 auto' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={handleOpenLastMinuteModal}
                      style={{ background: '#fef3c7', color: '#92400e', border: '1.5px solid #f59e0b', fontWeight: 800, gap: 6, justifyContent: 'center' }}
                      title="Registrar a un colaborador de última hora por nómina para salida momentánea"
                    >
                      <Zap size={14} color="#d97706" /> + Agregar Pasajero de Última Hora
                    </button>

                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => handleCreateTestPassesForRole(activeRunRole)}
                      disabled={processingSeat}
                      style={{ background: '#071754', color: '#fff', fontWeight: 800, gap: 6, justifyContent: 'center' }}
                      title="Genera 5 pases de prueba autorizados para este rol para simular la asignación con tiempo"
                    >
                      <UserPlus size={14} /> + Simular 5 Pases para Rol {activeRunRole}
                    </button>
                    <span style={{ fontSize: 10.5, color: '#94a3b8' }}>
                      (Te permite probar la planeación anticipada con 1 clic)
                    </span>
                  </div>
                </div>
              ) : (
                waitingPassengers.map(pass => {
                  const isVacation = isVacationExtended(pass);
                  const vacationDays = getVacationDays(pass);
                  const isSelected = selectedPassForSeat?.id === pass.id;
                  const rotation = pass.form?.rotation || (pass as any).profiles?.rotation || 'A';
                  const isBeingDragged = activeDrag?.pass.id === pass.id && activeDrag.moved;

                  return (
                    <div
                      key={pass.id}
                      className={`draggable-worker-card ${isSelected ? 'selected-for-seat' : ''}`}
                      data-dragging={isBeingDragged ? 'true' : undefined}
                      style={
                        pass.form?.is_last_minute
                          ? {
                              borderLeft: '4px solid #f59e0b',
                              background: '#fffdfa'
                            }
                          : undefined
                      }
                      onPointerDown={e => handleCardPointerDown(e, pass)}
                      onPointerMove={handleCardPointerMove}
                      onPointerUp={handleCardPointerUp}
                      onPointerCancel={handleCardPointerUp}
                    >
                      {/* Alerta distintiva si es Salida Momentánea / Última Hora */}
                      {(pass.form?.is_last_minute || pass.form?.important_note) && (
                        <div
                          style={{
                            background: '#fffbeb',
                            border: '1px solid #fde68a',
                            borderRadius: 6,
                            padding: '3px 8px',
                            marginBottom: 8,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5,
                            fontSize: 10.5,
                            color: '#92400e',
                            fontWeight: 800
                          }}
                        >
                          <Zap size={12} color="#d97706" />
                          <span>{pass.form?.important_note || '⚠️ Salida Momentánea — Registrado de última hora por Campamento'}</span>
                        </div>
                      )}

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <strong style={{ fontSize: 13, color: '#0f172a' }}>{pass.applicant_name}</strong>
                          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 1 }}>
                            Nómina: <strong>{pass.applicant_payroll}</strong> · {pass.applicant_department}
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span
                            className="badge"
                            style={{
                              background: isVacation ? '#fef3c7' : (rotation === 'A' ? '#e0f2fe' : rotation === 'B' ? '#efe7ff' : '#dcfce7'),
                              color: isVacation ? '#92400e' : (rotation === 'A' ? '#0369a1' : rotation === 'B' ? '#563098' : '#15803d'),
                              fontSize: 10.5,
                              fontWeight: 800,
                              border: isVacation ? '1px solid #fde68a' : 'none'
                            }}
                            title="Rol asignado oficialmente por Recursos Humanos"
                          >
                            Rol {rotation}{isVacation ? ' · Vacaciones' : ''}
                          </span>
                        </div>
                      </div>

                      {/* Destino y parada donde baja o aborda */}
                      <div
                        style={{
                          marginTop: 8,
                          padding: '8px 10px',
                          background: '#faf8fe',
                          borderRadius: 8,
                          border: '1px solid #ebdffc',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                          fontSize: 11
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <span style={{ color: '#64748b', fontSize: 11 }}>Ciudad Destino:</span>
                          <span
                            className="badge"
                            style={{
                              background: '#efe7ff',
                              color: '#563098',
                              fontSize: 10.5,
                              fontWeight: 800,
                              padding: '2px 8px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4
                            }}
                          >
                            <MapPin size={11} /> {pass.destination || 'Por confirmar'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 5, color: '#334155' }}>
                          <MapPin size={13} color="#15803d" style={{ marginTop: 2, flexShrink: 0 }} />
                          <div style={{ lineHeight: 1.35 }}>
                            <span style={{ color: '#64748b' }}>
                              {tripDirection === 'salida' ? 'Baja en: ' : 'Aborda en: '}
                            </span>
                            <strong style={{ color: '#0f172a' }}>
                              {tripDirection === 'salida'
                                ? (pass.dropoff_location || pass.destination)
                                : (pass.return_pickup_location || pass.form?.return_pickup_location || pass.dropoff_location || pass.destination)}
                            </strong>
                          </div>
                        </div>
                      </div>

                      {/* Advertencia / Información de Vacaciones Extensas (Diferente Rol) */}
                      {isVacation && (
                        <div
                          style={{
                            marginTop: 8,
                            background: '#fef3c7',
                            color: '#92400e',
                            padding: '4px 8px',
                            borderRadius: 6,
                            fontSize: 11,
                            fontWeight: 700,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5
                          }}
                        >
                          <Palmtree size={13} />
                          <span>
                            Vacaciones ({vacationDays} días): Regresa en corrida posterior
                          </span>
                        </div>
                      )}

                      <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--muted)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>
                            {tripDirection === 'salida' ? `Salida: ${pass.start_date}` : `Retorno: ${pass.return_date}`}
                          </span>
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              setSelectedQRPass(pass);
                            }}
                            onPointerDown={e => e.stopPropagation()}
                            style={{
                              background: '#efe7ff',
                              color: '#563098',
                              border: '1px solid #d8b4fe',
                              borderRadius: 4,
                              padding: '2px 6px',
                              fontSize: 10,
                              fontWeight: 800,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3,
                              cursor: 'pointer'
                            }}
                            title="Ver Código QR Oficial del Pasajero"
                          >
                            <QrCode size={11} /> Ver QR
                          </button>
                        </div>
                        <span style={{ color: '#563098', fontWeight: 700 }}>
                          {isSelected ? '✓ Seleccionado' : 'Arrastrar o Clic para Asignar ➔'}
                        </span>
                      </div>

                      {tripDirection === 'regreso' && sisterBuses.length > 0 && (
                        <div style={{ marginTop: 8, paddingTop: 6, borderTop: '1px dashed #e2e8f0', display: 'flex', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="btn ghost btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSwitchBusForPassenger(pass, sisterBuses[0].id);
                            }}
                            style={{ padding: '3px 8px', fontSize: 11, color: '#0284c7', gap: 4, fontWeight: 700 }}
                            title={`Cambiar a ${sisterBuses[0].name}`}
                          >
                            ⇄ Mover a {sisterBuses[0].name}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* MODAL DE MANIFIESTO OFICIAL DE PASAJEROS (PARA IMPRESIÓN / REPORTE) */}
      {showManifest && (
        <div className="modal-backdrop">
          <div className="modal-box manifest-printable-box" style={{ maxWidth: 840, maxHeight: '92vh', overflowY: 'auto' }}>
            {/* Header Corporativo First Majestic */}
            <div style={{ background: '#071754', borderRadius: '12px 12px 0 0', margin: '-24px -24px 20px -24px', padding: '16px 24px', color: '#ffffff' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#93c5fd', fontWeight: 800 }}>
                    First Majestic Silver Corp. · Operación La Encantada
                  </div>
                  <h3 style={{ margin: '4px 0 0', fontSize: 20, color: '#ffffff', fontWeight: 900 }}>
                    Manifiesto Oficial de Transporte de Personal
                  </h3>
                  <div style={{ fontSize: 12, color: '#e0f2fe', marginTop: 2 }}>
                    Supervisión de Campamento · Control Operativo para Chofer y Garita SEPMISA
                  </div>
                </div>
                <button className="btn ghost no-print" onClick={() => setShowManifest(false)} style={{ color: '#ffffff', padding: 6 }}>
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Ficha del Viaje */}
            <div
              style={{
                background: '#faf8fd',
                border: '1.5px solid #d4c2fa',
                borderRadius: 14,
                padding: '14px 18px',
                marginBottom: 16,
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: 12,
                fontSize: 13
              }}
            >
              <div>
                <span style={{ color: 'var(--muted)', display: 'block' }}>Unidad de Transporte:</span>
                <strong>{selectedBus.name}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--muted)', display: 'block' }}>Ruta / Horario:</span>
                <strong>
                  {tripDirection === 'salida'
                    ? selectedBus.outbound.fullSchedule
                    : selectedBus.inbound.fullSchedule}
                </strong>
              </div>
              <div>
                <span style={{ color: 'var(--muted)', display: 'block' }}>Pasajeros a Bordo:</span>
                <strong style={{ color: '#18830c' }}>{occupancyCount} de 50 Asientos Asignados</strong>
              </div>
            </div>

            {/* Selector de Vista: Solo Asignados vs Todos los 50 Asientos */}
            <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'inline-flex', background: '#f1f5f9', borderRadius: 10, padding: 3, border: '1px solid #cbd5e1' }}>
                <button
                  type="button"
                  onClick={() => setManifestShowOnlyOccupied(true)}
                  style={{
                    border: 'none',
                    background: manifestShowOnlyOccupied ? '#563098' : 'transparent',
                    color: manifestShowOnlyOccupied ? '#fff' : '#475569',
                    fontWeight: 800,
                    fontSize: 12,
                    padding: '6px 14px',
                    borderRadius: 8,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  <Users size={14} /> Pasajeros Asignados ({occupancyCount})
                </button>
                <button
                  type="button"
                  onClick={() => setManifestShowOnlyOccupied(false)}
                  style={{
                    border: 'none',
                    background: !manifestShowOnlyOccupied ? '#563098' : 'transparent',
                    color: !manifestShowOnlyOccupied ? '#fff' : '#475569',
                    fontWeight: 800,
                    fontSize: 12,
                    padding: '6px 14px',
                    borderRadius: 8,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  <FileText size={14} /> Ver los 50 Asientos
                </button>
              </div>

              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                Folio: <strong style={{ color: '#0f172a' }}>MAN-MLE-{new Date().toISOString().slice(0, 10).replace(/-/g, '')}-{selectedBus.id.slice(0, 4).toUpperCase()}</strong>
              </div>
            </div>

            {/* Tabla de Asientos del Manifiesto */}
            <div className="table-responsive" style={{ maxHeight: 380, overflowY: 'auto' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: 75 }}>Asiento</th>
                    <th>Colaborador</th>
                    <th>Nómina</th>
                    <th>Rol Oficial</th>
                    <th>Departamento</th>
                    <th>Destino General</th>
                    <th>{tripDirection === 'salida' ? 'Lugar donde baja (Descenso)' : 'Punto donde aborda (Regreso)'}</th>
                    <th style={{ width: 100, textAlign: 'center' }}>Abordaje</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: 50 }, (_, i) => i + 1)
                    .filter(seatNum => !manifestShowOnlyOccupied || occupiedSeatsMap.has(seatNum))
                    .map(seatNum => {
                      const pass = occupiedSeatsMap.get(seatNum);
                      const specificPoint = pass
                        ? (tripDirection === 'salida'
                            ? (pass.dropoff_location || pass.destination)
                            : (pass.return_pickup_location || pass.form?.return_pickup_location || pass.dropoff_location || pass.destination))
                        : '---';

                      const rot = pass ? (pass.form?.rotation || (pass as any).profiles?.rotation || 'A').toUpperCase() : '';
                      const isVac = pass ? isVacationExtended(pass) : false;
                      const isLastMin = pass ? (pass.form?.is_last_minute || pass.form?.important_note?.toLowerCase().includes('moment')) : false;

                      return (
                        <tr key={`manifest-${seatNum}`} style={{ background: isLastMin ? '#fffdf7' : pass ? '#fff' : '#fcfcfc' }}>
                          <td>
                            <span
                              className="badge"
                              style={{
                                background: isLastMin ? '#f59e0b' : pass ? '#563098' : '#e2e8f0',
                                color: pass ? '#fff' : '#64748b',
                                fontWeight: 800
                              }}
                            >
                              #{seatNum < 10 ? `0${seatNum}` : seatNum}
                            </span>
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <strong>{pass ? pass.applicant_name : '--- Asiento Disponible ---'}</strong>
                              {isLastMin && (
                                <span
                                  style={{
                                    background: '#fef3c7',
                                    color: '#92400e',
                                    border: '1px solid #f59e0b',
                                    padding: '1px 6px',
                                    borderRadius: 4,
                                    fontSize: 9.5,
                                    fontWeight: 800
                                  }}
                                >
                                  <Zap size={10} style={{ display: 'inline-block', verticalAlign: '-1px', marginRight: 3 }} />
                                  Salida Momentánea
                                </span>
                              )}
                            </div>
                            {pass?.form?.important_note && (
                              <div style={{ fontSize: 10, color: '#b45309', fontWeight: 700, marginTop: 2 }}>
                                {pass.form.important_note}
                              </div>
                            )}
                          </td>
                          <td>{pass ? pass.applicant_payroll : '---'}</td>
                          <td>
                            {pass ? (
                              <span
                                style={{
                                  background: isVac ? '#fef3c7' : (rot === 'A' ? '#e0f2fe' : rot === 'B' ? '#efe7ff' : '#dcfce7'),
                                  color: isVac ? '#92400e' : (rot === 'A' ? '#0369a1' : rot === 'B' ? '#563098' : '#15803d'),
                                  padding: '2px 8px',
                                  borderRadius: 6,
                                  fontSize: 11,
                                  fontWeight: 800,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4
                                }}
                              >
                                Rol {rot}{isVac ? ' (Vacaciones)' : ''}
                              </span>
                            ) : '---'}
                          </td>
                          <td>{pass ? pass.applicant_department : '---'}</td>
                          <td>
                            <span style={{ fontSize: 12, color: pass ? '#334155' : '#94a3b8' }}>
                              {pass ? pass.destination || '---' : '---'}
                            </span>
                          </td>
                          <td style={{ maxWidth: 220, wordBreak: 'break-word', whiteSpace: 'normal' }}>
                            <strong style={{ color: pass ? '#563098' : '#94a3b8', fontSize: 12, display: 'inline-block' }}>
                              {specificPoint}
                            </strong>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            {pass?.boarded_at ? (
                              <span className="badge" style={{ background: '#e7fbe3', color: '#15803d' }}>
                                ✓ Abordó
                              </span>
                            ) : pass ? (
                              <span style={{ fontSize: 11, color: 'var(--muted)' }}>[ &nbsp; ] Pendiente</span>
                            ) : (
                              ''
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>

            {/* Resumen de Asientos Libres si está en vista de asignados */}
            {manifestShowOnlyOccupied && (
              <div style={{ marginTop: 12, padding: '10px 14px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 11.5, color: '#475569', lineHeight: 1.5 }}>
                <strong style={{ color: '#0f172a' }}>Asientos Disponibles en esta Unidad ({50 - occupancyCount} Libres):</strong><br />
                {Array.from({ length: 50 }, (_, i) => i + 1)
                  .filter(seatNum => !occupiedSeatsMap.has(seatNum))
                  .map(n => `#${n < 10 ? '0' + n : n}`)
                  .join(', ') || 'Unidad completa'}
              </div>
            )}

            {/* Firmas de Autorización al Pie */}
            <div className="manifest-signatures-section" style={{ marginTop: 24, paddingTop: 18, borderTop: '1px solid var(--line)', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 20, textAlign: 'center', fontSize: 12 }}>
              <div>
                <div style={{ height: 40, borderBottom: '1px solid #94a3b8', marginBottom: 6 }}></div>
                <strong>Supervisor de Campamento</strong>
                <div style={{ color: 'var(--muted)' }}>Logística de Transporte</div>
              </div>
              <div>
                <div style={{ height: 40, borderBottom: '1px solid #94a3b8', marginBottom: 6 }}></div>
                <strong>Operador / Chofer del Camión</strong>
                <div style={{ color: 'var(--muted)' }}>Confirmación de Pasaje</div>
              </div>
              <div>
                <div style={{ height: 40, borderBottom: '1px solid #94a3b8', marginBottom: 6 }}></div>
                <strong>Oficial de Guardia SEPMISA</strong>
                <div style={{ color: 'var(--muted)' }}>Garita de Control</div>
              </div>
            </div>

            <div className="no-print" style={{ marginTop: 24, display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn ghost" onClick={() => setShowManifest(false)}>
                Cerrar
              </button>
              <button
                className="btn primary"
                onClick={handleExportExcel}
                style={{ gap: 6, background: '#15803d', borderColor: '#15803d' }}
                title="Descargar este listado oficial en archivo Excel formal (.xls) con diseño corporativo"
              >
                <Download size={16} /> Descargar Excel Corporativo (.xls)
              </button>
              <button
                className="btn ghost btn-sm"
                onClick={handleExportCsv}
                style={{ gap: 6, color: '#334155' }}
                title="Descargar CSV delimitado por punto y coma para Excel en México"
              >
                <FileText size={15} /> CSV (;)
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  setShowManifest(false);
                  setShowEmailModal(true);
                }}
                style={{ gap: 6, background: '#0d9488', borderColor: '#0d9488' }}
                title="Enviar por correo electrónico a SEPMISA"
              >
                <Mail size={16} /> Enviar a SEPMISA
              </button>
              <button
                className="btn primary"
                onClick={() => window.print()}
                style={{ gap: 6, background: '#0284c7', borderColor: '#0284c7' }}
              >
                <Printer size={16} /> Imprimir / Guardar PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PARA ENVIAR MANIFIESTO A SEPMISA POR CORREO */}
      {showEmailModal && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 620 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--line)', paddingBottom: 12, marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ background: '#ccfbf1', color: '#0d9488', padding: 8, borderRadius: 10 }}>
                  <Mail size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 18, color: '#0f172a' }}>
                    Enviar Manifiesto a Garita SEPMISA
                  </h3>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                    Exportación oficial de pasaje para control de abordaje
                  </span>
                </div>
              </div>
              <button className="btn ghost" onClick={() => setShowEmailModal(false)} style={{ padding: 4 }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'grid', gap: 14 }}>
              <div className="field">
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                  Correo Electrónico de Destino (SEPMISA / Garita):
                </label>
                <input
                  type="email"
                  className="input"
                  value={sepmisaEmail}
                  onChange={e => setSepmisaEmail(e.target.value)}
                  placeholder="ejemplo@firstmajestic.com"
                  style={{ fontSize: 13, height: 38 }}
                />
                <span style={{ fontSize: 11, color: '#0d9488', marginTop: 4, display: 'block' }}>
                  ✓ Correo configurado para pruebas de recepción de manifiesto oficial.
                </span>
              </div>

              {/* Ficha Resumen de la Corrida a Enviar */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 12, fontSize: 12 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                  <div>
                    <span style={{ color: '#64748b' }}>Unidad:</span>
                    <div style={{ fontWeight: 800, color: '#0f172a' }}>{selectedBus.name}</div>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Dirección:</span>
                    <div style={{ fontWeight: 800, color: '#563098' }}>
                      {tripDirection === 'salida' ? 'Salida (MLE ➔ Ciudades)' : 'Regreso (Ciudades ➔ MLE)'}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Horario Oficial:</span>
                    <div style={{ fontWeight: 700 }}>
                      {tripDirection === 'salida' ? selectedBus.outbound.fullSchedule : selectedBus.inbound.fullSchedule}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Pasajeros Asignados:</span>
                    <div style={{ fontWeight: 800, color: '#15803d' }}>
                      {occupiedSeatsMap.size} de 50 Asientos
                    </div>
                  </div>
                </div>
              </div>

              {/* Vista previa del cuerpo del correo */}
              <div className="field">
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                  Vista Previa del Texto a Enviar:
                </label>
                <textarea
                  className="input"
                  readOnly
                  rows={6}
                  value={generateManifestEmailBody()}
                  style={{ fontSize: 11, fontFamily: 'monospace', resize: 'none', background: '#fafafa', lineHeight: 1.4 }}
                />
              </div>

              {/* Explicación amigable del flujo de envío */}
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 14px', fontSize: 12, color: '#166534', lineHeight: 1.45 }}>
                <strong>💡 ¿Cómo funciona el envío oficial?</strong><br />
                Al hacer clic en <strong>Gmail Web</strong>, tu navegador <strong>descarga en automático el Excel oficial (.xls)</strong> y abre tu correo listo. Para adjuntarlo en 1 segundo, <strong>arrastra el archivo desde la barra de descargas de Chrome hacia tu Gmail</strong> (o haz clic en <em>Copiar Tabla Visual</em> y dale <code>Ctrl + V</code> en el correo).
              </div>

              {/* Botones de Envío por Plataforma */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10, marginTop: 4 }}>
                <button
                  type="button"
                  onClick={handleSendViaGmail}
                  style={{
                    background: '#ea4335',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: 10,
                    padding: '11px 14px',
                    fontWeight: 800,
                    fontSize: 12.5,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    boxShadow: '0 2px 6px rgba(234, 67, 53, 0.25)'
                  }}
                  title="Abre tu bandeja de Gmail en Chrome con los datos listos"
                >
                  <Mail size={16} /> Abrir y Enviar con Gmail Web
                </button>

                <button
                  type="button"
                  onClick={handleSendViaOutlook}
                  style={{
                    background: '#0078d4',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: 10,
                    padding: '11px 14px',
                    fontWeight: 800,
                    fontSize: 12.5,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    boxShadow: '0 2px 6px rgba(0, 120, 212, 0.25)'
                  }}
                  title="Abre Outlook en la web con el correo redactado"
                >
                  <ExternalLink size={16} /> Abrir en Outlook Web
                </button>

                <button
                  type="button"
                  onClick={handleSendViaWhatsApp}
                  style={{
                    background: '#15803d',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: 10,
                    padding: '10px 14px',
                    fontWeight: 700,
                    fontSize: 12,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8
                  }}
                  title="Compartir el listado por WhatsApp a Garita o Chofer"
                >
                  <MessageCircle size={15} /> Compartir por WhatsApp
                </button>

                <button
                  type="button"
                  onClick={handleSendViaMailto}
                  style={{
                    background: '#f1f5f9',
                    color: '#334155',
                    border: '1px solid #cbd5e1',
                    borderRadius: 10,
                    padding: '10px 14px',
                    fontWeight: 700,
                    fontSize: 12,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8
                  }}
                  title="Abrir con la aplicación de correo predeterminada de Windows"
                >
                  <Send size={15} /> App de Correo (Windows)
                </button>
              </div>

              {/* Acciones Secundarias al Pie */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, paddingTop: 12, borderTop: '1px solid #e2e8f0', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn ghost btn-sm"
                    onClick={handleCopyFormattedTable}
                    style={{ gap: 6, fontSize: 12, color: '#563098', fontWeight: 700 }}
                    title="Copia la tabla visual con diseño y colores para que des Ctrl+V en Gmail"
                  >
                    <Copy size={14} /> {emailCopied ? '¡Tabla Copiada!' : 'Copiar Tabla Visual para Gmail (Ctrl+V)'}
                  </button>
                  <button
                    type="button"
                    className="btn ghost btn-sm"
                    onClick={handleCopyEmailText}
                    style={{ gap: 6, fontSize: 12 }}
                  >
                    <FileText size={14} /> Copiar Solo Texto
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn ghost btn-sm"
                    onClick={handleExportExcel}
                    style={{ gap: 6, color: '#15803d', fontWeight: 700 }}
                  >
                    <Download size={14} /> Descargar Excel (.xls)
                  </button>
                  <button
                    type="button"
                    className="btn ghost btn-sm"
                    onClick={() => setShowEmailModal(false)}
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Elemento Flotante durante Arrastre (desplazamiento estable, limpio y sin temblores) */}
      {activeDrag && activeDrag.moved && (
        <div
          className="shredder-floating-card"
          style={{
            position: 'fixed',
            left: `${activeDrag.currentX - activeDrag.grabOffsetX}px`,
            top: `${activeDrag.currentY - activeDrag.grabOffsetY}px`,
            width: `${activeDrag.width}px`,
            zIndex: 99999,
            pointerEvents: 'none'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <strong style={{ fontSize: 13, color: '#0f172a' }}>{activeDrag.pass.applicant_name}</strong>
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 1 }}>
                Nómina: <strong>{activeDrag.pass.applicant_payroll}</strong> · {activeDrag.pass.applicant_department}
              </div>
            </div>
            <span
              className="badge"
              style={{
                background: dropTargetSeat ? '#16a34a' : '#563098',
                color: '#fff',
                fontSize: 10,
                fontWeight: 800,
                transition: 'background 0.15s ease'
              }}
            >
              {dropTargetSeat ? `Soltar en Asiento #${dropTargetSeat}` : 'Arrastrando...'}
            </span>
          </div>

          <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
            <MapPin size={13} color="#563098" />
            <span style={{ color: 'var(--muted)' }}>
              {tripDirection === 'salida' ? 'Baja en:' : 'Aborda en:'}
            </span>
            <strong style={{ color: '#563098' }}>
              {tripDirection === 'salida'
                ? (activeDrag.pass.dropoff_location || activeDrag.pass.destination)
                : (activeDrag.pass.return_pickup_location || activeDrag.pass.form?.return_pickup_location || activeDrag.pass.dropoff_location || activeDrag.pass.destination)}
            </strong>
          </div>
        </div>
      )}
        </>
      )}

      {/* VISTA 2: CENSO DE PERSONAL EN DESCANSO (ROLES A, B Y C) */}
      {mainTab === 'censo_descansos' && (
        <div style={{ animation: 'fadeIn 0.2s ease-out' }}>
          {/* Tarjetas de Resumen del Censo */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 14, marginBottom: 20 }}>
            {/* Total fuera */}
            <div className="card pad" style={{ borderLeft: '4px solid #563098' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>TOTAL EN DESCANSO</span>
                <div style={{ background: '#efe7ff', color: '#563098', padding: 8, borderRadius: 10 }}>
                  <Users size={18} />
                </div>
              </div>
              <div style={{ fontSize: 28, fontWeight: 900, color: '#0f172a' }}>
                {censoMetrics.total}
              </div>
              <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 4 }}>
                Colaboradores actualmente fuera de mina
              </div>
            </div>

            {/* Camas liberadas */}
            <div className="card pad" style={{ borderLeft: '4px solid #0284c7' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>CAMAS / MÓDULOS LIBRES</span>
                <div style={{ background: '#f0f9ff', color: '#0284c7', padding: 8, borderRadius: 10 }}>
                  <BedDouble size={18} />
                </div>
              </div>
              <div style={{ fontSize: 28, fontWeight: 900, color: '#0369a1' }}>
                {censoMetrics.total}
              </div>
              <div style={{ fontSize: 11.5, color: '#0284c7', marginTop: 4 }}>
                Disponibles para aseo y relevo entrante
              </div>
            </div>

            {/* Desglose por Rol */}
            <div className="card pad" style={{ borderLeft: '4px solid #15803d' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>DISTRIBUCIÓN POR ROL</span>
                <div style={{ background: '#f0fdf4', color: '#15803d', padding: 8, borderRadius: 10 }}>
                  <Layers size={18} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 14, marginTop: 4 }}>
                <div>
                  <span style={{ fontSize: 11, color: '#0369a1', fontWeight: 800 }}>Rol A</span>
                  <div style={{ fontSize: 19, fontWeight: 900, color: '#0f172a' }}>{censoMetrics.rolACount}</div>
                </div>
                <div>
                  <span style={{ fontSize: 11, color: '#563098', fontWeight: 800 }}>Rol B</span>
                  <div style={{ fontSize: 19, fontWeight: 900, color: '#0f172a' }}>{censoMetrics.rolBCount}</div>
                </div>
                <div>
                  <span style={{ fontSize: 11, color: '#15803d', fontWeight: 800 }}>Rol C</span>
                  <div style={{ fontSize: 19, fontWeight: 900, color: '#0f172a' }}>{censoMetrics.rolCCount}</div>
                </div>
              </div>
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 6 }}>
                2 roles en mina · 1 rol en descanso (14×7)
              </div>
            </div>

            {/* Vacaciones y Salidas Diferidas */}
            <div className="card pad" style={{ borderLeft: '4px solid #d97706' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>VACACIONES Y DIFERIDAS</span>
                <div style={{ background: '#fef3c7', color: '#d97706', padding: 8, borderRadius: 10 }}>
                  <Palmtree size={18} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 14 }}>
                <div>
                  <span style={{ fontSize: 11, color: '#b45309', fontWeight: 700 }}>🌴 Vacaciones</span>
                  <div style={{ fontSize: 19, fontWeight: 900, color: '#b45309' }}>{censoMetrics.totalVac}</div>
                </div>
                <div>
                  <span style={{ fontSize: 11, color: '#6b21a8', fontWeight: 700 }}>🕒 Diferidas</span>
                  <div style={{ fontSize: 19, fontWeight: 900, color: '#6b21a8' }}>{censoMetrics.totalDif}</div>
                </div>
              </div>
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
                Salidas después de jueves por jefatura
              </div>
            </div>
          </div>

          {/* Filtros y Búsqueda */}
          <div className="card pad" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: '#334155' }}>Filtrar Rol:</span>
                {(['TODOS', 'A', 'B', 'C'] as const).map(r => (
                  <button
                    key={r}
                    type="button"
                    className="btn btn-sm"
                    style={{
                      padding: '5px 12px',
                      fontSize: 12,
                      fontWeight: 800,
                      borderRadius: 20,
                      background: censoFilterRole === r ? '#563098' : '#f1f5f9',
                      color: censoFilterRole === r ? '#fff' : '#475569',
                      border: 'none',
                      cursor: 'pointer'
                    }}
                    onClick={() => setCensoFilterRole(r)}
                  >
                    {r === 'TODOS' ? 'Todos los Roles' : `Rol ${r}`}
                  </button>
                ))}

                <span style={{ fontSize: 12, fontWeight: 800, color: '#334155', marginLeft: 8 }}>Tipo:</span>
                <select
                  className="input"
                  value={censoFilterType}
                  onChange={e => setCensoFilterType(e.target.value)}
                  style={{ height: 34, fontSize: 12, borderRadius: 8, padding: '2px 10px', minWidth: 160 }}
                >
                  <option value="TODOS">Todos los descansos</option>
                  <option value="regular">🟢 Descanso Regular (14×7)</option>
                  <option value="vacaciones">🌴 Vacaciones Extendidas</option>
                  <option value="diferida">🕒 Salidas Diferidas (Jefatura)</option>
                </select>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 240, maxWidth: 360 }}>
                <Search size={16} color="#64748b" />
                <input
                  type="text"
                  className="input"
                  placeholder="Buscar colaborador, nómina, ciudad..."
                  value={censoSearch}
                  onChange={e => setCensoSearch(e.target.value)}
                  style={{ height: 34, fontSize: 12, borderRadius: 8 }}
                />
              </div>
            </div>
          </div>

          {/* Tabla de Personal en Descanso */}
          <div className="card pad" style={{ overflowX: 'auto', padding: 0 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: 12, textTransform: 'uppercase' }}>
                  <th style={{ padding: '14px 18px' }}>Colaborador</th>
                  <th style={{ padding: '14px 14px' }}>Rol</th>
                  <th style={{ padding: '14px 14px' }}>Tipo de Ausencia</th>
                  <th style={{ padding: '14px 14px' }}>Periodo de Descanso</th>
                  <th style={{ padding: '14px 14px' }}>Días Restantes</th>
                  <th style={{ padding: '14px 14px' }}>Ciudad / Destino</th>
                  <th style={{ padding: '14px 18px', textAlign: 'right' }}>Transporte</th>
                </tr>
              </thead>
              <tbody>
                {filteredCensoPasses.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
                      <Users size={36} style={{ opacity: 0.35, margin: '0 auto 8px' }} />
                      <div style={{ fontWeight: 700, fontSize: 14 }}>No hay colaboradores en descanso con este criterio</div>
                    </td>
                  </tr>
                ) : (
                  filteredCensoPasses.map(pass => {
                    const rot = (pass.form?.rotation || (pass as any).profiles?.rotation || 'A').toUpperCase();
                    const cls = getRestClassification(pass);
                    const isParticular = pass.form?.requires_bus === false || pass.destination === 'Particular';

                    return (
                      <tr key={pass.id} style={{ borderBottom: '1px solid #f1f5f9', transition: 'background 0.15s ease' }}>
                        <td style={{ padding: '12px 18px' }}>
                          <strong style={{ color: '#0f172a', fontSize: 13.5, display: 'block' }}>
                            {pass.applicant_name}
                          </strong>
                          <span style={{ fontSize: 11, color: '#64748b' }}>
                            Nómina: <strong>{pass.applicant_payroll}</strong> · {pass.applicant_position} ({pass.applicant_department})
                          </span>
                        </td>

                        <td style={{ padding: '12px 14px' }}>
                          <span
                            style={{
                              background: rot === 'A' ? '#e0f2fe' : rot === 'B' ? '#efe7ff' : '#dcfce7',
                              color: rot === 'A' ? '#0369a1' : rot === 'B' ? '#563098' : '#15803d',
                              fontWeight: 800,
                              fontSize: 11.5,
                              padding: '3px 10px',
                              borderRadius: 8
                            }}
                          >
                            Rol {rot}
                          </span>
                        </td>

                        <td style={{ padding: '12px 14px' }}>
                          <span
                            style={{
                              background: cls.badgeBg,
                              color: cls.badgeColor,
                              fontSize: 11,
                              fontWeight: 700,
                              padding: '3px 8px',
                              borderRadius: 6
                            }}
                          >
                            {cls.label}
                          </span>
                        </td>

                        <td style={{ padding: '12px 14px', fontSize: 12 }}>
                          <div>
                            <span style={{ color: '#0f172a', fontWeight: 600 }}>{cls.startFormatted}</span> ➔{' '}
                            <strong style={{ color: '#563098' }}>{cls.returnFormatted}</strong>
                          </div>
                          <span style={{ fontSize: 10.5, color: '#64748b' }}>
                            Duración: {cls.totalDays} días naturales
                          </span>
                        </td>

                        <td style={{ padding: '12px 14px' }}>
                          {cls.isOverdue ? (
                            <span style={{ background: '#fee2e2', color: '#b91c1c', fontSize: 11, fontWeight: 800, padding: '3px 8px', borderRadius: 6 }}>
                              ⚠️ Vencido (+{Math.abs(cls.daysRemaining)}d)
                            </span>
                          ) : cls.daysRemaining === 0 ? (
                            <span style={{ background: '#fef3c7', color: '#b45309', fontSize: 11, fontWeight: 800, padding: '3px 8px', borderRadius: 6 }}>
                              🔔 Regresa hoy
                            </span>
                          ) : cls.daysRemaining === 1 ? (
                            <span style={{ background: '#fef3c7', color: '#b45309', fontSize: 11, fontWeight: 800, padding: '3px 8px', borderRadius: 6 }}>
                              ⏳ Regresa mañana
                            </span>
                          ) : (
                            <span style={{ background: '#f0fdf4', color: '#15803d', fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 6 }}>
                              Quedan {cls.daysRemaining} días
                            </span>
                          )}
                        </td>

                        <td style={{ padding: '12px 14px' }}>
                          <strong style={{ fontSize: 12.5, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 4 }}>
                            <MapPin size={13} color="#563098" /> {pass.destination}
                          </strong>
                          <span style={{ fontSize: 11, color: '#64748b', display: 'block', marginTop: 1 }}>
                            Baja: {pass.dropoff_location}
                          </span>
                        </td>

                        <td style={{ padding: '12px 18px', textAlign: 'right' }}>
                          {isParticular ? (
                            <span style={{ background: '#f1f5f9', color: '#475569', fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 6 }}>
                              🚗 Particular
                            </span>
                          ) : (
                            <span style={{ background: '#efe7ff', color: '#563098', fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 6 }}>
                              🚌 Autobús MLE
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VISTA 3: REINGRESOS DEL RELEVO DE JUEVES */}
      {mainTab === 'relevos_jueves' && (
        <div style={{ animation: 'fadeIn 0.2s ease-out' }}>
          {/* Banner Principal del Relevo de Jueves */}
          <div
            className="card pad"
            style={{
              marginBottom: 18,
              background: 'linear-gradient(135deg, #064e3b 0%, #065f46 50%, #047857 100%)',
              color: '#ffffff',
              borderRadius: 16
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <CalendarCheck size={20} color="#a7f3d0" />
                  <span style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#a7f3d0', fontWeight: 800 }}>
                    Corte Oficial de Relevo Semanal (14×7)
                  </span>
                </div>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 900, color: '#ffffff' }}>
                  Reingresos para el Relevo del {relevoThursdayStr}
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#d1fae5', maxWidth: 650, lineHeight: 1.4 }}>
                  En Minera La Encantada, el relevo oficial se realiza los <strong>jueves</strong>. Este listado organiza a todo el personal convocado para abordar los autobuses oficiales hacia la mina o que ingresa en vehículo propio.
                </p>
              </div>

              {/* Selector de Rol Entrante */}
              <div style={{ background: 'rgba(255,255,255,0.15)', padding: '10px 14px', borderRadius: 12, backdropFilter: 'blur(4px)' }}>
                <span style={{ fontSize: 11, color: '#d1fae5', display: 'block', fontWeight: 700, marginBottom: 4 }}>
                  ROL ENTRANTE PROGRAMADO:
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(['AUTO', 'A', 'B', 'C'] as const).map(r => (
                    <button
                      key={r}
                      type="button"
                      style={{
                        padding: '4px 10px',
                        borderRadius: 8,
                        fontSize: 11.5,
                        fontWeight: 800,
                        border: 'none',
                        cursor: 'pointer',
                        background: relevoIncomingRole === r ? '#ffffff' : 'rgba(255,255,255,0.2)',
                        color: relevoIncomingRole === r ? '#064e3b' : '#ffffff'
                      }}
                      onClick={() => setRelevoIncomingRole(r)}
                    >
                      {r === 'AUTO' ? `Auto (Rol ${detectedIncomingRole})` : `Rol ${r}`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Métricas rápidas de reingreso */}
            <div style={{ display: 'flex', gap: 20, marginTop: 16, paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.2)', flexWrap: 'wrap' }}>
              <div>
                <span style={{ fontSize: 11, color: '#a7f3d0' }}>Total por Reingresar:</span>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#fff' }}>{filteredRelevoPasses.length} personas</div>
              </div>
              <div>
                <span style={{ fontSize: 11, color: '#a7f3d0' }}>Con Asiento Asignado:</span>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#6ee7b7' }}>{relevoSeatedCount} lugares</div>
              </div>
              <div>
                <span style={{ fontSize: 11, color: '#a7f3d0' }}>Pendientes de Asiento:</span>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#fde047' }}>{relevoUnseatedCount} por asignar</div>
              </div>
              <div>
                <span style={{ fontSize: 11, color: '#a7f3d0' }}>Vehículo Propio:</span>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#e2e8f0' }}>{relevoParticularCount} particulares</div>
              </div>
            </div>
          </div>

          {/* Filtros de la Vista de Relevo */}
          <div className="card pad" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: '#334155' }}>Estatus de Asiento:</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(['TODOS', 'asignado', 'pendiente', 'particular'] as const).map(st => (
                    <button
                      key={st}
                      type="button"
                      className="btn btn-sm"
                      style={{
                        padding: '4px 10px',
                        fontSize: 11.5,
                        fontWeight: 700,
                        borderRadius: 16,
                        background: relevoFilterSeatStatus === st ? '#15803d' : '#f1f5f9',
                        color: relevoFilterSeatStatus === st ? '#fff' : '#475569',
                        border: 'none',
                        cursor: 'pointer'
                      }}
                      onClick={() => setRelevoFilterSeatStatus(st)}
                    >
                      {st === 'TODOS' ? 'Todos' : st === 'asignado' ? '🟢 Con Asiento' : st === 'pendiente' ? '🟡 Pendiente' : '🚗 Particular'}
                    </button>
                  ))}
                </div>

                <span style={{ fontSize: 12, fontWeight: 800, color: '#334155', marginLeft: 8 }}>Ciudad:</span>
                <select
                  className="input"
                  value={relevoFilterCity}
                  onChange={e => setRelevoFilterCity(e.target.value)}
                  style={{ height: 34, fontSize: 12, borderRadius: 8, padding: '2px 10px', minWidth: 140 }}
                >
                  <option value="TODAS">Todas las Ciudades</option>
                  <option value="Durango">Durango</option>
                  <option value="Torreón">Torreón</option>
                  <option value="Gómez Palacio">Gómez Palacio</option>
                  <option value="Monclova">Monclova</option>
                  <option value="Chihuahua">Chihuahua</option>
                  <option value="Múzquiz">Múzquiz</option>
                  <option value="Nueva Rosita">Nueva Rosita</option>
                  <option value="Ocampo">Ocampo</option>
                </select>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 220, maxWidth: 340 }}>
                <Search size={16} color="#64748b" />
                <input
                  type="text"
                  className="input"
                  placeholder="Buscar colaborador, parada, nómina..."
                  value={relevoSearch}
                  onChange={e => setRelevoSearch(e.target.value)}
                  style={{ height: 34, fontSize: 12, borderRadius: 8 }}
                />
              </div>
            </div>
          </div>

          {/* Listado agrupado por Ciudad y Parada de Abordaje */}
          {relevoGroupedByCity.length === 0 ? (
            <div className="card pad" style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
              <CalendarCheck size={36} style={{ opacity: 0.35, margin: '0 auto 8px' }} />
              <div style={{ fontWeight: 700, fontSize: 14 }}>No se encontraron colaboradores para este relevo</div>
              <div style={{ fontSize: 12, marginTop: 4 }}>
                Ajusta los filtros de ciudad o estatus de asiento para visualizar más registros.
              </div>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 16 }}>
              {relevoGroupedByCity.map(group => (
                <div key={group.cityName} className="card pad" style={{ borderLeft: '4px solid #15803d' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, borderBottom: '1px solid #f1f5f9', paddingBottom: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <MapPin size={18} color="#15803d" />
                      <h3 style={{ margin: 0, fontSize: 15, color: '#0f172a' }}>
                        Puntos de Abordaje en {group.cityName}
                      </h3>
                      <span style={{ background: '#dcfce7', color: '#15803d', fontWeight: 800, fontSize: 11, padding: '2px 8px', borderRadius: 999 }}>
                        {group.passes.length} {group.passes.length === 1 ? 'pasajero' : 'pasajeros'}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gap: 10 }}>
                    {group.passes.map(pass => {
                      const rot = (pass.form?.rotation || (pass as any).profiles?.rotation || 'A').toUpperCase();
                      const isVacationReturn = isVacationExtended(pass);
                      const isOtherRole = rot !== activeRelevoRole;
                      const isParticular = pass.form?.requires_bus === false || pass.destination === 'Particular';
                      const hasSeat = !!pass.return_seat;
                      const busInfo = activeRoutes.find(b => b.id === pass.return_bus);

                      return (
                        <div
                          key={pass.id}
                          style={{
                            background: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            borderRadius: 12,
                            padding: '12px 16px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 14,
                            flexWrap: 'wrap'
                          }}
                        >
                          <div style={{ flex: 1, minWidth: 260 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <strong style={{ fontSize: 14, color: '#0f172a' }}>
                                {pass.applicant_name}
                              </strong>

                              <span
                                style={{
                                  background: rot === 'A' ? '#e0f2fe' : rot === 'B' ? '#efe7ff' : '#dcfce7',
                                  color: rot === 'A' ? '#0369a1' : rot === 'B' ? '#563098' : '#15803d',
                                  fontSize: 10.5,
                                  fontWeight: 800,
                                  padding: '2px 8px',
                                  borderRadius: 6
                                }}
                              >
                                Rol {rot}
                              </span>

                              {isVacationReturn && (
                                <span style={{ background: '#fef3c7', color: '#92400e', fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 6 }}>
                                  🌴 Reingreso de Vacaciones
                                </span>
                              )}

                              {!isVacationReturn && isOtherRole && (
                                <span style={{ background: '#f3e8ff', color: '#6b21a8', fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 6 }}>
                                  🕒 Incorporación Especial
                                </span>
                              )}
                            </div>

                            <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 3 }}>
                              Nómina: <strong>{pass.applicant_payroll}</strong> · {pass.applicant_position} ({pass.applicant_department})
                            </div>

                            <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#075985' }}>
                              <MapPin size={13} color="#0284c7" />
                              <span>Parada oficial de abordaje: </span>
                              <strong>{pass.form?.return_pickup_location || pass.dropoff_location || pass.destination}</strong>
                            </div>
                          </div>

                          {/* Estatus y Botón de Asignación */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                            {isParticular ? (
                              <span style={{ background: '#f1f5f9', color: '#475569', fontSize: 11.5, fontWeight: 700, padding: '6px 12px', borderRadius: 8, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                🚗 Vehículo Propio
                              </span>
                            ) : hasSeat ? (
                              <div style={{ textAlign: 'right' }}>
                                <span style={{ background: '#dcfce7', color: '#15803d', fontSize: 11.5, fontWeight: 800, padding: '5px 12px', borderRadius: 8, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                  <Bus size={13} /> {busInfo?.name || 'Camión Asignado'} · Asiento #{pass.return_seat}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleGoAssignReturnSeat(pass)}
                                  style={{ display: 'block', fontSize: 10.5, color: '#0284c7', background: 'none', border: 'none', cursor: 'pointer', marginTop: 3, textDecoration: 'underline' }}
                                >
                                  Cambiar asiento
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="btn primary btn-sm"
                                style={{ background: '#d97706', borderColor: '#d97706', gap: 5, padding: '6px 14px' }}
                                onClick={() => handleGoAssignReturnSeat(pass)}
                              >
                                <Sparkles size={14} /> Asignar en Camión
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal oficial para Agregar / Eliminar Rutas de Transporte */}
      {showRouteManager && (
        <BusRoutesManagerModal
          onClose={() => setShowRouteManager(false)}
          showToast={showToast}
        />
      )}

      {/* MODAL OFICIAL: PASAJERO DE ÚLTIMA HORA (SALIDA MOMENTÁNEA) */}
      {showLastMinuteModal && (
        <div className="modal-backdrop" style={{ zIndex: 9999 }}>
          <div className="modal-box" style={{ maxWidth: 660, maxHeight: '92vh', overflowY: 'auto' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderBottom: '1px solid var(--line)',
                paddingBottom: 12,
                marginBottom: 16
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ background: '#fef3c7', color: '#d97706', padding: 8, borderRadius: 10 }}>
                  <Zap size={22} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 18, color: '#0f172a' }}>
                    {tripDirection === 'salida'
                      ? 'Pasajero de Última Hora (Salida Momentánea)'
                      : 'Pasajero de Última Hora (Regreso a Mina)'}
                  </h3>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {tripDirection === 'salida'
                      ? 'Registro directo por Campamento con asignación de parada y asiento'
                      : 'Asignación inmediata de reingreso y abordaje en ciudad hacia La Encantada'}
                  </span>
                </div>
              </div>
              <button
                className="btn ghost"
                onClick={() => setShowLastMinuteModal(false)}
                style={{ padding: 4 }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveLastMinutePassenger} style={{ display: 'grid', gap: 16 }}>
              {/* SECCIÓN 1: BÚSQUEDA POR NÓMINA O NOMBRE */}
              <div className="field">
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Número de Nómina o Nombre del Colaborador: *</span>
                  <span style={{ fontSize: 11, color: '#0284c7', fontWeight: 600 }}>
                    {searchingEmployee ? 'Buscando en directorio...' : 'Búsqueda en vivo en plantilla'}
                  </span>
                </label>
                <div style={{ position: 'relative' }}>
                  <Search
                    size={16}
                    style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#64748b' }}
                  />
                  <input
                    type="text"
                    className="input"
                    placeholder="Ej. EMP005, EMP10A1 o nombre del colaborador..."
                    value={lastMinutePayroll}
                    onChange={e => handleSearchEmployee(e.target.value)}
                    style={{ paddingLeft: 36, height: 40, fontSize: 13, fontWeight: 600 }}
                    autoFocus
                  />
                  {searchingEmployee && (
                    <RefreshCw
                      size={15}
                      className="animate-spin"
                      style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', color: '#0284c7' }}
                    />
                  )}
                </div>

                {/* Resultados de búsqueda flotantes */}
                {employeeSearchResults.length > 0 && (
                  <div
                    style={{
                      background: '#ffffff',
                      border: '1.5px solid #cbd5e1',
                      borderRadius: 10,
                      marginTop: 6,
                      maxHeight: 180,
                      overflowY: 'auto',
                      boxShadow: '0 8px 20px rgba(0,0,0,0.12)'
                    }}
                  >
                    <div style={{ padding: '6px 12px', background: '#f8fafc', fontSize: 11, fontWeight: 800, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>
                      Colaboradores encontrados (haz clic para auto-llenar):
                    </div>
                    {employeeSearchResults.map((emp, idx) => (
                      <div
                        key={emp.id || emp.payroll_number || idx}
                        onClick={() => handleSelectFoundEmployee(emp)}
                        style={{
                          padding: '8px 12px',
                          borderBottom: '1px solid #f1f5f9',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          transition: 'background 0.15s ease'
                        }}
                        onMouseEnter={e => (e.currentTarget.style.background = '#f0fdf4')}
                        onMouseLeave={e => (e.currentTarget.style.background = '#ffffff')}
                      >
                        <div>
                          <strong style={{ fontSize: 13, color: '#0f172a' }}>{emp.full_name}</strong>
                          <div style={{ fontSize: 11, color: '#64748b' }}>
                            Nómina: <strong>{emp.payroll_number}</strong> · {emp.position || 'Operador'} ({emp.department || 'Mina'})
                          </div>
                        </div>
                        <span
                          style={{
                            background: '#e0f2fe',
                            color: '#0369a1',
                            fontSize: 11,
                            fontWeight: 800,
                            padding: '3px 8px',
                            borderRadius: 6
                          }}
                        >
                          Rol {emp.rotation || 'A'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Tarjeta de Colaborador Identificado */}
                {lastMinuteName ? (
                  <div
                    style={{
                      background: '#f0fdf4',
                      border: '1.5px solid #86efac',
                      borderRadius: 10,
                      padding: '10px 14px',
                      marginTop: 10
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#166534', fontWeight: 800, fontSize: 13 }}>
                        <CheckCircle2 size={17} color="#16a34a" />
                        <span>{lastMinuteName}</span>
                      </div>
                      <span style={{ background: '#dcfce7', color: '#15803d', fontWeight: 900, fontSize: 11.5, padding: '2px 8px', borderRadius: 6 }}>
                        Nómina: {lastMinutePayroll}
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 8, fontSize: 11.5, color: '#166534' }}>
                      <div><strong>Puesto:</strong> {lastMinutePosition || 'Operador'}</div>
                      <div><strong>Depto:</strong> {lastMinuteDepartment || 'Mina'}</div>
                      <div><strong>Rol Contractual:</strong> Rol {lastMinuteRole}</div>
                    </div>
                  </div>
                ) : (
                  <div style={{ marginTop: 8, display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 8 }}>
                    <div>
                      <label style={{ fontSize: 11, color: '#64748b' }}>Nombre Completo:</label>
                      <input
                        type="text"
                        className="input"
                        placeholder="Nombre completo del colaborador..."
                        value={lastMinuteName}
                        onChange={e => setLastMinuteName(e.target.value)}
                        style={{ height: 34, fontSize: 12 }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: 11, color: '#64748b' }}>Puesto / Cargo:</label>
                      <input
                        type="text"
                        className="input"
                        placeholder="Ej. Operador Scoop, Perforista..."
                        value={lastMinutePosition}
                        onChange={e => setLastMinutePosition(e.target.value)}
                        style={{ height: 34, fontSize: 12 }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* SECCIÓN 2: ROL CONTRACTUAL OFICIAL DE RH */}
              <div className="field">
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                  Rol Oficial del Colaborador (Fijado por Recursos Humanos):
                </label>
                <div style={{ marginTop: 4, padding: '8px 12px', background: '#f1f5f9', borderRadius: 8, border: '1px solid #cbd5e1', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      className="badge"
                      style={{
                        background: lastMinuteRole === 'A' ? '#e0f2fe' : lastMinuteRole === 'B' ? '#efe7ff' : '#dcfce7',
                        color: lastMinuteRole === 'A' ? '#0369a1' : lastMinuteRole === 'B' ? '#563098' : '#15803d',
                        fontWeight: 800,
                        fontSize: 12
                      }}
                    >
                      Rol {lastMinuteRole}
                    </span>
                    <span style={{ fontSize: 12, color: '#475569' }}>
                      Corrida activa en logística: <strong>Rol {activeRunRole}</strong>
                    </span>
                  </div>
                  <span style={{ fontSize: 11, color: '#64748b', fontStyle: 'italic' }}>
                    Exclusivo RH
                  </span>
                </div>
              </div>

              {/* SECCIÓN 3: CIUDAD Y PARADA OFICIAL */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: 12 }}>
                <div className="field">
                  <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                    {tripDirection === 'salida' ? 'Ciudad Destino: *' : 'Ciudad de Origen (Abordaje): *'}
                  </label>
                  <select
                    className="select"
                    value={lastMinuteDestination}
                    onChange={e => handleLastMinuteDestinationChange(e.target.value)}
                    style={{ height: 38, fontSize: 12.5, fontWeight: 600 }}
                  >
                    <option value={selectedBus.destination}>{selectedBus.destination} (Ruta Actual)</option>
                    {OFFICIAL_CITIES_FOR_FORM.map(c => (
                      <option key={c.city} value={c.city}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                    {tripDirection === 'salida'
                      ? 'Lugar donde baja (Parada Oficial): *'
                      : 'Punto de abordaje para el regreso: *'}
                  </label>
                  <select
                    className="select"
                    value={lastMinuteDropoff}
                    onChange={e => setLastMinuteDropoff(e.target.value)}
                    style={{ height: 38, fontSize: 12 }}
                  >
                    {lastMinuteDropoffOptions.map(stop => (
                      <option key={stop} value={stop}>
                        {stop}
                      </option>
                    ))}
                    <option value="OTRA">✏️ Otra parada personalizada...</option>
                  </select>
                </div>
              </div>

              {lastMinuteDropoff === 'OTRA' && (
                <div className="field">
                  <label style={{ fontSize: 11, fontWeight: 700, color: '#334155' }}>
                    {tripDirection === 'salida'
                      ? 'Escribe la parada o punto de descenso personalizado:'
                      : 'Escribe el punto de abordaje personalizado:'}
                  </label>
                  <input
                    type="text"
                    className="input"
                    placeholder="Ej. Parada Caseta Bermejillo, Entronque Cuencamé..."
                    value={lastMinuteCustomDropoff}
                    onChange={e => setLastMinuteCustomDropoff(e.target.value)}
                    style={{ height: 36, fontSize: 12 }}
                  />
                </div>
              )}

              {/* SECCIÓN 4: MOTIVO Y NOTA IMPORTANTE */}
              <div className="field">
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                  {tripDirection === 'salida'
                    ? 'Motivo de la Salida de Última Hora:'
                    : 'Motivo del Reingreso de Última Hora:'}
                </label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4, marginBottom: 8 }}>
                  {tripDirection === 'regreso' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSelectReasonPreset('Reingreso de Última Hora', '⚠️ REINGRESO DE ÚLTIMA HORA — Autorizado por Campamento')}
                        style={{
                          background: lastMinuteReasonType === 'Reingreso de Última Hora' ? '#f59e0b' : '#fef3c7',
                          color: lastMinuteReasonType === 'Reingreso de Última Hora' ? '#ffffff' : '#92400e',
                          border: '1px solid #f59e0b',
                          borderRadius: 6,
                          padding: '4px 10px',
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        <Clock size={12} style={{ display: 'inline-block', verticalAlign: '-1px', marginRight: 4 }} />
                        Reingreso de Última Hora
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectReasonPreset('Fin Anticipado de Vacaciones', 'FIN ANTICIPADO DE VACACIONES — Reincorporación adelantada autorizada')}
                        style={{
                          background: lastMinuteReasonType === 'Fin Anticipado de Vacaciones' ? '#059669' : '#d1fae5',
                          color: lastMinuteReasonType === 'Fin Anticipado de Vacaciones' ? '#ffffff' : '#065f46',
                          border: '1px solid #059669',
                          borderRadius: 6,
                          padding: '4px 10px',
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        <Calendar size={12} style={{ display: 'inline-block', verticalAlign: '-1px', marginRight: 4 }} />
                        Fin Anticipado Vacaciones
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectReasonPreset('Relevo Extraordinario', 'RELEVO EXTRAORDINARIO — Cubre turno imprevisto')}
                        style={{
                          background: lastMinuteReasonType === 'Relevo Extraordinario' ? '#563098' : '#efe7ff',
                          color: lastMinuteReasonType === 'Relevo Extraordinario' ? '#ffffff' : '#563098',
                          border: '1px solid #563098',
                          borderRadius: 6,
                          padding: '4px 10px',
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        <Users size={12} style={{ display: 'inline-block', verticalAlign: '-1px', marginRight: 4 }} />
                        Relevo Extraordinario
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectReasonPreset('Retorno de Comisión', 'RETORNO DE COMISIÓN — Regreso a unidad minera')}
                        style={{
                          background: lastMinuteReasonType === 'Retorno de Comisión' ? '#0284c7' : '#e0f2fe',
                          color: lastMinuteReasonType === 'Retorno de Comisión' ? '#ffffff' : '#0369a1',
                          border: '1px solid #0284c7',
                          borderRadius: 6,
                          padding: '4px 10px',
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        <FileText size={12} style={{ display: 'inline-block', verticalAlign: '-1px', marginRight: 4 }} />
                        Retorno de Comisión
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectReasonPreset('Retorno Salida Momentánea', 'RETORNO DE SALIDA MOMENTÁNEA — Reingreso en autobús de ruta')}
                        style={{
                          background: lastMinuteReasonType === 'Retorno Salida Momentánea' ? '#d97706' : '#fffbeb',
                          color: lastMinuteReasonType === 'Retorno Salida Momentánea' ? '#ffffff' : '#b45309',
                          border: '1px solid #d97706',
                          borderRadius: 6,
                          padding: '4px 10px',
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        <RotateCcw size={12} style={{ display: 'inline-block', verticalAlign: '-1px', marginRight: 4 }} />
                        Retorno Salida Momentánea
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSelectReasonPreset('Salida Momentánea', 'SALIDA MOMENTÁNEA — Registrado de última hora por Campamento')}
                        style={{
                          background: lastMinuteReasonType === 'Salida Momentánea' ? '#f59e0b' : '#fef3c7',
                          color: lastMinuteReasonType === 'Salida Momentánea' ? '#ffffff' : '#92400e',
                          border: '1px solid #f59e0b',
                          borderRadius: 6,
                          padding: '4px 10px',
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        <Clock size={12} style={{ display: 'inline-block', verticalAlign: '-1px', marginRight: 4 }} />
                        Salida Momentánea
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectReasonPreset('Emergencia Personal', 'EMERGENCIA PERSONAL — Salida de última hora autorizada por Campamento')}
                        style={{
                          background: lastMinuteReasonType === 'Emergencia Personal' ? '#dc2626' : '#fee2e2',
                          color: lastMinuteReasonType === 'Emergencia Personal' ? '#ffffff' : '#991b1b',
                          border: '1px solid #dc2626',
                          borderRadius: 6,
                          padding: '4px 10px',
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        <AlertTriangle size={12} style={{ display: 'inline-block', verticalAlign: '-1px', marginRight: 4 }} />
                        Emergencia Personal
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectReasonPreset('Comisión de Trabajo', 'COMISIÓN DE TRABAJO — Traslado imprevisto autorizado')}
                        style={{
                          background: lastMinuteReasonType === 'Comisión de Trabajo' ? '#0284c7' : '#e0f2fe',
                          color: lastMinuteReasonType === 'Comisión de Trabajo' ? '#ffffff' : '#0369a1',
                          border: '1px solid #0284c7',
                          borderRadius: 6,
                          padding: '4px 10px',
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        <FileText size={12} style={{ display: 'inline-block', verticalAlign: '-1px', marginRight: 4 }} />
                        Comisión de Trabajo
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectReasonPreset('Cita Médica', 'CITA MÉDICA URGENTE — Salida de última hora autorizada')}
                        style={{
                          background: lastMinuteReasonType === 'Cita Médica' ? '#059669' : '#d1fae5',
                          color: lastMinuteReasonType === 'Cita Médica' ? '#ffffff' : '#065f46',
                          border: '1px solid #059669',
                          borderRadius: 6,
                          padding: '4px 10px',
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        <ShieldCheck size={12} style={{ display: 'inline-block', verticalAlign: '-1px', marginRight: 4 }} />
                        Cita Médica
                      </button>
                    </>
                  )}
                </div>

                <label style={{ fontSize: 11, fontWeight: 700, color: '#b45309', marginTop: 4, display: 'block' }}>
                  Nota Importante que se agregará al Pase y Manifiesto SEPMISA:
                </label>
                <textarea
                  className="input"
                  rows={2}
                  value={lastMinuteNote}
                  onChange={e => setLastMinuteNote(e.target.value)}
                  style={{ fontSize: 12, resize: 'none', background: '#fffbeb', borderColor: '#fde68a', color: '#78350f', fontWeight: 600 }}
                />
              </div>

              {/* SECCIÓN 5: ASIGNACIÓN DE ASIENTO EN EL AUTOBÚS */}
              <div className="field" style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 12 }}>
                <label style={{ fontSize: 12, fontWeight: 800, color: '#0f172a', marginBottom: 8, display: 'block' }}>
                  Asignación en {selectedBus.name} (Capacidad: 50 Pax):
                </label>

                <div style={{ display: 'grid', gap: 8 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="seatTarget"
                      checked={lastMinuteSeatTarget === 'auto'}
                      onChange={() => setLastMinuteSeatTarget('auto')}
                    />
                    <span>
                      <strong>Asignar automáticamente al primer asiento libre</strong>
                      {availableSeatsForSelectedBus.length > 0 ? (
                        <span style={{ color: '#15803d', fontWeight: 800, marginLeft: 6 }}>
                          (Se asignará Asiento #{availableSeatsForSelectedBus[0]})
                        </span>
                      ) : (
                        <span style={{ color: '#dc2626', fontWeight: 800, marginLeft: 6 }}>(Unidad Llena 50/50)</span>
                      )}
                    </span>
                  </label>

                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="seatTarget"
                      checked={lastMinuteSeatTarget === 'specific'}
                      onChange={() => {
                        setLastMinuteSeatTarget('specific');
                        if (!lastMinuteSpecificSeat && availableSeatsForSelectedBus.length > 0) {
                          setLastMinuteSpecificSeat(String(availableSeatsForSelectedBus[0]));
                        }
                      }}
                    />
                    <span>Elegir un asiento específico:</span>
                    {lastMinuteSeatTarget === 'specific' && (
                      <select
                        className="select"
                        value={lastMinuteSpecificSeat}
                        onChange={e => setLastMinuteSpecificSeat(e.target.value)}
                        style={{ height: 28, fontSize: 11.5, width: 140, padding: '2px 8px', marginLeft: 6 }}
                      >
                        {availableSeatsForSelectedBus.map(s => (
                          <option key={s} value={s}>
                            Asiento #{s < 10 ? '0' + s : s}
                          </option>
                        ))}
                      </select>
                    )}
                  </label>

                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="seatTarget"
                      checked={lastMinuteSeatTarget === 'unseated'}
                      onChange={() => setLastMinuteSeatTarget('unseated')}
                    />
                    <span>Solo ingresar al listado de espera (sin asignar asiento aún)</span>
                  </label>
                </div>

                {/* Si la unidad ya fue despachada, ofrecer marcarlo como Abordó de inmediato */}
                {isBusDispatched && lastMinuteSeatTarget !== 'unseated' && (
                  <div
                    style={{
                      background: '#ecfdf5',
                      border: '1.5px solid #6ee7b7',
                      borderRadius: 10,
                      padding: '10px 14px',
                      marginTop: 10,
                      fontSize: 12,
                      color: '#065f46'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800 }}>
                      <CheckCircle2 size={16} color="#059669" />
                      <span>La unidad {selectedBus.name} (Rol {activeRunRole}) ya fue despachada</span>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, cursor: 'pointer', fontWeight: 700 }}>
                      <input
                        type="checkbox"
                        checked={lastMinuteMarkBoarded}
                        onChange={e => setLastMinuteMarkBoarded(e.target.checked)}
                      />
                      <span>
                        {tripDirection === 'salida'
                          ? 'Marcar de inmediato como "✓ Abordó Oficialmente" para que suba a la corrida despachada'
                          : 'Marcar de inmediato como "✓ Reingreso Confirmado" para que concluya su descanso'}
                      </span>
                    </label>
                  </div>
                )}
              </div>

              {/* BOTONES DE ACCIÓN */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8, borderTop: '1px solid #e2e8f0', paddingTop: 14 }}>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setShowLastMinuteModal(false)}
                  disabled={savingLastMinute}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  className="btn primary"
                  disabled={savingLastMinute || !lastMinutePayroll.trim() || !lastMinuteName.trim()}
                  style={{
                    background: '#f59e0b',
                    borderColor: '#f59e0b',
                    color: '#ffffff',
                    fontWeight: 800,
                    gap: 6,
                    padding: '10px 20px',
                    boxShadow: '0 2px 8px rgba(245, 158, 11, 0.35)'
                  }}
                >
                  <Zap size={16} />
                  {savingLastMinute
                    ? 'Registrando en Base de Datos...'
                    : tripDirection === 'salida'
                    ? 'Guardar y Asignar Salida Momentánea'
                    : 'Guardar y Asignar Reingreso a Mina'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal para Visualizar y Escanear Pase Oficial en Código QR */}
      {selectedQRPass && (
        <QRModal
          request={selectedQRPass}
          onClose={() => setSelectedQRPass(null)}
        />
      )}

      {/* Modal Corporativo de Confirmación de Despacho, Reingreso o Liberación */}
      <CorporateConfirmModal
        isOpen={confirmDialogConfig.isOpen}
        title={confirmDialogConfig.title}
        subtitle={confirmDialogConfig.subtitle}
        message={confirmDialogConfig.message}
        notes={confirmDialogConfig.notes}
        confirmText={confirmDialogConfig.confirmText}
        cancelText={confirmDialogConfig.cancelText}
        type={confirmDialogConfig.type}
        iconType={confirmDialogConfig.iconType}
        isLoading={processingSeat}
        onConfirm={confirmDialogConfig.onConfirm}
        onCancel={() => setConfirmDialogConfig(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
