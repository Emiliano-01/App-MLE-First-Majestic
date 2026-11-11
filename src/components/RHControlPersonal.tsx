import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Briefcase,
  Clock,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  UserCheck,
  Search,
  Download,
  RefreshCw,
  Filter,
  ArrowRight,
  ShieldCheck,
  Bus,
  Layers,
  FileSpreadsheet,
  Building2,
  CalendarCheck2,
  X,
  TrendingUp,
  ArrowUpRight,
  LogOut,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  PieChart,
  BarChart3,
  BarChart2,
  CalendarDays,
  SlidersHorizontal,
  Info,
  Navigation,
  MapPin
} from 'lucide-react';
import { UserProfile, RequestRecord, EmployeeDirectoryItem, DEPARTMENTS } from '../types';
import { supabase } from '../supabase';

interface RHControlPersonalProps {
  currentUser: UserProfile;
  showToast: (msg: string) => void;
}

// Hook de animación fluida de conteo progresivo (estilo Admin Dashboard V2)
function useCountUp(target: number, duration = 600): number {
  const [val, setVal] = useState(0);

  useEffect(() => {
    let start = 0;
    const end = target;
    if (end === 0) {
      setVal(0);
      return;
    }
    const startTime = performance.now();
    let animationFrameId: number;

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // easeOutCubic
      const ease = 1 - Math.pow(1 - progress, 3);
      setVal(Math.round(start + (end - start) * ease));
      if (progress < 1) {
        animationFrameId = requestAnimationFrame(animate);
      } else {
        setVal(end);
      }
    };

    animationFrameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationFrameId);
  }, [target, duration]);

  return val;
}

export const RHControlPersonal: React.FC<RHControlPersonalProps> = ({ currentUser, showToast }) => {
  // Pestaña activa de la lista
  const [activeTab, setActiveTab] = useState<'periodo' | 'descanso' | 'reincorporados' | 'trabajando'>('periodo');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('TODOS');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Estados de control de período (Quincena, Mes, Semestre, Año, Rango Libre)
  const [periodType, setPeriodType] = useState<'quincena' | 'mes' | 'semestre' | 'año' | 'custom'>('mes');
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedMonth, setSelectedMonth] = useState<number>(10); // 0-based: 10 = Noviembre
  const [selectedQuincena, setSelectedQuincena] = useState<'1' | '2'>('1');
  const [customStartDate, setCustomStartDate] = useState<string>('2026-11-01');
  const [customEndDate, setCustomEndDate] = useState<string>('2026-11-30');

  // Filtro interactivo de la gráfica de barras (clic en una barra específica)
  const [selectedBarFilter, setSelectedBarFilter] = useState<{ key: string; label: string } | null>(null);
  const [hoveredBarIndex, setHoveredBarIndex] = useState<number | null>(null);

  // Datos de la base de datos
  const [passes, setPasses] = useState<RequestRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeDirectoryItem[]>([]);

  // Modal para confirmar reincorporación
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [selectedPassForReturn, setSelectedPassForReturn] = useState<RequestRecord | null>(null);
  const [returnDateTime, setReturnDateTime] = useState('');
  const [returnNotes, setReturnNotes] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);

  // Obtener fecha actual en formato YYYY-MM-DD
  const todayStr = useMemo(() => {
    const now = new Date();
    return now.toISOString().split('T')[0];
  }, []);

  const monthNames = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];

  // Cargar datos oficiales de Supabase
  const loadData = async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      // 1. Cargar todas las solicitudes de salida autorizadas (historial completo para analítica)
      const { data: passesData, error: passesErr } = await supabase
        .from('requests')
        .select(`
          id, created_by, type, status, unit, department, area, start_date, return_date, days, form,
          boarded_at, boarded_by, returned_at, returned_by, returned_notes, created_at,
          destination, dropoff_location, departure_bus, departure_seat, return_bus, return_seat,
          profiles!requests_created_by_fkey (full_name, payroll_number, position, department, rotation)
        `)
        .in('type', ['descanso', 'salida'])
        .eq('status', 'aprobado')
        .order('created_at', { ascending: false });

      if (passesErr) {
        console.error('Error cargando pases de descanso:', passesErr);
      } else if (passesData) {
        const mappedPasses: RequestRecord[] = passesData.map((p: any) => ({
          ...p,
          applicant_name: p.form?.applicant_name || p.profiles?.full_name || 'Colaborador',
          applicant_payroll: p.form?.payroll || p.profiles?.payroll_number || 'S/N',
          applicant_position: p.form?.position || p.profiles?.position || 'Operador',
          applicant_department: p.form?.department || p.profiles?.department || p.department || 'Mina',
          destination: p.destination || p.form?.destination || 'Durango',
          dropoff_location: p.dropoff_location || p.form?.dropoff_location || p.destination || 'Durango',
          role: p.form?.rotation || p.profiles?.rotation || p.role || 'A'
        }));
        setPasses(mappedPasses);
      }

      // 2. Cargar plantilla completa desde employee_directory
      const { data: empsData, error: empsErr } = await supabase
        .from('employee_directory')
        .select('*')
        .order('full_name');

      if (!empsErr && empsData && empsData.length > 0) {
        setEmployees(empsData as EmployeeDirectoryItem[]);
      } else {
        // Respaldo desde profiles si el directorio aún no tiene registros
        const { data: profsData } = await supabase
          .from('profiles')
          .select('*')
          .eq('is_active', true)
          .order('full_name');

        if (profsData) {
          setEmployees(
            profsData.map((pr: any) => ({
              id: pr.id,
              email: pr.email,
              payroll_number: pr.payroll_number || 'S/N',
              full_name: pr.full_name,
              role: pr.role,
              unit: pr.unit || 'M.L.E',
              department: pr.department || 'Mina',
              area: pr.area || '',
              position: pr.position || 'Operador',
              boss_name: pr.boss_name,
              rotation: pr.rotation || 'A',
              is_active: pr.is_active ?? true
            }))
          );
        }
      }
    } catch (err) {
      console.error('Error cargando datos de control de personal:', err);
      showToast('Error al conectar con la base de datos');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Generar algunos pases históricos de muestra para ver las gráficas y analítica en acción
  const handleSimulateHistoricalData = async () => {
    setRefreshing(true);
    try {
      const sampleNames = [
        { name: 'Emiliano Partida García', payroll: 'EMP006', dept: 'Recursos Humanos', pos: 'Jefe de RH', rot: 'A', dest: 'Durango', daysAgo: 2 },
        { name: 'Juan Manuel Torres', payroll: 'EMP10A1', dept: 'Mina', pos: 'Operador Scoop', rot: 'A', dest: 'Durango', daysAgo: 5 },
        { name: 'Carlos Soto Delgado', payroll: 'EMP10A2', dept: 'Planta', pos: 'Técnico de Molienda', rot: 'B', dest: 'Torreón', daysAgo: 12 },
        { name: 'Martín Rivas Hinojosa', payroll: 'EMP10A3', dept: 'Mantenimiento', pos: 'Mecánico Diesel', rot: 'C', dest: 'Gómez Palacio', daysAgo: 20 },
        { name: 'Roberto Gómez Luna', payroll: 'EMP10A4', dept: 'Seguridad', pos: 'Inspector HSE', rot: 'A', dest: 'Monclova', daysAgo: 35 },
        { name: 'Luis Fernando Morales', payroll: 'EMP10A5', dept: 'Mina', pos: 'Perforista Jumbo', rot: 'B', dest: 'Durango', daysAgo: 60 },
        { name: 'Diana Laura Castañeda', payroll: 'EMP10A6', dept: 'Geología', pos: 'Geóloga de Mina', rot: 'C', dest: 'Saltillo', daysAgo: 90 },
        { name: 'Jorge Alberto Beltrán', payroll: 'EMP10A7', dept: 'Campamento', pos: 'Supervisor Habitaciones', rot: 'A', dest: 'Torreón', daysAgo: 120 }
      ];

      const { data: authData } = await supabase.auth.getUser();
      const currentAuthId = authData?.user?.id || currentUser.id;

      for (const s of sampleNames) {
        const d = new Date();
        d.setDate(d.getDate() - s.daysAgo);
        const startStr = d.toISOString().split('T')[0];
        const retD = new Date(d);
        retD.setDate(retD.getDate() + 7);
        const retStr = retD.toISOString().split('T')[0];

        const isCompleted = s.daysAgo > 10;
        const insertPayload: any = {
          created_by: currentAuthId,
          type: 'descanso',
          status: 'aprobado',
          unit: 'M.L.E',
          department: s.dept,
          destination: s.dest,
          dropoff_location: s.dest,
          start_date: startStr,
          return_date: retStr,
          boarded_at: d.toISOString(),
          form: {
            applicant_name: s.name,
            payroll: s.payroll,
            department: s.dept,
            position: s.pos,
            rotation: s.rot,
            destination: s.dest,
            reason: 'Descanso 14x7 Programado'
          }
        };

        if (isCompleted) {
          insertPayload.returned_at = retD.toISOString();
          insertPayload.returned_notes = 'Reincorporado formalmente a labores';
        }

        await supabase.from('requests').insert(insertPayload);
      }

      showToast('✨ Datos analíticos de prueba agregados con éxito');
      await loadData();
    } catch {
      showToast('Error simulando datos históricos');
    } finally {
      setRefreshing(false);
    }
  };

  // Rango de fechas del período seleccionado
  const dateRange = useMemo(() => {
    let startStr = '';
    let endStr = '';
    let label = '';

    if (periodType === 'quincena') {
      const monthStr = (selectedMonth + 1).toString().padStart(2, '0');
      if (selectedQuincena === '1') {
        startStr = `${selectedYear}-${monthStr}-01`;
        endStr = `${selectedYear}-${monthStr}-15`;
        label = `1ª Quincena de ${monthNames[selectedMonth]} ${selectedYear} (01 al 15)`;
      } else {
        const lastDay = new Date(selectedYear, selectedMonth + 1, 0).getDate();
        startStr = `${selectedYear}-${monthStr}-16`;
        endStr = `${selectedYear}-${monthStr}-${lastDay}`;
        label = `2ª Quincena de ${monthNames[selectedMonth]} ${selectedYear} (16 al ${lastDay})`;
      }
    } else if (periodType === 'mes') {
      const monthStr = (selectedMonth + 1).toString().padStart(2, '0');
      const lastDay = new Date(selectedYear, selectedMonth + 1, 0).getDate();
      startStr = `${selectedYear}-${monthStr}-01`;
      endStr = `${selectedYear}-${monthStr}-${lastDay}`;
      label = `Mes de ${monthNames[selectedMonth]} ${selectedYear}`;
    } else if (periodType === 'semestre') {
      // Últimos 6 meses desde el mes seleccionado
      const dStart = new Date(selectedYear, selectedMonth - 5, 1);
      const dEnd = new Date(selectedYear, selectedMonth + 1, 0);
      startStr = dStart.toISOString().split('T')[0];
      endStr = dEnd.toISOString().split('T')[0];
      label = `Semestre: ${monthNames[dStart.getMonth()]} ${dStart.getFullYear()} — ${monthNames[dEnd.getMonth()]} ${dEnd.getFullYear()}`;
    } else if (periodType === 'año') {
      startStr = `${selectedYear}-01-01`;
      endStr = `${selectedYear}-12-31`;
      label = `Año Completo ${selectedYear}`;
    } else {
      // Custom
      startStr = customStartDate || todayStr;
      endStr = customEndDate || todayStr;
      label = `Período Libre: ${startStr} al ${endStr}`;
    }

    return { startStr, endStr, label };
  }, [periodType, selectedYear, selectedMonth, selectedQuincena, customStartDate, customEndDate, todayStr]);

  // Función para obtener fecha de salida de un pase
  const getPassDepartureDate = (p: RequestRecord): string => {
    if (p.start_date) return p.start_date;
    if (p.boarded_at) return p.boarded_at.slice(0, 10);
    if (p.created_at) return p.created_at.slice(0, 10);
    return todayStr;
  };

  // Pases de salida correspondientes al período seleccionado
  const passesInPeriod = useMemo(() => {
    return passes.filter(p => {
      const d = getPassDepartureDate(p);
      return d >= dateRange.startStr && d <= dateRange.endStr;
    });
  }, [passes, dateRange]);

  // Clasificación general de pases
  // 1. En descanso: Abordó (boarded_at) y NO ha registrado retorno (returned_at is null)
  const activeLeaves = useMemo(() => {
    return passes.filter(p => !!p.boarded_at && !p.returned_at);
  }, [passes]);

  // 2. Reincorporados: Ya concluyeron su descanso y regresaron
  const returnedLeaves = useMemo(() => {
    return passes.filter(p => !!p.returned_at);
  }, [passes]);

  // Conjunto de nóminas actualmente fuera en descanso
  const activeLeavePayrolls = useMemo(() => {
    const set = new Set<string>();
    activeLeaves.forEach(l => {
      if (l.applicant_payroll) set.add(l.applicant_payroll.trim().toLowerCase());
    });
    return set;
  }, [activeLeaves]);

  // 3. Personal laborando en mina (Plantilla activa menos los que están en descanso fuera)
  const workingEmployees = useMemo(() => {
    return employees.filter(emp => {
      if (!emp.is_active) return false;
      const payroll = emp.payroll_number ? emp.payroll_number.trim().toLowerCase() : '';
      return !activeLeavePayrolls.has(payroll);
    });
  }, [employees, activeLeavePayrolls]);

  // Métricas ejecutivas (KPIs)
  const metrics = useMemo(() => {
    const totalPlantilla = employees.filter(e => e.is_active).length;
    const totalEnDescanso = activeLeaves.length;
    const totalTrabajando = workingEmployees.length;

    // Retornos programados para hoy
    const retornosHoy = activeLeaves.filter(l => l.return_date === todayStr).length;

    // Retornos atrasados (fecha de retorno ya pasó y siguen fuera)
    const retornosAtrasados = activeLeaves.filter(
      l => l.return_date && l.return_date < todayStr
    ).length;

    // Salidas del período
    const totalSalidasPeriodo = passesInPeriod.length;

    // Tasa de puntualidad de retornos
    const reincorporadosPeriodo = passesInPeriod.filter(p => !!p.returned_at);
    const aTiempoPeriodo = reincorporadosPeriodo.filter(
      p => !p.return_date || !p.returned_at || p.returned_at.slice(0, 10) <= p.return_date
    );
    const tasaPuntualidad = reincorporadosPeriodo.length > 0
      ? Math.round((aTiempoPeriodo.length / reincorporadosPeriodo.length) * 100)
      : 100;

    return {
      totalPlantilla,
      totalEnDescanso,
      totalTrabajando,
      retornosHoy,
      retornosAtrasados,
      totalSalidasPeriodo,
      tasaPuntualidad
    };
  }, [employees, activeLeaves, workingEmployees, passesInPeriod, todayStr]);

  // Hook de contadores animados fluidos para las tarjetas KPI
  const animatedSalidasPeriodo = useCountUp(metrics.totalSalidasPeriodo);
  const animatedTrabajando = useCountUp(metrics.totalTrabajando);
  const animatedEnDescanso = useCountUp(metrics.totalEnDescanso);
  const animatedTasaPuntualidad = useCountUp(metrics.tasaPuntualidad);

  // ============================================================
  // DATOS PARA LA GRÁFICA DE BARRAS ("Salidas por Período")
  // ============================================================
  const barChartData = useMemo(() => {
    interface BarItem {
      key: string;
      label: string;
      subLabel: string;
      count: number;
      rolA: number;
      rolB: number;
      rolC: number;
      dateStart: string;
      dateEnd: string;
    }

    const items: BarItem[] = [];

    if (periodType === 'quincena') {
      // 15 Barras diarias
      const monthStr = (selectedMonth + 1).toString().padStart(2, '0');
      const startDay = selectedQuincena === '1' ? 1 : 16;
      const endDay = selectedQuincena === '1' ? 15 : new Date(selectedYear, selectedMonth + 1, 0).getDate();

      for (let day = startDay; day <= endDay; day++) {
        const dStr = `${selectedYear}-${monthStr}-${day.toString().padStart(2, '0')}`;
        const dayPasses = passesInPeriod.filter(p => getPassDepartureDate(p) === dStr);
        items.push({
          key: dStr,
          label: `${day.toString().padStart(2, '0')}`,
          subLabel: `${day} ${monthNames[selectedMonth].slice(0, 3)}`,
          count: dayPasses.length,
          rolA: dayPasses.filter(p => (p.role || p.form?.rotation) === 'A').length,
          rolB: dayPasses.filter(p => (p.role || p.form?.rotation) === 'B').length,
          rolC: dayPasses.filter(p => (p.role || p.form?.rotation) === 'C').length,
          dateStart: dStr,
          dateEnd: dStr
        });
      }
    } else if (periodType === 'mes') {
      // 4 Bloques semanales del mes
      const monthStr = (selectedMonth + 1).toString().padStart(2, '0');
      const lastDay = new Date(selectedYear, selectedMonth + 1, 0).getDate();

      const weeks = [
        { label: 'Sem 1', range: '01–07', start: 1, end: 7 },
        { label: 'Sem 2', range: '08–14', start: 8, end: 14 },
        { label: 'Sem 3', range: '15–21', start: 15, end: 21 },
        { label: 'Sem 4', range: `22–${lastDay}`, start: 22, end: lastDay }
      ];

      weeks.forEach((w, idx) => {
        const dStart = `${selectedYear}-${monthStr}-${w.start.toString().padStart(2, '0')}`;
        const dEnd = `${selectedYear}-${monthStr}-${w.end.toString().padStart(2, '0')}`;
        const weekPasses = passesInPeriod.filter(p => {
          const d = getPassDepartureDate(p);
          return d >= dStart && d <= dEnd;
        });

        items.push({
          key: `sem-${idx + 1}`,
          label: w.label,
          subLabel: `${w.range} ${monthNames[selectedMonth].slice(0, 3)}`,
          count: weekPasses.length,
          rolA: weekPasses.filter(p => (p.role || p.form?.rotation) === 'A').length,
          rolB: weekPasses.filter(p => (p.role || p.form?.rotation) === 'B').length,
          rolC: weekPasses.filter(p => (p.role || p.form?.rotation) === 'C').length,
          dateStart: dStart,
          dateEnd: dEnd
        });
      });
    } else if (periodType === 'semestre') {
      // 6 Barras mensuales
      for (let i = 5; i >= 0; i--) {
        const targetDate = new Date(selectedYear, selectedMonth - i, 1);
        const y = targetDate.getFullYear();
        const m = targetDate.getMonth();
        const mStr = (m + 1).toString().padStart(2, '0');
        const lastDay = new Date(y, m + 1, 0).getDate();
        const dStart = `${y}-${mStr}-01`;
        const dEnd = `${y}-${mStr}-${lastDay.toString().padStart(2, '0')}`;

        const monthPasses = passes.filter(p => {
          const d = getPassDepartureDate(p);
          return d >= dStart && d <= dEnd;
        });

        items.push({
          key: `${y}-${mStr}`,
          label: monthNames[m].slice(0, 3),
          subLabel: `${monthNames[m]} ${y}`,
          count: monthPasses.length,
          rolA: monthPasses.filter(p => (p.role || p.form?.rotation) === 'A').length,
          rolB: monthPasses.filter(p => (p.role || p.form?.rotation) === 'B').length,
          rolC: monthPasses.filter(p => (p.role || p.form?.rotation) === 'C').length,
          dateStart: dStart,
          dateEnd: dEnd
        });
      }
    } else if (periodType === 'año') {
      // 12 Barras mensuales
      for (let m = 0; m < 12; m++) {
        const mStr = (m + 1).toString().padStart(2, '0');
        const lastDay = new Date(selectedYear, m + 1, 0).getDate();
        const dStart = `${selectedYear}-${mStr}-01`;
        const dEnd = `${selectedYear}-${mStr}-${lastDay.toString().padStart(2, '0')}`;

        const monthPasses = passes.filter(p => {
          const d = getPassDepartureDate(p);
          return d >= dStart && d <= dEnd;
        });

        items.push({
          key: `${selectedYear}-${mStr}`,
          label: monthNames[m].slice(0, 3),
          subLabel: `${monthNames[m]} ${selectedYear}`,
          count: monthPasses.length,
          rolA: monthPasses.filter(p => (p.role || p.form?.rotation) === 'A').length,
          rolB: monthPasses.filter(p => (p.role || p.form?.rotation) === 'B').length,
          rolC: monthPasses.filter(p => (p.role || p.form?.rotation) === 'C').length,
          dateStart: dStart,
          dateEnd: dEnd
        });
      }
    } else {
      // Custom: si es menor a 31 días, por días; si es mayor, por semanas
      const dayPasses = passesInPeriod;
      items.push({
        key: 'custom-total',
        label: 'Período',
        subLabel: `${customStartDate} al ${customEndDate}`,
        count: dayPasses.length,
        rolA: dayPasses.filter(p => (p.role || p.form?.rotation) === 'A').length,
        rolB: dayPasses.filter(p => (p.role || p.form?.rotation) === 'B').length,
        rolC: dayPasses.filter(p => (p.role || p.form?.rotation) === 'C').length,
        dateStart: customStartDate,
        dateEnd: customEndDate
      });
    }

    const maxCount = Math.max(...items.map(it => it.count), 4);
    return { items, maxCount };
  }, [periodType, selectedYear, selectedMonth, selectedQuincena, customStartDate, customEndDate, passesInPeriod, passes]);

  // ============================================================
  // DATOS PARA LA GRÁFICA DE DONUT ("Distribución por Departamento")
  // ============================================================
  const departmentBreakdown = useMemo(() => {
    const deptCounts: Record<string, number> = {};
    passesInPeriod.forEach(p => {
      const dept = p.applicant_department || p.department || 'Mina';
      deptCounts[dept] = (deptCounts[dept] || 0) + 1;
    });

    const colors = [
      '#071754', // Navy First Majestic
      '#563098', // Corporate Purple
      '#0284c7', // Sky Blue
      '#059669', // Emerald Green
      '#d97706', // Amber
      '#e11d48', // Rose
      '#4f46e5', // Indigo
      '#64748b'  // Slate
    ];

    const total = passesInPeriod.length || 1;
    const sorted = Object.entries(deptCounts)
      .map(([name, count], index) => ({
        name,
        count,
        percentage: Math.round((count / total) * 100),
        color: colors[index % colors.length]
      }))
      .sort((a, b) => b.count - a.count);

    return sorted;
  }, [passesInPeriod]);

  // ============================================================
  // DATOS PARA DESTINOS PRINCIPALES
  // ============================================================
  const destinationBreakdown = useMemo(() => {
    const destCounts: Record<string, number> = {};
    passesInPeriod.forEach(p => {
      const dest = p.destination || p.form?.destination || 'Durango';
      destCounts[dest] = (destCounts[dest] || 0) + 1;
    });

    const total = passesInPeriod.length || 1;
    const sorted = Object.entries(destCounts)
      .map(([name, count]) => ({
        name,
        count,
        percentage: Math.round((count / total) * 100)
      }))
      .sort((a, b) => b.count - a.count);

    return sorted;
  }, [passesInPeriod]);

  // ============================================================
  // FILTRADO DE LA TABLA SEGÚN BÚSQUEDA, DEPARTAMENTO Y BARRA CLICKEADA
  // ============================================================
  const filteredPeriodPasses = useMemo(() => {
    return passesInPeriod.filter(p => {
      const matchDept = selectedDept === 'TODOS' || (p.applicant_department || p.department) === selectedDept;
      const q = searchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        (p.applicant_name && p.applicant_name.toLowerCase().includes(q)) ||
        (p.applicant_payroll && p.applicant_payroll.toLowerCase().includes(q)) ||
        (p.applicant_position && p.applicant_position.toLowerCase().includes(q));

      let matchBar = true;
      if (selectedBarFilter) {
        const barItem = barChartData.items.find(b => b.key === selectedBarFilter.key);
        if (barItem) {
          const d = getPassDepartureDate(p);
          matchBar = d >= barItem.dateStart && d <= barItem.dateEnd;
        }
      }

      return matchDept && matchQuery && matchBar;
    });
  }, [passesInPeriod, selectedDept, searchQuery, selectedBarFilter, barChartData]);

  const filteredActiveLeaves = useMemo(() => {
    return activeLeaves.filter(p => {
      const matchDept = selectedDept === 'TODOS' || (p.applicant_department || p.department) === selectedDept;
      const q = searchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        (p.applicant_name && p.applicant_name.toLowerCase().includes(q)) ||
        (p.applicant_payroll && p.applicant_payroll.toLowerCase().includes(q)) ||
        (p.applicant_position && p.applicant_position.toLowerCase().includes(q));
      return matchDept && matchQuery;
    });
  }, [activeLeaves, selectedDept, searchQuery]);

  const filteredReturnedLeaves = useMemo(() => {
    return returnedLeaves.filter(p => {
      const matchDept = selectedDept === 'TODOS' || (p.applicant_department || p.department) === selectedDept;
      const q = searchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        (p.applicant_name && p.applicant_name.toLowerCase().includes(q)) ||
        (p.applicant_payroll && p.applicant_payroll.toLowerCase().includes(q)) ||
        (p.applicant_position && p.applicant_position.toLowerCase().includes(q));
      return matchDept && matchQuery;
    });
  }, [returnedLeaves, selectedDept, searchQuery]);

  const filteredWorkingEmployees = useMemo(() => {
    return workingEmployees.filter(emp => {
      const matchDept = selectedDept === 'TODOS' || emp.department === selectedDept;
      const q = searchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        emp.full_name.toLowerCase().includes(q) ||
        emp.payroll_number.toLowerCase().includes(q) ||
        (emp.position && emp.position.toLowerCase().includes(q));
      return matchDept && matchQuery;
    });
  }, [workingEmployees, selectedDept, searchQuery]);

  // Abrir modal de reincorporación
  const openReturnModal = (pass: RequestRecord) => {
    setSelectedPassForReturn(pass);
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    const localISOTime = new Date(now.getTime() - offset).toISOString().slice(0, 16);
    setReturnDateTime(localISOTime);
    setReturnNotes('');
    setConfirmModalOpen(true);
  };

  // Guardar reincorporación
  const handleConfirmReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPassForReturn) return;

    setSubmittingReturn(true);
    try {
      const returnTimestamp = returnDateTime
        ? new Date(returnDateTime).toISOString()
        : new Date().toISOString();

      const { error } = await supabase
        .from('requests')
        .update({
          returned_at: returnTimestamp,
          returned_by: currentUser.id,
          returned_notes: returnNotes.trim() || 'Reincorporado a la unidad minera'
        })
        .eq('id', selectedPassForReturn.id);

      if (error) {
        showToast('Error al registrar regreso: ' + error.message);
      } else {
        showToast(`✅ Reincorporación registrada para ${selectedPassForReturn.applicant_name}`);
        setConfirmModalOpen(false);
        setSelectedPassForReturn(null);
        await loadData();
      }
    } catch {
      showToast('Error al conectar con el servidor');
    } finally {
      setSubmittingReturn(false);
    }
  };

  // ============================================================
  // EXPORTACIÓN OFICIAL A EXCEL CORPORATIVO (.xls FORMAL)
  // ============================================================
  const handleExportExcel = () => {
    const filename = `Reporte_Salidas_RH_${periodType}_${dateRange.startStr}_a_${dateRange.endStr}.xls`;

    // Resumen de departamentos
    const deptRowsHtml = departmentBreakdown.map(d => `
      <tr>
        <td style="border: 1px solid #cbd5e1; padding: 5px 8px; font-weight: bold; color: #071754;">${d.name}</td>
        <td style="border: 1px solid #cbd5e1; padding: 5px 8px; text-align: center; font-weight: bold;">${d.count}</td>
        <td style="border: 1px solid #cbd5e1; padding: 5px 8px; text-align: center; color: #563098; font-weight: bold;">${d.percentage}%</td>
      </tr>
    `).join('');

    // Filas detalladas de trabajadores del período
    const passengerRowsHtml = passesInPeriod.map((pass, idx) => {
      const rot = (pass.role || pass.form?.rotation || 'A').toUpperCase();
      const statusLabel = pass.returned_at
        ? '✓ REINCORPORADO'
        : pass.boarded_at
        ? 'EN DESCANSO'
        : 'APROBADO (PENDIENTE)';
      const statusBg = pass.returned_at ? '#dcfce7' : pass.boarded_at ? '#efe7ff' : '#fef3c7';
      const statusColor = pass.returned_at ? '#15803d' : pass.boarded_at ? '#563098' : '#b45309';

      return `
        <tr>
          <td style="border: 1px solid #cbd5e1; text-align: center; font-weight: bold; background-color: #f8fafc;">#${idx + 1}</td>
          <td style="border: 1px solid #cbd5e1; text-align: center; font-family: Consolas, monospace; font-weight: bold;">${pass.applicant_payroll}</td>
          <td style="border: 1px solid #cbd5e1; font-weight: bold; color: #0f172a; padding: 6px 10px;">${pass.applicant_name}</td>
          <td style="border: 1px solid #cbd5e1; padding: 6px 10px;">${pass.applicant_position}</td>
          <td style="border: 1px solid #cbd5e1; font-weight: bold; color: #071754;">${pass.applicant_department}</td>
          <td style="border: 1px solid #cbd5e1; text-align: center; font-weight: bold;">Rol ${rot}</td>
          <td style="border: 1px solid #cbd5e1; font-weight: bold; color: #0369a1;">${pass.destination}</td>
          <td style="border: 1px solid #cbd5e1;">${pass.dropoff_location}</td>
          <td style="border: 1px solid #cbd5e1; text-align: center;">${pass.start_date || '---'}</td>
          <td style="border: 1px solid #cbd5e1; text-align: center;">${pass.boarded_at ? new Date(pass.boarded_at).toLocaleString('es-MX') : 'Abordó'}</td>
          <td style="border: 1px solid #cbd5e1; text-align: center; font-weight: bold;">${pass.return_date || '---'}</td>
          <td style="border: 1px solid #cbd5e1; text-align: center;">${pass.returned_at ? new Date(pass.returned_at).toLocaleString('es-MX') : 'Pendiente'}</td>
          <td style="border: 1px solid #cbd5e1; text-align: center; background-color: ${statusBg}; color: ${statusColor}; font-weight: bold;">${statusLabel}</td>
          <td style="border: 1px solid #cbd5e1; font-size: 8.5pt; color: #64748b;">${pass.form?.reason || pass.returned_notes || ''}</td>
        </tr>
      `;
    }).join('');

    const excelHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office"
            xmlns:x="urn:schemas-microsoft-com:office:excel"
            xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
        <style>
          body { font-family: Calibri, 'Segoe UI', Arial, sans-serif; font-size: 10pt; }
          table { border-collapse: collapse; width: 100%; }
          th { background-color: #071754; color: #ffffff; padding: 8px 10px; font-size: 10.5pt; border: 1px solid #071754; }
          td { border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: middle; }
        </style>
      </head>
      <body>
        <table>
          <tr>
            <td colspan="14" style="background-color: #071754; color: #ffffff; font-size: 16pt; font-weight: bold; text-align: center; height: 38px;">
              FIRST MAJESTIC SILVER CORP. — OPERACIÓN LA ENCANTADA
            </td>
          </tr>
          <tr>
            <td colspan="14" style="background-color: #152f8a; color: #e0f2fe; font-size: 12pt; font-weight: bold; text-align: center; height: 26px;">
              SUPERVISIÓN DE RECURSOS HUMANOS — REPORTE ANALÍTICO DE SALIDAS Y DESCANSOS
            </td>
          </tr>
          <tr><td colspan="14" style="height: 10px; border: none;"></td></tr>
          <tr>
            <td colspan="2" style="background-color: #f1f5f9; font-weight: bold;">PERÍODO EVALUADO:</td>
            <td colspan="5" style="font-weight: bold; color: #071754;">${dateRange.label}</td>
            <td colspan="2" style="background-color: #f1f5f9; font-weight: bold;">FECHA DE EMISIÓN:</td>
            <td colspan="5" style="font-weight: bold;">${new Date().toLocaleDateString('es-MX', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</td>
          </tr>
          <tr>
            <td colspan="2" style="background-color: #f1f5f9; font-weight: bold;">TOTAL SALIDAS:</td>
            <td colspan="5" style="font-weight: bold; color: #563098; font-size: 12pt;">${passesInPeriod.length} colaboradores</td>
            <td colspan="2" style="background-color: #f1f5f9; font-weight: bold;">EN DESCANSO ACTUAL:</td>
            <td colspan="5" style="font-weight: bold; color: #15803d; font-size: 12pt;">${activeLeaves.length} fuera de mina</td>
          </tr>
          <tr><td colspan="14" style="height: 14px; border: none;"></td></tr>

          <!-- Tabla de Resumen por Departamento -->
          <tr>
            <th colspan="7" style="background-color: #563098; color: #fff; text-align: left;">DESGLOSE POR DEPARTAMENTO</th>
            <th colspan="7" style="background-color: #563098; color: #fff; text-align: left;">RESUMEN DE PUNTUALIDAD</th>
          </tr>
          ${deptRowsHtml}

          <tr><td colspan="14" style="height: 18px; border: none;"></td></tr>

          <!-- Detalle de Colaboradores -->
          <tr>
            <th style="width: 40px;">No.</th>
            <th style="width: 80px;">Nómina</th>
            <th style="width: 200px;">Nombre del Colaborador</th>
            <th style="width: 140px;">Puesto</th>
            <th style="width: 130px;">Departamento</th>
            <th style="width: 70px;">Rol</th>
            <th style="width: 100px;">Destino</th>
            <th style="width: 160px;">Parada / Abordaje</th>
            <th style="width: 90px;">Salida</th>
            <th style="width: 130px;">Abordaje SEPMISA</th>
            <th style="width: 90px;">Retorno Prev.</th>
            <th style="width: 130px;">Reincorporación</th>
            <th style="width: 120px;">Estatus</th>
            <th style="width: 150px;">Observaciones</th>
          </tr>
          ${passesInPeriod.length > 0 ? passengerRowsHtml : `
            <tr><td colspan="14" style="text-align: center; padding: 20px; color: #64748b;">(No se registraron salidas de personal en el período seleccionado)</td></tr>
          `}
        </table>
      </body>
      </html>
    `;

    const blob = new Blob(['\uFEFF' + excelHtml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('📥 Reporte corporativo de RH exportado a Excel (.xls)');
  };

  // Función auxiliar para badge de días restantes o retraso
  const getDaysDiffBadge = (returnDate?: string) => {
    if (!returnDate) return null;
    const target = new Date(returnDate + 'T00:00:00');
    const now = new Date(todayStr + 'T00:00:00');
    const diffMs = target.getTime() - now.getTime();
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays > 0) {
      return (
        <span className="badge" style={{ background: '#e0f2fe', color: '#0369a1', fontWeight: 700 }}>
          <Clock size={12} style={{ marginRight: 3 }} /> Faltan {diffDays} {diffDays === 1 ? 'día' : 'días'}
        </span>
      );
    } else if (diffDays === 0) {
      return (
        <span className="badge" style={{ background: '#fef3c7', color: '#b45309', fontWeight: 800 }}>
          <CalendarCheck2 size={12} style={{ marginRight: 3 }} /> Retorna hoy
        </span>
      );
    } else {
      const overdue = Math.abs(diffDays);
      return (
        <span className="badge" style={{ background: '#fee2e2', color: '#b91c1c', fontWeight: 800 }}>
          <AlertTriangle size={12} style={{ marginRight: 3 }} /> Atrasado (+{overdue} {overdue === 1 ? 'día' : 'días'})
        </span>
      );
    }
  };

  return (
    <div className="rh-dashboard-wrap">
      {/* ============================================================
          ENCABEZADO EJECUTIVO Y SELECTOR DE PERÍODO (PILL SWITCHER)
          ============================================================ */}
      <div
        className="card pad"
        style={{
          background: 'linear-gradient(135deg, #071754 0%, #0c2474 50%, #563098 100%)',
          color: '#ffffff',
          borderRadius: 22,
          padding: '24px 28px',
          boxShadow: '0 10px 30px rgba(7, 23, 84, 0.25)',
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ background: 'rgba(255,255,255,0.18)', padding: 8, borderRadius: 12, display: 'flex' }}>
                <Building2 size={24} color="#fef08a" />
              </div>
              <div>
                <span style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'rgba(255,255,255,0.7)', fontWeight: 800 }}>
                  First Majestic Silver Corp. &mdash; Operación La Encantada
                </span>
                <h1 style={{ margin: '2px 0 0', fontSize: 22, fontWeight: 900, color: '#ffffff', letterSpacing: '-0.02em' }}>
                  Control de Personal, Salidas y Métricas de Descanso
                </h1>
              </div>
            </div>
            <p style={{ margin: '8px 0 0', fontSize: 13, color: 'rgba(255,255,255,0.85)', maxWidth: 680, lineHeight: 1.5 }}>
              Monitoreo analítico de descansos 14×7, rotación de personal, retornos en pluma garita SEPMISA y reporte periódico para auditoría de Recursos Humanos.
            </p>
          </div>

          {/* Botones Rápidos de Exportación y Simulación */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => loadData(true)}
              disabled={refreshing}
              style={{ background: 'rgba(255,255,255,0.16)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.25)', fontWeight: 700 }}
              title="Recargar datos de la base de datos"
            >
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              {refreshing ? 'Actualizando...' : 'Refrescar'}
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={handleSimulateHistoricalData}
              disabled={refreshing}
              style={{ background: 'rgba(255,255,255,0.16)', color: '#fef08a', border: '1px solid rgba(254,240,138,0.4)', fontWeight: 800 }}
              title="Generar algunos colaboradores con salidas en semanas anteriores para probar las gráficas de período"
            >
              <Sparkles size={14} /> + Simular Historial
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={handleExportExcel}
              style={{ background: '#16a34a', color: '#ffffff', border: 'none', fontWeight: 800, gap: 6, boxShadow: '0 4px 14px rgba(22, 163, 74, 0.4)' }}
              title="Descargar reporte formal en Excel corporativo"
            >
              <Download size={15} /> Descargar Reporte Excel (.xls)
            </button>
          </div>
        </div>

        {/* ============================================================
            BARRA DE SELECCIÓN DE PERÍODO (ESTILO PILL SWITCHER)
            ============================================================ */}
        <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid rgba(255,255,255,0.16)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 800, color: 'rgba(255,255,255,0.85)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Clock size={13} /> Período de Análisis:
            </span>

            {/* Segmented Pills */}
            <div className="rh-period-pills-wrap">
              <button
                type="button"
                className={`rh-pill-item ${periodType === 'quincena' ? 'active' : ''}`}
                onClick={() => { setPeriodType('quincena'); setSelectedBarFilter(null); }}
              >
                <Calendar size={13} /> Quincena
              </button>
              <button
                type="button"
                className={`rh-pill-item ${periodType === 'mes' ? 'active' : ''}`}
                onClick={() => { setPeriodType('mes'); setSelectedBarFilter(null); }}
              >
                <CalendarDays size={13} /> Mes
              </button>
              <button
                type="button"
                className={`rh-pill-item ${periodType === 'semestre' ? 'active' : ''}`}
                onClick={() => { setPeriodType('semestre'); setSelectedBarFilter(null); }}
              >
                <BarChart2 size={13} /> 6 Meses
              </button>
              <button
                type="button"
                className={`rh-pill-item ${periodType === 'año' ? 'active' : ''}`}
                onClick={() => { setPeriodType('año'); setSelectedBarFilter(null); }}
              >
                <TrendingUp size={13} /> Anual
              </button>
              <button
                type="button"
                className={`rh-pill-item ${periodType === 'custom' ? 'active' : ''}`}
                onClick={() => { setPeriodType('custom'); setSelectedBarFilter(null); }}
              >
                <SlidersHorizontal size={13} /> Rango Libre
              </button>
            </div>
          </div>

          {/* Selectores específicos según el tipo de período */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {periodType === 'quincena' && (
              <>
                <select
                  value={selectedQuincena}
                  onChange={e => { setSelectedQuincena(e.target.value as '1' | '2'); setSelectedBarFilter(null); }}
                  style={{ background: '#ffffff', color: '#071754', fontWeight: 800, border: 'none', borderRadius: 10, padding: '6px 12px', fontSize: 12.5 }}
                >
                  <option value="1">1ª Quincena (01–15)</option>
                  <option value="2">2ª Quincena (16–Fin)</option>
                </select>

                <select
                  value={selectedMonth}
                  onChange={e => { setSelectedMonth(Number(e.target.value)); setSelectedBarFilter(null); }}
                  style={{ background: '#ffffff', color: '#071754', fontWeight: 800, border: 'none', borderRadius: 10, padding: '6px 12px', fontSize: 12.5 }}
                >
                  {monthNames.map((m, idx) => (
                    <option key={m} value={idx}>{m}</option>
                  ))}
                </select>

                <select
                  value={selectedYear}
                  onChange={e => { setSelectedYear(Number(e.target.value)); setSelectedBarFilter(null); }}
                  style={{ background: '#ffffff', color: '#071754', fontWeight: 800, border: 'none', borderRadius: 10, padding: '6px 12px', fontSize: 12.5 }}
                >
                  <option value={2026}>2026</option>
                  <option value={2025}>2025</option>
                </select>
              </>
            )}

            {periodType === 'mes' && (
              <>
                <select
                  value={selectedMonth}
                  onChange={e => { setSelectedMonth(Number(e.target.value)); setSelectedBarFilter(null); }}
                  style={{ background: '#ffffff', color: '#071754', fontWeight: 800, border: 'none', borderRadius: 10, padding: '6px 12px', fontSize: 12.5 }}
                >
                  {monthNames.map((m, idx) => (
                    <option key={m} value={idx}>{m}</option>
                  ))}
                </select>

                <select
                  value={selectedYear}
                  onChange={e => { setSelectedYear(Number(e.target.value)); setSelectedBarFilter(null); }}
                  style={{ background: '#ffffff', color: '#071754', fontWeight: 800, border: 'none', borderRadius: 10, padding: '6px 12px', fontSize: 12.5 }}
                >
                  <option value={2026}>2026</option>
                  <option value={2025}>2025</option>
                </select>
              </>
            )}

            {periodType === 'año' && (
              <select
                value={selectedYear}
                onChange={e => { setSelectedYear(Number(e.target.value)); setSelectedBarFilter(null); }}
                style={{ background: '#ffffff', color: '#071754', fontWeight: 800, border: 'none', borderRadius: 10, padding: '6px 14px', fontSize: 12.5 }}
              >
                <option value={2026}>Año 2026</option>
                <option value={2025}>Año 2025</option>
              </select>
            )}

            {periodType === 'custom' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={e => { setCustomStartDate(e.target.value); setSelectedBarFilter(null); }}
                  style={{ background: '#ffffff', color: '#071754', fontWeight: 700, border: 'none', borderRadius: 8, padding: '5px 10px', fontSize: 12 }}
                />
                <span style={{ color: '#fff', fontSize: 12 }}>al</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={e => { setCustomEndDate(e.target.value); setSelectedBarFilter(null); }}
                  style={{ background: '#ffffff', color: '#071754', fontWeight: 700, border: 'none', borderRadius: 8, padding: '5px 10px', fontSize: 12 }}
                />
              </div>
            )}

            <div style={{ background: 'rgba(255,255,255,0.18)', padding: '5px 12px', borderRadius: 8, fontSize: 12, fontWeight: 700, color: '#fef08a', display: 'inline-flex', alignItems: 'center' }}>
              <MapPin size={12} style={{ marginRight: 5 }} /> {dateRange.label}
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================
          TARJETAS KPI EJECUTIVAS CON CONTADORES ANIMADOS
          ============================================================ */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
        {/* KPI 1: Total Salidas en el Período */}
        <div className="rh-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Salidas en el Período
              </span>
              <div style={{ fontSize: 32, fontWeight: 900, color: '#071754', margin: '4px 0 2px', letterSpacing: '-0.03em' }}>
                {animatedSalidasPeriodo}
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#e0f2fe', color: '#0369a1', padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 800 }}>
                <ArrowUpRight size={13} />
                <span>{periodType.toUpperCase()} ({dateRange.startStr} a {dateRange.endStr})</span>
              </div>
            </div>
            <div style={{ background: '#efe7ff', color: '#563098', padding: 12, borderRadius: 14 }}>
              <LogOut size={24} />
            </div>
          </div>
          <div style={{ marginTop: 12, fontSize: 11.5, color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: 8 }}>
            Colaboradores con pase de salida autorizado en este rango.
          </div>
        </div>

        {/* KPI 2: En Mina (Laborando) */}
        <div className="rh-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                En Mina (Laborando)
              </span>
              <div style={{ fontSize: 32, fontWeight: 900, color: '#15803d', margin: '4px 0 2px', letterSpacing: '-0.03em' }}>
                {animatedTrabajando}
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#dcfce7', color: '#166534', padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 800 }}>
                <span>● {metrics.totalPlantilla > 0 ? Math.round((metrics.totalTrabajando / metrics.totalPlantilla) * 100) : 100}% de la plantilla</span>
              </div>
            </div>
            <div style={{ background: '#dcfce7', color: '#15803d', padding: 12, borderRadius: 14 }}>
              <Briefcase size={24} />
            </div>
          </div>
          <div style={{ marginTop: 12, fontSize: 11.5, color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: 8 }}>
            Total de {metrics.totalPlantilla} trabajadores activos en plantilla.
          </div>
        </div>

        {/* KPI 3: Fuera de Descanso */}
        <div className="rh-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Fuera de Descanso
              </span>
              <div style={{ fontSize: 32, fontWeight: 900, color: '#563098', margin: '4px 0 2px', letterSpacing: '-0.03em' }}>
                {animatedEnDescanso}
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#efe7ff', color: '#563098', padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 800 }}>
                <Bus size={13} />
                <span>Abordaje SEPMISA confirmado</span>
              </div>
            </div>
            <div style={{ background: '#efe7ff', color: '#563098', padding: 12, borderRadius: 14 }}>
              <Users size={24} />
            </div>
          </div>
          <div style={{ marginTop: 12, fontSize: 11.5, color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: 8 }}>
            Colaboradores actualmente disfrutando su descanso 14×7 o vacaciones.
          </div>
        </div>

        {/* KPI 4: Tasa de Retorno y Puntualidad */}
        <div className="rh-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Cumplimiento de Retorno
              </span>
              <div style={{ fontSize: 32, fontWeight: 900, color: metrics.retornosAtrasados > 0 ? '#b91c1c' : '#0369a1', margin: '4px 0 2px', letterSpacing: '-0.03em' }}>
                {animatedTasaPuntualidad}%
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: metrics.retornosAtrasados > 0 ? '#fee2e2' : '#fef3c7', color: metrics.retornosAtrasados > 0 ? '#b91c1c' : '#b45309', padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 800 }}>
                {metrics.retornosAtrasados > 0 ? (
                  <>
                    <AlertTriangle size={13} />
                    <span>{metrics.retornosAtrasados} con retraso</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={13} />
                    <span>{metrics.retornosHoy} retornan hoy</span>
                  </>
                )}
              </div>
            </div>
            <div style={{ background: metrics.retornosAtrasados > 0 ? '#fee2e2' : '#fef3c7', color: metrics.retornosAtrasados > 0 ? '#b91c1c' : '#b45309', padding: 12, borderRadius: 14 }}>
              <TrendingUp size={24} />
            </div>
          </div>
          <div style={{ marginTop: 12, fontSize: 11.5, color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: 8 }}>
            Tasa de reincorporación a tiempo a la operación minera.
          </div>
        </div>
      </div>

      {/* ============================================================
          SECCIÓN DE GRÁFICAS INTERACTIVAS (ESTILO ADMIN DASHBOARD V2)
          ============================================================ */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 16 }}>
        {/* GRÁFICA 1: BARRAS - FLUJO DE SALIDAS EN EL TIEMPO */}
        <div className="rh-chart-card" style={{ position: 'relative' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <BarChart3 size={18} color="#071754" />
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#071754' }}>
                  Flujo de Salidas de Mina
                </h3>
              </div>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                Colaboradores que salieron por fecha ({dateRange.label})
              </p>
            </div>

            {selectedBarFilter && (
              <button
                type="button"
                onClick={() => setSelectedBarFilter(null)}
                style={{
                  background: '#efe7ff',
                  color: '#563098',
                  border: '1px solid #d8b4fe',
                  borderRadius: 8,
                  padding: '3px 8px',
                  fontSize: 11,
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  cursor: 'pointer'
                }}
                title="Quitar filtro de barra"
              >
                <span>Filtro: {selectedBarFilter.label}</span>
                <X size={12} />
              </button>
            )}
          </div>

          {/* Gráfica de Barras SVG con Gradientes Institucionales */}
          <div style={{ height: 180, width: '100%', position: 'relative' }}>
            <svg viewBox="0 0 600 180" style={{ width: '100%', height: '100%', overflow: 'visible' }}>
              <defs>
                <linearGradient id="fmBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#563098" />
                  <stop offset="100%" stopColor="#071754" />
                </linearGradient>
                <linearGradient id="fmBarGradActive" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#15803d" />
                  <stop offset="100%" stopColor="#166534" />
                </linearGradient>
              </defs>

              {/* Líneas guía de fondo */}
              <line x1="30" y1="30" x2="590" y2="30" stroke="#f1f5f9" strokeWidth="1" strokeDasharray="3 3" />
              <line x1="30" y1="80" x2="590" y2="80" stroke="#f1f5f9" strokeWidth="1" strokeDasharray="3 3" />
              <line x1="30" y1="130" x2="590" y2="130" stroke="#f1f5f9" strokeWidth="1" strokeDasharray="3 3" />
              <line x1="30" y1="155" x2="590" y2="155" stroke="#cbd5e1" strokeWidth="1.5" />

              {/* Etiquetas del eje Y */}
              <text x="22" y="34" textAnchor="end" fontSize="9" fill="#94a3b8" fontWeight="700">{barChartData.maxCount}</text>
              <text x="22" y="84" textAnchor="end" fontSize="9" fill="#94a3b8" fontWeight="700">{Math.round(barChartData.maxCount / 2)}</text>
              <text x="22" y="156" textAnchor="end" fontSize="9" fill="#94a3b8" fontWeight="700">0</text>

              {/* Barras dinámicas */}
              {barChartData.items.map((bar, idx) => {
                const totalBars = barChartData.items.length;
                const slotWidth = (560) / totalBars;
                const barWidth = Math.max(Math.min(slotWidth * 0.65, 34), 10);
                const x = 35 + idx * slotWidth + (slotWidth - barWidth) / 2;

                const maxBarHeight = 120;
                const barHeight = barChartData.maxCount > 0
                  ? Math.max((bar.count / barChartData.maxCount) * maxBarHeight, bar.count > 0 ? 6 : 0)
                  : 0;
                const y = 155 - barHeight;

                const isSelected = selectedBarFilter?.key === bar.key;
                const isHovered = hoveredBarIndex === idx;

                return (
                  <g
                    key={bar.key}
                    className="rh-bar-animated"
                    onClick={() => {
                      if (selectedBarFilter?.key === bar.key) setSelectedBarFilter(null);
                      else setSelectedBarFilter({ key: bar.key, label: bar.subLabel });
                    }}
                    onMouseEnter={() => setHoveredBarIndex(idx)}
                    onMouseLeave={() => setHoveredBarIndex(null)}
                    style={{ cursor: 'pointer' }}
                  >
                    {/* Barra de fondo / ranura gris */}
                    <rect
                      x={x}
                      y={35}
                      width={barWidth}
                      height={120}
                      rx={barWidth / 3}
                      fill="#f8fafc"
                    />

                    {/* Barra con valor */}
                    {bar.count > 0 && (
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={barHeight}
                        rx={Math.min(barWidth / 3, 5)}
                        fill={isSelected ? 'url(#fmBarGradActive)' : 'url(#fmBarGrad)'}
                        filter={isHovered ? 'drop-shadow(0 4px 8px rgba(7,23,84,0.3))' : 'none'}
                      />
                    )}

                    {/* Texto en la barra si hay espacio */}
                    {bar.count > 0 && barHeight > 16 && (
                      <text
                        x={x + barWidth / 2}
                        y={y - 4}
                        textAnchor="middle"
                        fontSize="9"
                        fill="#071754"
                        fontWeight="800"
                      >
                        {bar.count}
                      </text>
                    )}

                    {/* Etiqueta del Eje X */}
                    <text
                      x={x + barWidth / 2}
                      y={170}
                      textAnchor="middle"
                      fontSize={totalBars > 12 ? '8' : '10'}
                      fill={isSelected ? '#15803d' : '#64748b'}
                      fontWeight={isSelected ? '900' : '700'}
                    >
                      {bar.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Tooltip flotante al pasar el mouse o dedo */}
            {hoveredBarIndex !== null && barChartData.items[hoveredBarIndex] && (
              <div
                className="rh-chart-tooltip-box"
                style={{
                  left: `${((hoveredBarIndex + 0.5) / barChartData.items.length) * 100}%`,
                  top: '25%'
                }}
              >
                <div style={{ fontWeight: 800, fontSize: 12, color: '#fef08a', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Calendar size={12} /> {barChartData.items[hoveredBarIndex].subLabel}
                </div>
                <div style={{ marginTop: 2, fontSize: 11 }}>
                  <strong>{barChartData.items[hoveredBarIndex].count}</strong> colaboradores salieron
                </div>
                <div style={{ marginTop: 3, fontSize: 9.5, opacity: 0.85 }}>
                  Rol A: {barChartData.items[hoveredBarIndex].rolA} &nbsp;|&nbsp; Rol B: {barChartData.items[hoveredBarIndex].rolB} &nbsp;|&nbsp; Rol C: {barChartData.items[hoveredBarIndex].rolC}
                </div>
                <div style={{ marginTop: 4, fontSize: 9, color: '#93c5fd' }}>
                  (Haz clic para filtrar la lista abajo)
                </div>
              </div>
            )}
          </div>
          <div style={{ marginTop: 6, textAlign: 'center', fontSize: 11, color: '#94a3b8', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
            <Info size={12} style={{ color: '#0c2474' }} /> Selecciona o haz clic sobre cualquier barra para filtrar la tabla inferior a esa fecha
          </div>
        </div>

        {/* GRÁFICA 2: DONUT / RADIAL - DISTRIBUCIÓN POR DEPARTAMENTO */}
        <div className="rh-chart-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <PieChart size={18} color="#563098" />
            <div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#071754' }}>
                Salidas por Departamento
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                Distribución de descansos en {dateRange.label}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', flexWrap: 'wrap', gap: 14 }}>
            {/* Gráfica Circular Donut SVG */}
            <div style={{ width: 140, height: 140, position: 'relative' }}>
              <svg viewBox="0 0 200 200" style={{ transform: 'rotate(-90deg)', width: '100%', height: '100%' }}>
                <circle cx="100" cy="100" r="70" fill="transparent" stroke="#f1f5f9" strokeWidth="22" />
                {(() => {
                  let accumulatedPercent = 0;
                  const circumference = 2 * Math.PI * 70; // ~439.82

                  return departmentBreakdown.map(dept => {
                    const strokeDash = (dept.percentage / 100) * circumference;
                    const strokeOffset = -((accumulatedPercent / 100) * circumference);
                    accumulatedPercent += dept.percentage;

                    return (
                      <circle
                        key={dept.name}
                        className="rh-donut-circle"
                        cx="100"
                        cy="100"
                        r="70"
                        fill="transparent"
                        stroke={dept.color}
                        strokeWidth="22"
                        strokeDasharray={`${strokeDash} ${circumference}`}
                        strokeDashoffset={strokeOffset}
                      />
                    );
                  });
                })()}
              </svg>
              {/* Texto Central */}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  pointerEvents: 'none'
                }}
              >
                <span style={{ fontSize: 24, fontWeight: 900, color: '#071754', lineHeight: 1 }}>
                  {passesInPeriod.length}
                </span>
                <span style={{ fontSize: 9.5, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', marginTop: 2 }}>
                  SALIDAS
                </span>
              </div>
            </div>

            {/* Lista y Leyenda de Departamentos */}
            <div style={{ flex: '1 1 180px', display: 'grid', gap: 6 }}>
              {departmentBreakdown.slice(0, 5).map(dept => (
                <div key={dept.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: dept.color, display: 'inline-block' }} />
                    <span style={{ fontWeight: 600, color: '#334155' }}>{dept.name}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <strong style={{ color: '#071754' }}>{dept.count}</strong>
                    <span style={{ fontSize: 11, color: '#64748b', minWidth: 32, textAlign: 'right' }}>{dept.percentage}%</span>
                  </div>
                </div>
              ))}
              {departmentBreakdown.length === 0 && (
                <div style={{ fontSize: 12, color: '#94a3b8', fontStyle: 'italic' }}>
                  Sin salidas en este período
                </div>
              )}
            </div>
          </div>

          {/* Destinos Principales de Traslado */}
          <div style={{ marginTop: 14, paddingTop: 10, borderTop: '1px solid #f1f5f9' }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: 5 }}>
              <Navigation size={12} color="#0c2474" /> Principales Destinos de Traslado:
            </span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
              {destinationBreakdown.slice(0, 4).map(dest => (
                <span
                  key={dest.name}
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: 8,
                    padding: '3px 8px',
                    fontSize: 11,
                    color: '#071754',
                    fontWeight: 700
                  }}
                >
                  {dest.name}: <strong>{dest.count}</strong> ({dest.percentage}%)
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================
          BARRA DE BÚSQUEDA Y FILTRO DE DEPARTAMENTO
          ============================================================ */}
      <div className="card pad" style={{ padding: '14px 18px' }}>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', flex: '1 1 360px' }}>
            {/* Buscador de texto */}
            <div style={{ position: 'relative', flex: '1 1 240px' }}>
              <Search
                size={16}
                style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }}
              />
              <input
                type="text"
                className="input"
                placeholder="Buscar por colaborador, nómina, puesto..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{ paddingLeft: 36, height: 40, fontSize: 13 }}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  style={{
                    position: 'absolute',
                    right: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--muted)'
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Selector de Departamento */}
            <div style={{ minWidth: 200 }}>
              <select
                className="select"
                value={selectedDept}
                onChange={e => setSelectedDept(e.target.value)}
                style={{ height: 40, fontSize: 13 }}
              >
                <option value="TODOS">Todos los departamentos ({employees.length})</option>
                {DEPARTMENTS.map(d => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {selectedBarFilter && (
              <span style={{ fontSize: 12, color: '#15803d', fontWeight: 800 }}>
                Filtrado por: {selectedBarFilter.label}
              </span>
            )}
            <div style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 600 }}>
              Plantilla Total: <strong>{metrics.totalPlantilla} colaboradores</strong>
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================
          PESTAÑAS PRINCIPALES DE VISUALIZACIÓN
          ============================================================ */}
      <div style={{ display: 'flex', gap: 8, borderBottom: '2px solid rgba(232, 225, 240, 0.9)', paddingBottom: 2, overflowX: 'auto' }}>
        <button
          className={`btn ${activeTab === 'periodo' ? 'primary' : 'ghost'}`}
          onClick={() => setActiveTab('periodo')}
          style={{
            borderRadius: '12px 12px 0 0',
            borderBottom: activeTab === 'periodo' ? '3px solid #071754' : 'none',
            background: activeTab === 'periodo' ? '#071754' : undefined,
            color: activeTab === 'periodo' ? '#fff' : undefined,
            fontWeight: 800,
            gap: 8,
            whiteSpace: 'nowrap'
          }}
        >
          <Calendar size={17} />
          <span>Salidas del Período ({dateRange.label.slice(0, 20)}...)</span>
          <span
            style={{
              padding: '2px 8px',
              borderRadius: 999,
              background: activeTab === 'periodo' ? 'rgba(255,255,255,0.25)' : '#e0f2fe',
              color: activeTab === 'periodo' ? '#fff' : '#0369a1',
              fontSize: 11
            }}
          >
            {filteredPeriodPasses.length}
          </span>
        </button>

        <button
          className={`btn ${activeTab === 'descanso' ? 'primary' : 'ghost'}`}
          onClick={() => setActiveTab('descanso')}
          style={{
            borderRadius: '12px 12px 0 0',
            borderBottom: activeTab === 'descanso' ? '3px solid #563098' : 'none',
            background: activeTab === 'descanso' ? '#563098' : undefined,
            color: activeTab === 'descanso' ? '#fff' : undefined,
            fontWeight: 800,
            gap: 8,
            whiteSpace: 'nowrap'
          }}
        >
          <Bus size={17} />
          <span>En Descanso Fuera de Mina</span>
          <span
            style={{
              padding: '2px 8px',
              borderRadius: 999,
              background: activeTab === 'descanso' ? 'rgba(255,255,255,0.25)' : 'var(--purple-100)',
              color: activeTab === 'descanso' ? '#fff' : 'var(--purple-700)',
              fontSize: 11
            }}
          >
            {filteredActiveLeaves.length}
          </span>
        </button>

        <button
          className={`btn ${activeTab === 'reincorporados' ? 'primary' : 'ghost'}`}
          onClick={() => setActiveTab('reincorporados')}
          style={{
            borderRadius: '12px 12px 0 0',
            borderBottom: activeTab === 'reincorporados' ? '3px solid #15803d' : 'none',
            background: activeTab === 'reincorporados' ? '#15803d' : undefined,
            color: activeTab === 'reincorporados' ? '#fff' : undefined,
            fontWeight: 800,
            gap: 8,
            whiteSpace: 'nowrap'
          }}
        >
          <CheckCircle2 size={17} />
          <span>Historial de Reincorporados</span>
          <span
            style={{
              padding: '2px 8px',
              borderRadius: 999,
              background: activeTab === 'reincorporados' ? 'rgba(255,255,255,0.25)' : '#e5e7eb',
              color: activeTab === 'reincorporados' ? '#fff' : '#4b5563',
              fontSize: 11
            }}
          >
            {filteredReturnedLeaves.length}
          </span>
        </button>

        <button
          className={`btn ${activeTab === 'trabajando' ? 'primary' : 'ghost'}`}
          onClick={() => setActiveTab('trabajando')}
          style={{
            borderRadius: '12px 12px 0 0',
            borderBottom: activeTab === 'trabajando' ? '3px solid #071754' : 'none',
            fontWeight: 800,
            gap: 8,
            whiteSpace: 'nowrap'
          }}
        >
          <Briefcase size={17} />
          <span>Personal Laborando en Mina</span>
          <span
            style={{
              padding: '2px 8px',
              borderRadius: 999,
              background: activeTab === 'trabajando' ? 'rgba(255,255,255,0.25)' : '#dcfce7',
              color: activeTab === 'trabajando' ? '#fff' : '#15803d',
              fontSize: 11
            }}
          >
            {filteredWorkingEmployees.length}
          </span>
        </button>
      </div>

      {/* ============================================================
          TAB 1: SALIDAS DEL PERÍODO SELECCIONADO (VISTA ANALÍTICA)
          ============================================================ */}
      {activeTab === 'periodo' && (
        <div className="card table-card rh-tab-content-animated">
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 16, color: 'var(--navy-950)' }}>
                Colaboradores con Salida en el Período: {dateRange.label}
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                Personal que inició su periodo de descanso entre el {dateRange.startStr} y el {dateRange.endStr}.
              </p>
            </div>
            <span className="badge" style={{ background: '#e0f2fe', color: '#0369a1', fontWeight: 800 }}>
              {filteredPeriodPasses.length} {filteredPeriodPasses.length === 1 ? 'colaborador' : 'colaboradores'}
            </span>
          </div>

          {filteredPeriodPasses.length === 0 ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
              <Calendar size={42} style={{ opacity: 0.4, margin: '0 auto 12px' }} />
              <h4 style={{ margin: '0 0 6px', color: 'var(--navy-950)' }}>No se encontraron salidas para este período</h4>
              <p style={{ margin: '0 0 16px', fontSize: 13 }}>
                Intenta cambiar el rango de fecha arriba o haz clic en "+ Simular Historial" para generar registros de prueba.
              </p>
              <button
                type="button"
                className="btn primary btn-sm"
                onClick={handleSimulateHistoricalData}
                style={{ background: '#071754', borderColor: '#071754' }}
              >
                <Sparkles size={14} /> + Simular Historial de Salidas
              </button>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table">
                <thead>
                  <tr>
                    <th>Colaborador</th>
                    <th>Departamento y Rol</th>
                    <th>Fecha Salida / Abordaje</th>
                    <th>Destino y Parada</th>
                    <th>Fecha Prevista Retorno</th>
                    <th>Estatus Actual</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPeriodPasses.map(pass => {
                    const departureDate = getPassDepartureDate(pass);
                    const isBoarded = !!pass.boarded_at;
                    const isReturned = !!pass.returned_at;

                    return (
                      <tr key={pass.id}>
                        <td>
                          <div className="person-cell">
                            <div className="avatar">
                              {pass.applicant_name ? pass.applicant_name.charAt(0).toUpperCase() : 'C'}
                            </div>
                            <div>
                              <strong className="person-name">{pass.applicant_name}</strong>
                              <span className="person-meta">
                                Nómina: <strong>{pass.applicant_payroll}</strong> · {pass.applicant_position}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td>
                          <div>
                            <strong>{pass.applicant_department || pass.department}</strong>
                            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                              Rol: {pass.role || pass.form?.rotation || 'A'}
                            </div>
                          </div>
                        </td>

                        <td>
                          <div>
                            <strong style={{ color: '#071754', fontSize: 13 }}>{departureDate}</strong>
                            <div style={{ fontSize: 11, color: isBoarded ? '#15803d' : '#b45309', fontWeight: 700 }}>
                              {isBoarded ? '✓ Abordaje SEPMISA confirmado' : 'Pendiente de abordar'}
                            </div>
                          </div>
                        </td>

                        <td>
                          <div>
                            <strong style={{ color: '#0369a1', display: 'flex', alignItems: 'center', gap: 4 }}>
                              <MapPin size={12} /> {pass.destination}
                            </strong>
                            <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                              {pass.dropoff_location}
                            </div>
                          </div>
                        </td>

                        <td>
                          <div>
                            <strong style={{ fontSize: 13 }}>{pass.return_date || 'Por confirmar'}</strong>
                            <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                              {pass.days ? `${pass.days} días totales` : 'Descanso 14×7'}
                            </div>
                          </div>
                        </td>

                        <td>
                          {isReturned ? (
                            <span className="badge" style={{ background: '#dcfce7', color: '#15803d', fontWeight: 800 }}>
                              <CheckCircle2 size={12} style={{ marginRight: 3 }} /> Reincorporado
                            </span>
                          ) : isBoarded ? (
                            <span className="badge" style={{ background: '#efe7ff', color: '#563098', fontWeight: 800 }}>
                              <Bus size={12} style={{ marginRight: 3 }} /> En descanso
                            </span>
                          ) : (
                            <span className="badge" style={{ background: '#fef3c7', color: '#b45309', fontWeight: 800 }}>
                              <Clock size={12} style={{ marginRight: 3 }} /> Programado
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          TAB 2: EN DESCANSO FUERA DE MINA
          ============================================================ */}
      {activeTab === 'descanso' && (
        <div className="card table-card rh-tab-content-animated">
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 16, color: 'var(--navy-950)' }}>
                Trabajadores en Descanso (Con Salida Registrada por SEPMISA)
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                Personal con pase de salida autorizado que abordó el transporte y aún no registra regreso a la mina.
              </p>
            </div>
            <span className="badge" style={{ background: '#efe7ff', color: '#563098', fontWeight: 800 }}>
              {filteredActiveLeaves.length} {filteredActiveLeaves.length === 1 ? 'colaborador' : 'colaboradores'}
            </span>
          </div>

          {filteredActiveLeaves.length === 0 ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
              <Bus size={42} style={{ opacity: 0.4, margin: '0 auto 12px' }} />
              <h4 style={{ margin: '0 0 6px', color: 'var(--navy-950)' }}>No hay personal en descanso actualmente</h4>
              <p style={{ margin: 0, fontSize: 13 }}>
                Todos los trabajadores con pases autorizados se encuentran laborando o no han abordado el camión.
              </p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table">
                <thead>
                  <tr>
                    <th>Colaborador</th>
                    <th>Departamento y Turno</th>
                    <th>Salida y Abordaje SEPMISA</th>
                    <th>Fecha Prevista de Retorno</th>
                    <th>Estatus de Retorno</th>
                    <th style={{ textAlign: 'right' }}>Acción de RH</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredActiveLeaves.map(pass => {
                    const boardedTimeStr = pass.boarded_at
                      ? new Date(pass.boarded_at).toLocaleString('es-MX', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                      : 'Abordó';

                    return (
                      <tr key={pass.id}>
                        <td>
                          <div className="person-cell">
                            <div className="avatar">
                              {pass.applicant_name ? pass.applicant_name.charAt(0).toUpperCase() : 'C'}
                            </div>
                            <div>
                              <strong className="person-name">{pass.applicant_name}</strong>
                              <span className="person-meta">
                                Nómina: <strong>{pass.applicant_payroll}</strong> · {pass.applicant_position}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td>
                          <div>
                            <strong>{pass.applicant_department || pass.department}</strong>
                            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                              Rol: {pass.form?.rotation || 'A'} · {pass.unit || 'M.L.E'}
                            </div>
                          </div>
                        </td>

                        <td>
                          <div>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 700, color: '#563098' }}>
                              <Bus size={13} /> {boardedTimeStr}
                            </span>
                            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                              Pase: {pass.start_date} al {pass.return_date}
                            </div>
                          </div>
                        </td>

                        <td>
                          <div>
                            <strong style={{ fontSize: 14 }}>{pass.return_date || 'No especificada'}</strong>
                            <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                              {pass.days ? `${pass.days} días totales` : 'Turno completo'}
                            </div>
                          </div>
                        </td>

                        <td>
                          {getDaysDiffBadge(pass.return_date)}
                        </td>

                        <td style={{ textAlign: 'right' }}>
                          <button
                            className="btn primary btn-sm"
                            onClick={() => openReturnModal(pass)}
                            style={{ gap: 6, background: '#127407', borderColor: '#127407', whiteSpace: 'nowrap' }}
                          >
                            <UserCheck size={15} /> Confirmar Regreso
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          TAB 3: HISTORIAL DE REINCORPORADOS
          ============================================================ */}
      {activeTab === 'reincorporados' && (
        <div className="card table-card rh-tab-content-animated">
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 16, color: 'var(--navy-950)' }}>
                Historial de Personal Reincorporado
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                Registro de colaboradores que concluyeron su periodo de descanso y están de vuelta en la operación.
              </p>
            </div>
            <span className="badge" style={{ background: '#e7fbe3', color: '#18830c', fontWeight: 800 }}>
              {filteredReturnedLeaves.length} registros
            </span>
          </div>

          {filteredReturnedLeaves.length === 0 ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
              <CheckCircle2 size={42} style={{ opacity: 0.4, margin: '0 auto 12px' }} />
              <h4 style={{ margin: '0 0 6px', color: 'var(--navy-950)' }}>No hay retornos registrados aún</h4>
              <p style={{ margin: 0, fontSize: 13 }}>
                Cuando confirmes la reincorporación de los trabajadores en descanso, aparecerán aquí con su fecha real de regreso.
              </p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table">
                <thead>
                  <tr>
                    <th>Colaborador</th>
                    <th>Departamento</th>
                    <th>Periodo de Descanso</th>
                    <th>Reincorporación Oficial</th>
                    <th>Cumplimiento</th>
                    <th>Observaciones de Retorno</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReturnedLeaves.map(pass => {
                    const returnedDateStr = pass.returned_at
                      ? new Date(pass.returned_at).toLocaleString('es-MX', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                      : 'Fecha no registrada';

                    const isDelayed =
                      pass.return_date &&
                      pass.returned_at &&
                      new Date(pass.returned_at).toISOString().split('T')[0] > pass.return_date;

                    return (
                      <tr key={pass.id}>
                        <td>
                          <div className="person-cell">
                            <div className="avatar" style={{ background: '#e7fbe3', color: '#18830c' }}>
                              {pass.applicant_name ? pass.applicant_name.charAt(0).toUpperCase() : 'C'}
                            </div>
                            <div>
                              <strong className="person-name">{pass.applicant_name}</strong>
                              <span className="person-meta">
                                Nómina: <strong>{pass.applicant_payroll}</strong> · {pass.applicant_position}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td>
                          <div>
                            <strong>{pass.applicant_department || pass.department}</strong>
                            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                              Rol: {pass.form?.rotation || 'A'}
                            </div>
                          </div>
                        </td>

                        <td>
                          <div>
                            <strong>{pass.start_date}</strong> al <strong>{pass.return_date}</strong>
                            <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                              {pass.days ? `${pass.days} días solicitados` : 'Descanso'}
                            </div>
                          </div>
                        </td>

                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#18830c' }}>
                            <CheckCircle2 size={15} />
                            <span>{returnedDateStr}</span>
                          </div>
                        </td>

                        <td>
                          {isDelayed ? (
                            <span className="badge" style={{ background: '#fee2e2', color: '#b91c1c' }}>
                              <AlertTriangle size={11} style={{ marginRight: 3 }} /> Reincorporación con retraso
                            </span>
                          ) : (
                            <span className="badge" style={{ background: '#e7fbe3', color: '#18830c' }}>
                              <CheckCircle2 size={11} style={{ marginRight: 3 }} /> A tiempo
                            </span>
                          )}
                        </td>

                        <td>
                          <span style={{ fontSize: 12, color: pass.returned_notes ? 'var(--navy-950)' : 'var(--muted)' }}>
                            {pass.returned_notes || 'Reincorporado sin novedades'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          TAB 4: PERSONAL LABORANDO EN MINA
          ============================================================ */}
      {activeTab === 'trabajando' && (
        <div className="card table-card rh-tab-content-animated">
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 16, color: 'var(--navy-950)' }}>
                Personal Presente en la Unidad Minera (Laborando)
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                Colaboradores activos en plantilla que se encuentran en turno dentro de las instalaciones de La Encantada.
              </p>
            </div>
            <span className="badge" style={{ background: '#e7fbe3', color: '#18830c', fontWeight: 800 }}>
              {filteredWorkingEmployees.length} en mina
            </span>
          </div>

          {filteredWorkingEmployees.length === 0 ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
              <Users size={42} style={{ opacity: 0.4, margin: '0 auto 12px' }} />
              <h4 style={{ margin: '0 0 6px', color: 'var(--navy-950)' }}>No se encontraron colaboradores</h4>
              <p style={{ margin: 0, fontSize: 13 }}>
                Verifica el filtro de departamento o el texto de búsqueda.
              </p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table">
                <thead>
                  <tr>
                    <th>Colaborador</th>
                    <th>Nómina</th>
                    <th>Departamento y Área</th>
                    <th>Puesto Oficial</th>
                    <th>Rol de Turno</th>
                    <th>Estatus Operativo</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredWorkingEmployees.map(emp => (
                    <tr key={emp.id}>
                      <td>
                        <div className="person-cell">
                          <div className="avatar">
                            {emp.full_name ? emp.full_name.charAt(0).toUpperCase() : 'E'}
                          </div>
                          <div>
                            <strong className="person-name">{emp.full_name}</strong>
                            <span className="person-meta">{emp.email}</span>
                          </div>
                        </div>
                      </td>

                      <td>
                        <strong style={{ color: 'var(--navy-950)' }}>{emp.payroll_number}</strong>
                      </td>

                      <td>
                        <div>
                          <strong>{emp.department}</strong>
                          {emp.area && (
                            <div style={{ fontSize: 12, color: 'var(--muted)' }}>{emp.area}</div>
                          )}
                        </div>
                      </td>

                      <td>
                        <span>{emp.position}</span>
                      </td>

                      <td>
                        <span className="badge" style={{ background: '#f3f4f6', color: '#374151', fontWeight: 700 }}>
                          Rol {emp.rotation || 'A'}
                        </span>
                      </td>

                      <td>
                        <span className="status aprobado">
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#127407', display: 'inline-block' }}></span>
                          En Mina / Laborando
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          MODAL DE CONFIRMACIÓN DE REINCORPORACIÓN
          ============================================================ */}
      {confirmModalOpen && selectedPassForReturn && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 520, animation: 'fadeIn .2s ease-out' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ background: '#e7fbe3', padding: 8, borderRadius: 10, color: '#18830c' }}>
                  <UserCheck size={22} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 18, color: 'var(--navy-950)' }}>
                    Confirmar Reincorporación a Mina
                  </h3>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                    Registrar el reingreso del trabajador a las labores
                  </span>
                </div>
              </div>
              <button
                className="btn ghost"
                onClick={() => setConfirmModalOpen(false)}
                style={{ padding: 4 }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Ficha del trabajador */}
            <div
              style={{
                background: '#faf8fd',
                border: '1px solid rgba(232, 225, 240, 0.9)',
                borderRadius: 12,
                padding: '12px 16px',
                marginBottom: 18,
                fontSize: 13
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ color: 'var(--muted)' }}>Colaborador:</span>
                <strong>{selectedPassForReturn.applicant_name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ color: 'var(--muted)' }}>Nómina:</span>
                <strong>{selectedPassForReturn.applicant_payroll}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ color: 'var(--muted)' }}>Departamento:</span>
                <span>{selectedPassForReturn.applicant_department || selectedPassForReturn.department}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--muted)' }}>Fecha programada retorno:</span>
                <strong style={{ color: '#563098' }}>{selectedPassForReturn.return_date}</strong>
              </div>
            </div>

            <form onSubmit={handleConfirmReturn}>
              <div style={{ display: 'grid', gap: 14 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
                    Fecha y Hora Real de Llegada / Regreso
                  </label>
                  <input
                    type="datetime-local"
                    className="input"
                    value={returnDateTime}
                    onChange={e => setReturnDateTime(e.target.value)}
                    required
                  />
                  <span style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4, display: 'block' }}>
                    Por defecto toma la fecha y hora actual del sistema.
                  </span>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
                    Observaciones o Notas de RH (Opcional)
                  </label>
                  <textarea
                    className="textarea"
                    rows={3}
                    placeholder="Ej. Reincorporado al Turno 1 matutino. Presenta justificante o reporte médico..."
                    value={returnNotes}
                    onChange={e => setReturnNotes(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 22 }}>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setConfirmModalOpen(false)}
                  disabled={submittingReturn}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn primary"
                  disabled={submittingReturn}
                  style={{ background: '#127407', borderColor: '#127407', gap: 6 }}
                >
                  <CheckCircle2 size={16} />
                  {submittingReturn ? 'Registrando...' : 'Confirmar Reingreso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
