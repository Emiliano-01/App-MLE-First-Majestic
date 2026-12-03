import React, { useState, useEffect } from 'react';
import {
  Home,
  FileText,
  Wrench,
  CheckSquare,
  Users,
  LogOut,
  Camera,
  ShieldCheck,
  Download,
  Bell,
  Building2,
  Bus,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  RotateCcw,
  Sparkles
} from 'lucide-react';
import { supabase } from './supabase';
import { UserProfile, RequestRecord } from './types';
import { AuthScreen } from './components/AuthScreen';
import { ExitPassForm } from './components/ExitPassForm';
import { MaintenanceForm } from './components/MaintenanceForm';
import { MyRequestsView } from './components/MyRequestsView';
import { ApprovalsView } from './components/ApprovalsView';
import { AdminDirectorio } from './components/AdminDirectorio';
import { SepmisaScanner } from './components/SepmisaScanner';
import { RHControlPersonal } from './components/RHControlPersonal';
import { CampamentoBusLogistica } from './components/CampamentoBusLogistica';
import { CampamentoMantenimiento } from './components/CampamentoMantenimiento';
import { PrivacyNoticeModal } from './components/PrivacyNoticeModal';
import { NotificationsModal } from './components/NotificationsModal';
import {
  isNotificationSupported,
  getNotificationPermission,
  checkAndNotifyApprover
} from './utils/notifications';

export const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [activeView, setActiveView] = useState<string>('dashboard');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [myRequests, setMyRequests] = useState<RequestRecord[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<RequestRecord[]>([]);
  const [pwaPrompt, setPwaPrompt] = useState<any>(null);
  const [showPrivacyModal, setShowPrivacyModal] = useState<boolean>(false);
  const [showNotificationsModal, setShowNotificationsModal] = useState<boolean>(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission>('default');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  // Escuchar evento de instalación PWA y estado de notificaciones
  useEffect(() => {
    window.addEventListener('beforeinstallprompt', (e: any) => {
      e.preventDefault();
      setPwaPrompt(e);
    });

    if (isNotificationSupported()) {
      setNotifPermission(getNotificationPermission());
    }
  }, []);

  const handleInstallPWA = () => {
    if (pwaPrompt) {
      pwaPrompt.prompt();
      pwaPrompt.userChoice.then(() => setPwaPrompt(null));
    }
  };

  // Cargar solicitudes propias y pendientes
  const loadData = async (user: UserProfile) => {
    try {
      // 1. Mis solicitudes (incluye las solicitadas directamente y las registradas por Campamento para su nómina)
      let reqQuery = supabase.from('requests').select('*');
      if (user.payroll_number) {
        reqQuery = reqQuery.or(`created_by.eq.${user.id},form->>payroll.eq.${user.payroll_number}`);
      } else {
        reqQuery = reqQuery.eq('created_by', user.id);
      }
      const { data: myReqs } = await reqQuery.order('created_at', { ascending: false });

      if (myReqs) {
        const mappedMyReqs: RequestRecord[] = myReqs.map((r: any) => ({
          ...r,
          applicant_name: r.form?.applicant_name || user.full_name,
          applicant_payroll: r.form?.payroll || user.payroll_number,
          applicant_position: r.form?.position || user.position,
          applicant_department: r.form?.department || user.department
        }));
        setMyRequests(mappedMyReqs);
      }

      // 2. Aprobaciones pendientes (Jefe Directo, Seguridad Industrial y Recursos Humanos)
      if (['supervisor', 'jefe_area', 'superintendente', 'gerente', 'rh'].includes(user.role)) {
        // Consultar directorio para fallback de nombres en caso de restricciones RLS
        const { data: dirEmployees } = await supabase
          .from('employee_directory')
          .select('id, email, full_name, payroll_number, position, department');
        
        const dirByEmail = new Map<string, any>();
        if (dirEmployees) {
          dirEmployees.forEach((emp: any) => {
            if (emp.email) dirByEmail.set(emp.email.toLowerCase(), emp);
          });
        }

        const queries: PromiseLike<any>[] = [];

        // A) Pases de salida asignados al usuario como Jefe Inmediato directo
        // (Aplica a supervisores, jefes y superintendentes de TODOS los departamentos, incluyendo Seguridad Industrial)
        queries.push(
          supabase
            .from('approvals')
            .select(`
              id,
              approval_type,
              status,
              approver_id,
              request_id,
              requests!inner (
                id, type, status, start_date, return_date, location, destination, dropoff_location, form, created_at, created_by, department,
                profiles!requests_created_by_fkey (id, email, full_name, payroll_number, position, department)
              )
            `)
            .eq('approver_id', user.id)
            .eq('status', 'pendiente')
            .in('requests.type', ['descanso', 'salida'])
        );

        // A.2) Pases de salida de su departamento para Jefes de Área y Superintendentes
        // (Suplencia jerárquica: Si el supervisor directo está de descanso o ausente, su jefe puede autorizarlo)
        if (['jefe_area', 'superintendente', 'gerente'].includes(user.role)) {
          let suplenciaQuery = supabase
            .from('approvals')
            .select(`
              id,
              approval_type,
              status,
              approver_id,
              request_id,
              requests!inner (
                id, type, status, start_date, return_date, location, destination, dropoff_location, form, created_at, created_by, department,
                profiles!requests_created_by_fkey (id, email, full_name, payroll_number, position, department)
              )
            `)
            .eq('approval_type', 'jefe_inmediato')
            .eq('status', 'pendiente')
            .in('requests.type', ['descanso', 'salida']);

          if (user.role !== 'gerente') {
            suplenciaQuery = suplenciaQuery.eq('requests.department', user.department);
          }

          queries.push(suplenciaQuery);
        }

        // B) Pases de salida para Vo.Bo. de Seguridad Industrial (toda la unidad minera, al igual que RH)
        // Disponible para supervisores, jefes y superintendentes de Seguridad Industrial
        if (
          user.department === 'Seguridad Industrial' &&
          ['supervisor', 'jefe_area', 'superintendente', 'gerente'].includes(user.role)
        ) {
          queries.push(
            supabase
              .from('approvals')
              .select(`
                id,
                approval_type,
                status,
                approver_id,
                request_id,
                requests!inner (
                  id, type, status, start_date, return_date, location, destination, dropoff_location, form, created_at, created_by, department,
                  profiles!requests_created_by_fkey (id, email, full_name, payroll_number, position, department)
                )
              `)
              .eq('approval_type', 'seguridad_industrial')
              .eq('status', 'pendiente')
              .in('requests.type', ['descanso', 'salida'])
          );
        }

        // C) Pases de salida para Vo.Bo. de Recursos Humanos (toda la unidad minera)
        if (user.role === 'rh' || user.department === 'Recursos Humanos') {
          queries.push(
            supabase
              .from('approvals')
              .select(`
                id,
                approval_type,
                status,
                approver_id,
                request_id,
                requests!inner (
                  id, type, status, start_date, return_date, location, destination, dropoff_location, form, created_at, created_by, department,
                  profiles!requests_created_by_fkey (id, email, full_name, payroll_number, position, department)
                )
              `)
              .eq('approval_type', 'recursos_humanos')
              .eq('status', 'pendiente')
              .in('requests.type', ['descanso', 'salida'])
          );
        }

        const results = await Promise.all(queries);
        const mappedList: RequestRecord[] = [];
        const seenApprovalIds = new Set<string>();

        for (const res of results) {
          if (res.data) {
            for (const a of res.data) {
              if (!seenApprovalIds.has(a.id) && a.requests) {
                seenApprovalIds.add(a.id);
                const reqProf = a.requests.profiles;
                const fallbackDir = reqProf?.email ? dirByEmail.get(reqProf.email.toLowerCase()) : null;

                const isSubApproval =
                  a.approval_type === 'jefe_inmediato' && a.approver_id !== user.id;

                mappedList.push({
                  ...a.requests,
                  pending_approval_id: a.id,
                  pending_approval_type: a.approval_type,
                  is_substitute_approval: isSubApproval,
                  applicant_name:
                    reqProf?.full_name ||
                    fallbackDir?.full_name ||
                    a.requests.form?.applicant_name ||
                    a.requests.form?.full_name ||
                    'Colaborador',
                  applicant_payroll:
                    reqProf?.payroll_number ||
                    fallbackDir?.payroll_number ||
                    a.requests.form?.payroll ||
                    '',
                  applicant_position:
                    reqProf?.position ||
                    fallbackDir?.position ||
                    a.requests.form?.position ||
                    '',
                  applicant_department:
                    reqProf?.department ||
                    fallbackDir?.department ||
                    a.requests.department ||
                    ''
                });
              }
            }
          }
        }

        setPendingApprovals(mappedList);

        // Notificación inteligente (Anti-Spam) para supervisores y jefes de área
        if (['supervisor', 'jefe_area', 'superintendente', 'gerente', 'rh'].includes(user.role)) {
          if (mappedList.length > 0) {
            checkAndNotifyApprover(mappedList.length, user.department || 'Operaciones');
          }
        }
      }
    } catch (err) {
      console.error('Error cargando datos:', err);
    }
  };

  useEffect(() => {
    if (currentUser) {
      loadData(currentUser);
      if (currentUser.role === 'sepmisa') {
        setActiveView('sepmisa_scanner');
      }
    }
  }, [currentUser]);

  // Monitor periódico cada 60s para evaluar cooldown de notificación a jefes (30-40 min)
  useEffect(() => {
    if (!currentUser) return;
    const isApprover = ['supervisor', 'jefe_area', 'superintendente', 'gerente', 'rh'].includes(currentUser.role);
    if (!isApprover) return;

    const interval = setInterval(() => {
      if (pendingApprovals.length > 0) {
        checkAndNotifyApprover(pendingApprovals.length, currentUser.department || 'Operaciones');
      }
    }, 60000);

    return () => clearInterval(interval);
  }, [currentUser, pendingApprovals]);

  // Apagar cámara al cambiar de vista fuera del escáner
  useEffect(() => {
    if (activeView !== 'sepmisa_scanner') {
      try {
        const videoElements = document.querySelectorAll('video');
        videoElements.forEach(video => {
          if (video.srcObject) {
            const stream = video.srcObject as MediaStream;
            stream.getTracks().forEach(track => track.stop());
            video.srcObject = null;
          }
        });
      } catch (e) {
        console.warn('Error al limpiar stream de video:', e);
      }
    }
  }, [activeView]);

  const handleLogout = async () => {
    // Apagar cualquier cámara o stream multimedia activo en el navegador inmediatamente
    try {
      const videoElements = document.querySelectorAll('video');
      videoElements.forEach(video => {
        if (video.srcObject) {
          const stream = video.srcObject as MediaStream;
          stream.getTracks().forEach(track => track.stop());
          video.srcObject = null;
        }
      });
    } catch (e) {
      console.warn('Error al apagar cámaras en logout:', e);
    }

    await supabase.auth.signOut();
    setCurrentUser(null);
    setActiveView('dashboard');
    showToast('Sesión cerrada');
  };

  // Si no está autenticado, mostrar pantalla de Auth
  if (!currentUser) {
    return (
      <>
        <AuthScreen
          onLoginSuccess={(prof) => setCurrentUser(prof)}
          showToast={showToast}
        />
        {toastMessage && (
          <div className="toast show">{toastMessage}</div>
        )}
      </>
    );
  }

  // Navegación según el rol
  const getNavItems = () => {
    if (currentUser.role === 'sepmisa') {
      return [
        { id: 'sepmisa_scanner', label: 'Escanear QR Camión', icon: Camera },
        { id: 'dashboard', label: 'Inicio', icon: Home }
      ];
    }

    const isCampamentoBoss =
      currentUser.department === 'Campamento' &&
      ['supervisor', 'jefe_area', 'superintendente'].includes(currentUser.role);

    const items = [
      { id: 'dashboard', label: 'Inicio', icon: Home },
      { id: 'salida', label: 'Pase de salida', icon: FileText },
      {
        id: 'mantenimiento',
        label: isCampamentoBoss ? 'Despacho Campamento' : 'Reporte a Campamento',
        icon: Wrench
      },
      { id: 'mis', label: 'Mis solicitudes', icon: FileText }
    ];

    if (['supervisor', 'jefe_area', 'superintendente', 'gerente', 'rh'].includes(currentUser.role)) {
      items.splice(1, 0, {
        id: 'autorizaciones',
        label: `Autorizaciones (${pendingApprovals.length})`,
        icon: CheckSquare
      });
    }

    const isCampamentoLogistica =
      currentUser.department === 'Campamento' &&
      ['supervisor', 'jefe_area', 'superintendente'].includes(currentUser.role);

    if (isCampamentoLogistica) {
      items.push({ id: 'camiones', label: 'Asignación de camiones', icon: Bus });
    }

    if (currentUser.role === 'rh' || currentUser.role === 'gerente') {
      items.push({ id: 'control_personal', label: 'Control de descansos', icon: Building2 });
    }

    if (currentUser.role === 'rh') {
      items.push({ id: 'directorio', label: 'Administrar personal', icon: Users });
    }

    return items;
  };

  const renderToastContent = (msg: string) => {
    let icon = <CheckCircle2 size={19} className="text-emerald-400" style={{ flexShrink: 0, color: '#34d399' }} />;
    let cleanMsg = msg;

    if (msg.includes('⚠️') || msg.toLowerCase().includes('error') || msg.toLowerCase().includes('atención') || msg.toLowerCase().includes('debes')) {
      icon = <AlertTriangle size={19} className="text-amber-400" style={{ flexShrink: 0, color: '#fbbf24' }} />;
    } else if (msg.includes('❌') || msg.toLowerCase().includes('rechazad') || msg.toLowerCase().includes('falló') || msg.toLowerCase().includes('violates')) {
      icon = <XCircle size={19} className="text-rose-400" style={{ flexShrink: 0, color: '#f87171' }} />;
    } else if (msg.includes('🚌')) {
      icon = <Bus size={19} className="text-sky-300" style={{ flexShrink: 0, color: '#7dd3fc' }} />;
    } else if (msg.includes('🔄')) {
      icon = <RotateCcw size={19} className="text-purple-300" style={{ flexShrink: 0, color: '#c084fc' }} />;
    } else if (msg.includes('✨')) {
      icon = <Sparkles size={19} className="text-amber-300" style={{ flexShrink: 0, color: '#fde047' }} />;
    } else if (msg.includes('📋') || msg.includes('📊') || msg.includes('ℹ️') || msg.includes('📩') || msg.includes('📥')) {
      icon = <Info size={19} className="text-sky-400" style={{ flexShrink: 0, color: '#38bdf8' }} />;
    }

    // Remover emojis al inicio del texto para una apariencia formal
    cleanMsg = cleanMsg.replace(/^[\uD83C-\uDBFF\uDC00-\uDFFF\u2600-\u27BF\s✓!⚡]+/, '').trim();
    if (!cleanMsg) cleanMsg = msg;

    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%' }}>
        {icon}
        <span style={{ flex: 1 }}>{cleanMsg}</span>
      </div>
    );
  };

  const navItems = getNavItems();

  return (
    <section className="app">
      {/* Toast flotante corporativo */}
      {toastMessage && (
        <div className="toast show">{renderToastContent(toastMessage)}</div>
      )}

      {/* Sidebar escritorio */}
      <aside className="sidebar">
        <div className="brand">
          <img className="brand-logo" src={`${import.meta.env.BASE_URL}logo-official.png`} alt="First Majestic" />
          <div className="brand-name">
            <strong>MINERA</strong>
            <span>LA ENCANTADA</span>
          </div>
        </div>

        <div className="user-card">
          <strong style={{ fontSize: 16, display: 'block', color: '#fff' }}>{currentUser.full_name}</strong>
          {currentUser.position && currentUser.position.toLowerCase() !== currentUser.full_name.toLowerCase() && (
            <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.85)', display: 'block', marginTop: 3 }}>
              {currentUser.position}
            </span>
          )}
          <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="badge" style={{ background: 'rgba(255,255,255,0.18)', color: '#fff', fontSize: 10, textTransform: 'uppercase' }}>
              {currentUser.role.replace('_', ' ')}
            </span>
          </div>
          <div style={{ marginTop: 8, fontSize: 11, color: 'rgba(255,255,255,0.65)', lineHeight: 1.4 }}>
            Nómina: <strong>{currentUser.payroll_number}</strong> · {currentUser.department}
          </div>
        </div>

        <div className="nav-section">Portal Minero</div>
        <nav className="side-nav">
          {navItems.map(item => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                className={`nav-btn ${active ? 'active' : ''}`}
                onClick={() => setActiveView(item.id)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Acceso a Aviso de Privacidad en Sidebar */}
        <div
          style={{
            marginTop: 'auto',
            padding: '16px 14px',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)'
          }}
        >
          <button
            type="button"
            onClick={() => setShowPrivacyModal(true)}
            style={{
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '8px',
              color: 'rgba(255, 255, 255, 0.8)',
              fontSize: 11.5,
              fontWeight: 500,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              width: '100%',
              padding: '8px 12px',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
            title="Consultar Aviso de Privacidad Integral conforme a la LFPDPPP"
          >
            <ShieldCheck size={15} style={{ color: '#60a5fa', flexShrink: 0 }} />
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Aviso de Privacidad
            </span>
          </button>
        </div>
      </aside>

      {/* Contenido principal */}
      <main className="main">
        <header className="topbar">
          <div className="mobile-brand">
            <img className="brand-logo mobile-logo" src={`${import.meta.env.BASE_URL}logo-official.png`} alt="FM" />
            <div className="page-heading">
              <h1>Minera La Encantada</h1>
              <p>{currentUser.department} · {currentUser.full_name}</p>
            </div>
          </div>

          <div className="page-heading">
            <h1>
              {activeView === 'dashboard' && 'Panel Principal'}
              {activeView === 'salida' && 'Solicitud de Pase de Salida'}
              {activeView === 'mantenimiento' && 'Reporte a Mantenimiento'}
              {activeView === 'autorizaciones' && 'Bandeja de Autorizaciones'}
              {activeView === 'mis' && 'Historial de Solicitudes'}
              {activeView === 'camiones' && 'Logística y Asignación de Camiones'}
              {activeView === 'control_personal' && 'Control de Personal y Descansos'}
              {activeView === 'directorio' && 'Directorio de Personal'}
              {activeView === 'sepmisa_scanner' && 'Control de Abordaje SEPMISA'}
            </h1>
            <p>First Majestic Silver Corp · Operación La Encantada</p>
          </div>

          <div className="top-actions">
            {/* Botón Centro de Notificaciones Push */}
            <button
              className="btn ghost btn-sm"
              onClick={() => setShowNotificationsModal(true)}
              title="Centro de Notificaciones Push y Alertas"
              style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                padding: '6px 12px'
              }}
            >
              <Bell size={16} style={{ color: '#0b2559' }} />
              <span className="hide-on-mobile">Alertas</span>
              {pendingApprovals.length > 0 && ['supervisor', 'jefe_area', 'superintendente', 'gerente', 'rh'].includes(currentUser.role) ? (
                <span
                  style={{
                    background: '#ab0b10',
                    color: '#ffffff',
                    fontSize: 10,
                    fontWeight: 800,
                    borderRadius: 10,
                    padding: '1px 6px',
                    lineHeight: 1.3
                  }}
                  title={`${pendingApprovals.length} autorizaciones pendientes`}
                >
                  {pendingApprovals.length}
                </span>
              ) : notifPermission === 'granted' ? (
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: '#16a34a',
                    display: 'inline-block'
                  }}
                  title="Notificaciones activas"
                />
              ) : (
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: '#ea580c',
                    display: 'inline-block'
                  }}
                  title="Activar notificaciones"
                />
              )}
            </button>

            <button
              className="btn ghost btn-sm"
              onClick={() => setShowPrivacyModal(true)}
              title="Aviso de Privacidad (LFPDPPP)"
              style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}
            >
              <ShieldCheck size={15} style={{ color: '#0b2559' }} />
              <span className="hide-on-mobile">Privacidad</span>
            </button>

            {pwaPrompt && (
              <button className="btn primary btn-sm" onClick={handleInstallPWA} style={{ gap: 6 }}>
                <Download size={15} /> Instalar App
              </button>
            )}
            <button className="btn ghost logout-desktop" onClick={handleLogout}>
              <LogOut size={16} /> Salir
            </button>
          </div>
        </header>

        <div className="content">
          {/* Banner de instalación PWA si aplica */}
          {pwaPrompt && (
            <div className="pwa-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <ShieldCheck size={24} />
                <div>
                  <strong>¿Deseas instalar el Portal en tu teléfono?</strong>
                  <div style={{ fontSize: 12, opacity: 0.85 }}>Accede rápido y genera tus pases sin navegador.</div>
                </div>
              </div>
              <button className="btn" style={{ background: '#fff', color: '#051553', fontWeight: 800, padding: '6px 14px' }} onClick={handleInstallPWA}>
                Instalar
              </button>
            </div>
          )}

          {/* Vistas */}
          {activeView === 'dashboard' && (
            <div>
              <div className="hero">
                <div className="hero-content">
                  <span className="hero-kicker">Operación Minera Segura</span>
                  <h2>Bienvenido, {currentUser.full_name}</h2>
                  <p>
                    Puesto: <strong>{currentUser.position || currentUser.role.toUpperCase()}</strong> · Nómina: <strong>{currentUser.payroll_number}</strong> · Departamento: <strong>{currentUser.department}</strong>
                  </p>
                </div>
              </div>

              <div className="grid three" style={{ marginBottom: 24 }}>
                <div className="card metric">
                  <div className="metric-icon">
                    <FileText size={24} />
                  </div>
                  <div>
                    <div className="metric-label">Mis Solicitudes</div>
                    <div className="metric-value">{myRequests.length}</div>
                    <div className="metric-caption">Pases y reportes levantados</div>
                  </div>
                </div>

                {['supervisor', 'jefe_area', 'superintendente', 'gerente', 'rh'].includes(currentUser.role) && (
                  <div className="card metric warn">
                    <div className="metric-icon">
                      <Bell size={24} />
                    </div>
                    <div>
                      <div className="metric-label">Por Autorizar</div>
                      <div className="metric-value">{pendingApprovals.length}</div>
                      <div className="metric-caption">Pendientes de tu aprobación</div>
                    </div>
                  </div>
                )}

                <div className="card metric good">
                  <div className="metric-icon">
                    <CheckSquare size={24} />
                  </div>
                  <div>
                    <div className="metric-label">Rol de Turno</div>
                    <div className="metric-value">Rol {currentUser.rotation || 'A'}</div>
                    <div className="metric-caption">Jefe: {currentUser.boss_name || 'Dirección General'}</div>
                  </div>
                </div>
              </div>

              <div className="grid two" style={{ gap: 16 }}>
                <div className="card pad" style={{ cursor: 'pointer', transition: 'transform .15s ease, box-shadow .15s ease' }} onClick={() => setActiveView('salida')}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div style={{ background: '#efe7ff', padding: 14, borderRadius: 14, display: 'grid', placeItems: 'center' }}>
                      <FileText size={26} color="#563098" />
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: 17, color: 'var(--navy-950)' }}>Nuevo Pase de Salida</h3>
                      <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>Solicita tu permiso con aprobación dual.</p>
                    </div>
                  </div>
                </div>

                <div className="card pad" style={{ cursor: 'pointer', transition: 'transform .15s ease, box-shadow .15s ease' }} onClick={() => setActiveView('mantenimiento')}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div style={{ background: '#e7fbe3', padding: 14, borderRadius: 14, display: 'grid', placeItems: 'center' }}>
                      <Wrench size={26} color="#18830c" />
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: 17, color: 'var(--navy-950)' }}>
                        {currentUser.department === 'Campamento' && ['supervisor', 'jefe_area', 'superintendente'].includes(currentUser.role)
                          ? 'Despacho de Mantenimiento'
                          : 'Reporte a Campamento'}
                      </h3>
                      <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
                        {currentUser.department === 'Campamento' && ['supervisor', 'jefe_area', 'superintendente'].includes(currentUser.role)
                          ? 'Bandeja de reportes y despacho de cuadrilla en tiempo real.'
                          : 'Solicitud de atención a habitaciones e instalaciones.'}
                      </p>
                    </div>
                  </div>
                </div>

                {currentUser.role === 'sepmisa' && (
                  <div className="card pad" style={{ cursor: 'pointer', background: 'linear-gradient(135deg, #06134d, #563098)', color: '#fff', gridColumn: 'span 2' }} onClick={() => setActiveView('sepmisa_scanner')}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <div style={{ background: 'rgba(255,255,255,0.2)', padding: 14, borderRadius: 14, display: 'grid', placeItems: 'center' }}>
                        <Camera size={26} color="#fff" />
                      </div>
                      <div>
                        <h3 style={{ margin: 0, fontSize: 17, color: '#fff' }}>Escanear QR Abordaje SEPMISA</h3>
                        <p style={{ margin: '4px 0 0', opacity: 0.85, fontSize: 13 }}>Validar pase para autorizar ascenso al camión.</p>
                      </div>
                    </div>
                  </div>
                )}

                {(currentUser.department === 'Campamento' && ['supervisor', 'jefe_area', 'superintendente'].includes(currentUser.role)) && (
                  <div
                    className="card pad"
                    style={{ cursor: 'pointer', transition: 'transform .15s ease, box-shadow .15s ease', gridColumn: 'span 2' }}
                    onClick={() => setActiveView('camiones')}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <div style={{ background: '#e0f2fe', padding: 14, borderRadius: 14, display: 'grid', placeItems: 'center' }}>
                        <Bus size={26} color="#0284c7" />
                      </div>
                      <div>
                        <h3 style={{ margin: 0, fontSize: 17, color: 'var(--navy-950)' }}>Asignación de Camiones y Asientos</h3>
                        <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
                          Simulador de asientos interactivo para los 6 camiones oficiales (Durango, Chihuahua, Múzquiz, Ocampo y Rosita).
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {(currentUser.role === 'rh' || currentUser.role === 'gerente') && (
                  <div
                    className="card pad"
                    style={{ cursor: 'pointer', transition: 'transform .15s ease, box-shadow .15s ease', gridColumn: 'span 2' }}
                    onClick={() => setActiveView('control_personal')}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <div style={{ background: '#efe7ff', padding: 14, borderRadius: 14, display: 'grid', placeItems: 'center' }}>
                        <Building2 size={26} color="#563098" />
                      </div>
                      <div>
                        <h3 style={{ margin: 0, fontSize: 17, color: 'var(--navy-950)' }}>Control Operativo de Personal y Descansos</h3>
                        <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
                          Monitoreo de presencia en mina, abordajes SEPMISA y reincorporaciones laborales.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeView === 'salida' && (
            <ExitPassForm
              user={currentUser}
              showToast={showToast}
              onSuccess={() => {
                loadData(currentUser);
                setActiveView('mis');
              }}
            />
          )}

          {activeView === 'mantenimiento' && (
            <CampamentoMantenimiento
              currentUser={currentUser}
              showToast={showToast}
              onRefreshData={() => loadData(currentUser)}
            />
          )}

          {activeView === 'autorizaciones' && (
            <ApprovalsView
              user={currentUser}
              pendingRequests={pendingApprovals}
              showToast={showToast}
              onActionComplete={() => loadData(currentUser)}
            />
          )}

          {activeView === 'mis' && (
            <MyRequestsView
              user={currentUser}
              requests={myRequests}
              onRefresh={() => loadData(currentUser)}
              showToast={showToast}
            />
          )}

          {activeView === 'directorio' && (
            <AdminDirectorio showToast={showToast} />
          )}

          {activeView === 'camiones' && (
            <CampamentoBusLogistica
              currentUser={currentUser}
              showToast={showToast}
            />
          )}

          {activeView === 'control_personal' && (
            <RHControlPersonal
              currentUser={currentUser}
              showToast={showToast}
            />
          )}

          {activeView === 'sepmisa_scanner' && (
            <SepmisaScanner />
          )}
        </div>
      </main>

      {/* Navegación móvil inferior */}
      <nav className="mobile-nav">
        {navItems.map(item => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              className={`nav-btn ${active ? 'active' : ''}`}
              onClick={() => setActiveView(item.id)}
            >
              <Icon size={18} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modal de Aviso de Privacidad Integral */}
      {showPrivacyModal && (
        <PrivacyNoticeModal onClose={() => setShowPrivacyModal(false)} />
      )}

      {/* Modal de Centro de Notificaciones y Alertas */}
      {showNotificationsModal && (
        <NotificationsModal
          currentUser={currentUser}
          onClose={() => {
            setShowNotificationsModal(false);
            if (isNotificationSupported()) {
              setNotifPermission(getNotificationPermission());
            }
          }}
          showToast={showToast}
        />
      )}
    </section>
  );
};
