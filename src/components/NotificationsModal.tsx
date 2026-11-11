import React, { useState, useEffect } from 'react';
import {
  X,
  Bell,
  BellRing,
  BellOff,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Bus,
  CheckSquare,
  Shield,
  Smartphone,
  Laptop,
  Sliders,
  Sparkles
} from 'lucide-react';
import {
  isNotificationSupported,
  getNotificationPermission,
  requestNotificationPermission,
  sendLocalNotification,
  getNotificationCooldown,
  setNotificationCooldown,
  checkAndNotifyApprover
} from '../utils/notifications';
import { UserProfile } from '../types';

interface NotificationsModalProps {
  currentUser: UserProfile;
  onClose: () => void;
  showToast: (msg: string) => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  currentUser,
  onClose,
  showToast
}) => {
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [supported, setSupported] = useState(true);
  const [cooldown, setCooldown] = useState<number>(30);

  useEffect(() => {
    setSupported(isNotificationSupported());
    setPermission(getNotificationPermission());
    setCooldown(getNotificationCooldown());
  }, []);

  const handleEnable = async () => {
    const perm = await requestNotificationPermission();
    setPermission(perm);
    if (perm === 'granted') {
      showToast('✅ ¡Notificaciones activadas con éxito!');
    } else if (perm === 'denied') {
      showToast('⚠️ Permiso denegado en el navegador');
    }
  };

  const handleCooldownChange = (minutes: number) => {
    setCooldown(minutes);
    setNotificationCooldown(minutes);
    showToast(`⏱️ Frecuencia de resumen configurada a cada ${minutes} minutos`);
  };

  const handleTestNotification = (type: 'approved' | 'bus' | 'pending' | 'qr' | 'cooldown_summary') => {
    if (permission !== 'granted') {
      showToast('Primero activa los permisos de notificación arriba');
      return;
    }

    if (type === 'approved') {
      sendLocalNotification(
        'Pase de Salida Autorizado',
        `Tu solicitud ha sido aprobada por tu Jefe Inmediato y Seguridad Industrial. Pasa a validación final de RH.`,
        'test-approved'
      );
      showToast('Notificación de prueba enviada');
    } else if (type === 'qr') {
      sendLocalNotification(
        'Pase QR Listo para Garita',
        `Recursos Humanos autorizó tu pase de salida. Abre la app para mostrar tu código QR en Garita SEPMISA.`,
        'test-qr'
      );
      showToast('Notificación de QR enviada');
    } else if (type === 'bus') {
      sendLocalNotification(
        'Autobús y Asiento Asignado',
        `Campamento te ha asignado el Asiento #14 en el autobús oficial hacia Torreón. Salida programada.`,
        'test-bus'
      );
      showToast('Notificación de autobús enviada');
    } else if (type === 'pending') {
      sendLocalNotification(
        'Nueva Solicitud por Autorizar (Inmediata)',
        `Tienes 1 nuevo pase de salida por revisar de tu departamento (${currentUser.department}).`,
        'test-pending'
      );
      showToast('Alerta inmediata enviada');
    } else if (type === 'cooldown_summary') {
      checkAndNotifyApprover(4, currentUser.department, true);
      showToast(`Simulación de resumen tras ${cooldown} min enviada`);
    }
  };

  const isBossOrApprover = [
    'supervisor',
    'jefe_area',
    'superintendente',
    'gerente',
    'rh'
  ].includes(currentUser.role);

  return (
    <div
      className="modal-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(11, 37, 89, 0.75)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '16px'
      }}
      onClick={onClose}
    >
      <div
        className="modal-card"
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '640px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.35)',
          overflow: 'hidden',
          border: '1px solid #e2e8f0',
          animation: 'fadeIn 0.2s ease-out'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ENCABEZADO */}
        <div
          style={{
            padding: '18px 22px',
            background: 'linear-gradient(135deg, #0b2559 0%, #03102b 100%)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 10,
                background: 'rgba(255, 255, 255, 0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#60a5fa'
              }}
            >
              <BellRing size={22} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#ffffff' }}>
                Centro de Notificaciones y Alertas
              </h2>
              <p style={{ margin: 0, fontSize: 12, color: '#cbd5e1', marginTop: 2 }}>
                Alertas inteligentes de pases, autobuses y autorizaciones
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'rgba(255, 255, 255, 0.1)',
              border: 'none',
              color: '#ffffff',
              borderRadius: '8px',
              width: 32,
              height: 32,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
            title="Cerrar"
          >
            <X size={18} />
          </button>
        </div>

        {/* CONTENIDO CON SCROLL */}
        <div style={{ padding: '22px', overflowY: 'auto', fontSize: '13.5px', color: '#334155' }}>
          {/* ESTADO DE PERMISO ACTUAL */}
          {!supported ? (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: 10,
                padding: '14px',
                display: 'flex',
                gap: 12,
                alignItems: 'center',
                marginBottom: 20
              }}
            >
              <AlertTriangle style={{ color: '#dc2626' }} size={24} />
              <div>
                <strong style={{ color: '#991b1b', display: 'block', fontSize: 13.5 }}>
                  Navegador no compatible
                </strong>
                <span style={{ fontSize: 12, color: '#b91c1c' }}>
                  Este navegador no soporta la Web Push API. Te sugerimos abrir la app en Chrome, Edge o Safari actualizado.
                </span>
              </div>
            </div>
          ) : permission === 'granted' ? (
            <div
              style={{
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: 10,
                padding: '14px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 20
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <CheckCircle2 style={{ color: '#16a34a' }} size={26} />
                <div>
                  <strong style={{ color: '#15803d', display: 'block', fontSize: 14 }}>
                    Notificaciones Activas en este dispositivo
                  </strong>
                  <span style={{ fontSize: 12, color: '#166534' }}>
                    Recibirás avisos en tiempo real cuando se actualice tu estatus o tengas firmas pendientes.
                  </span>
                </div>
              </div>
              <span
                style={{
                  background: '#dcfce7',
                  color: '#15803d',
                  padding: '4px 10px',
                  borderRadius: 20,
                  fontSize: 11,
                  fontWeight: 700,
                  textTransform: 'uppercase'
                }}
              >
                Activado
              </span>
            </div>
          ) : permission === 'denied' ? (
            <div
              style={{
                background: '#fffbeb',
                border: '1px solid #fef3c7',
                borderRadius: 10,
                padding: '14px 16px',
                display: 'flex',
                gap: 12,
                alignItems: 'center',
                marginBottom: 20
              }}
            >
              <BellOff style={{ color: '#d97706' }} size={24} />
              <div>
                <strong style={{ color: '#b45309', display: 'block', fontSize: 13.5 }}>
                  Notificaciones bloqueadas en el navegador
                </strong>
                <span style={{ fontSize: 12, color: '#92400e' }}>
                  Para activarlas, haz clic en el candado o icono de configuración en la barra de tu navegador (URL) y permite las "Notificaciones".
                </span>
              </div>
            </div>
          ) : (
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: 10,
                padding: '16px',
                marginBottom: 20,
                textAlign: 'center'
              }}
            >
              <Bell size={32} style={{ color: '#0b2559', margin: '0 auto 8px', opacity: 0.85 }} />
              <h3 style={{ margin: '0 0 4px 0', fontSize: 15, color: '#0f172a', fontWeight: 700 }}>
                ¿Deseas activar las notificaciones oficiales?
              </h3>
              <p style={{ margin: '0 0 14px 0', fontSize: 12.5, color: '#64748b' }}>
                Tu celular o computadora te avisará al instante cuando tu jefe autorice tu pase, cuando Campamento te asigne tu asiento o cuando tengas solicitudes por firmar.
              </p>
              <button
                type="button"
                className="btn primary"
                onClick={handleEnable}
                style={{
                  margin: '0 auto',
                  padding: '9px 24px',
                  fontSize: 13,
                  fontWeight: 600,
                  borderRadius: 8,
                  gap: 8,
                  display: 'inline-flex',
                  alignItems: 'center'
                }}
              >
                <BellRing size={16} />
                Permitir Notificaciones
              </button>
            </div>
          )}

          {/* AJUSTES DE AGRUPACIÓN INTELIGENTE PARA SUPERVISORES Y JEFES */}
          {isBossOrApprover && (
            <div
              style={{
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                borderRadius: 12,
                padding: '16px',
                marginBottom: 22
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <Clock size={18} style={{ color: '#1d4ed8' }} />
                <strong style={{ fontSize: 13.5, color: '#1e3a8a' }}>
                  Control Anti-Saturación para Autorizadores (Jefes y Supervisores)
                </strong>
              </div>

              <p style={{ margin: '0 0 12px 0', fontSize: 12.5, color: '#1e40af', lineHeight: 1.45 }}>
                <strong>Regla Inteligente:</strong> Al recibir la primera solicitud te avisa de <strong>inmediato</strong>. Si continúan llegando más solicitudes, la app <strong>no sonará repetidamente</strong> para no interrumpirte; esperará el intervalo configurado para enviarte un <strong>resumen consolidado</strong> con el total acumulado.
              </p>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#1e3a8a' }}>
                  Frecuencia de resumen:
                </span>
                {[
                  { val: 15, label: '15 min' },
                  { val: 30, label: '30 min (Recomendado)' },
                  { val: 40, label: '40 min' },
                  { val: 60, label: '1 hora' }
                ].map((item) => (
                  <button
                    key={item.val}
                    type="button"
                    className={`btn btn-sm ${cooldown === item.val ? 'primary' : 'ghost'}`}
                    onClick={() => handleCooldownChange(item.val)}
                    style={{
                      fontSize: 11.5,
                      fontWeight: 700,
                      padding: '4px 10px',
                      borderRadius: 6,
                      background: cooldown === item.val ? '#1d4ed8' : '#ffffff',
                      color: cooldown === item.val ? '#ffffff' : '#1e40af',
                      border: '1px solid #93c5fd'
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* SIMULADOR DE NOTIFICACIONES EN VIVO */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <strong style={{ fontSize: 13, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={14} color="#0c2474" /> Simulador de Alertas en Vivo (Prueba en pantalla)
              </strong>
              <span style={{ fontSize: 11, color: '#64748b' }}>Prueba cómo suenan y se reciben</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
              <button
                type="button"
                className="btn ghost"
                onClick={() => handleTestNotification('pending')}
                style={{
                  justifyContent: 'flex-start',
                  border: '1px solid #e2e8f0',
                  padding: '10px 14px',
                  borderRadius: 8,
                  background: '#f8fafc',
                  textAlign: 'left'
                }}
              >
                <AlertTriangle size={18} style={{ color: '#ea580c', flexShrink: 0 }} />
                <div>
                  <strong style={{ fontSize: 12.5, display: 'block', color: '#0f172a' }}>
                    1. Solicitud Inicial (Inmediata)
                  </strong>
                  <span style={{ fontSize: 11, color: '#64748b' }}>Suena de inmediato al llegar la primera</span>
                </div>
              </button>

              <button
                type="button"
                className="btn ghost"
                onClick={() => handleTestNotification('cooldown_summary')}
                style={{
                  justifyContent: 'flex-start',
                  border: '1px solid #bfdbfe',
                  padding: '10px 14px',
                  borderRadius: 8,
                  background: '#f0f9ff',
                  textAlign: 'left'
                }}
              >
                <Clock size={18} style={{ color: '#1d4ed8', flexShrink: 0 }} />
                <div>
                  <strong style={{ fontSize: 12.5, display: 'block', color: '#1e3a8a' }}>
                    2. Resumen Agrupado ({cooldown} min)
                  </strong>
                  <span style={{ fontSize: 11, color: '#0284c7' }}>Consolida 4 o más pases sin saturar</span>
                </div>
              </button>

              <button
                type="button"
                className="btn ghost"
                onClick={() => handleTestNotification('approved')}
                style={{
                  justifyContent: 'flex-start',
                  border: '1px solid #e2e8f0',
                  padding: '10px 14px',
                  borderRadius: 8,
                  background: '#f8fafc',
                  textAlign: 'left'
                }}
              >
                <CheckSquare size={18} style={{ color: '#0369a1', flexShrink: 0 }} />
                <div>
                  <strong style={{ fontSize: 12.5, display: 'block', color: '#0f172a' }}>
                    3. Vo.Bo. Jefe Directo Aprobado
                  </strong>
                  <span style={{ fontSize: 11, color: '#64748b' }}>Aviso al colaborador de avance de firma</span>
                </div>
              </button>

              <button
                type="button"
                className="btn ghost"
                onClick={() => handleTestNotification('qr')}
                style={{
                  justifyContent: 'flex-start',
                  border: '1px solid #e2e8f0',
                  padding: '10px 14px',
                  borderRadius: 8,
                  background: '#f8fafc',
                  textAlign: 'left'
                }}
              >
                <CheckCircle2 size={18} style={{ color: '#16a34a', flexShrink: 0 }} />
                <div>
                  <strong style={{ fontSize: 12.5, display: 'block', color: '#0f172a' }}>
                    4. Pase 100% Autorizado (Pase QR)
                  </strong>
                  <span style={{ fontSize: 11, color: '#64748b' }}>Aviso de pase listo para Garita SEPMISA</span>
                </div>
              </button>

              <button
                type="button"
                className="btn ghost"
                onClick={() => handleTestNotification('bus')}
                style={{
                  justifyContent: 'flex-start',
                  border: '1px solid #e2e8f0',
                  padding: '10px 14px',
                  borderRadius: 8,
                  background: '#f8fafc',
                  textAlign: 'left',
                  gridColumn: '1 / -1'
                }}
              >
                <Bus size={18} style={{ color: '#d97706', flexShrink: 0 }} />
                <div>
                  <strong style={{ fontSize: 12.5, display: 'block', color: '#0f172a' }}>
                    5. Asiento de Autobús Asignado por Campamento
                  </strong>
                  <span style={{ fontSize: 11, color: '#64748b' }}>Asignación de ruta Torreón/Durango con número de lugar</span>
                </div>
              </button>
            </div>
          </div>

          {/* BENEFICIOS Y COMPATIBILIDAD */}
          <div
            style={{
              borderTop: '1px solid #e2e8f0',
              paddingTop: 16,
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 12,
              fontSize: 12,
              color: '#64748b'
            }}
          >
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <Smartphone size={18} style={{ color: '#0b2559', flexShrink: 0 }} />
              <div>
                <strong style={{ color: '#1e293b' }}>En Teléfonos Móviles:</strong>
                <p style={{ margin: '2px 0 0' }}>Funciona en Android (Chrome/Edge) y en iPhone (iOS 16.4+ agregado a pantalla de inicio).</p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <Laptop size={18} style={{ color: '#0b2559', flexShrink: 0 }} />
              <div>
                <strong style={{ color: '#1e293b' }}>En Computadoras de Mina:</strong>
                <p style={{ margin: '2px 0 0' }}>Llegan como notificaciones nativas de Windows/Mac sin necesidad de tener la pestaña abierta.</p>
              </div>
            </div>
          </div>
        </div>

        {/* PIE DEL MODAL */}
        <div
          style={{
            padding: '14px 22px',
            background: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}
        >
          <span style={{ fontSize: 11.5, color: '#64748b' }}>
            Servicio Web Push · Cero Costo de Mensajería SMS
          </span>
          <button type="button" className="btn primary" onClick={onClose} style={{ padding: '8px 20px', fontSize: 13, borderRadius: 8 }}>
            Aceptar y Guardar
          </button>
        </div>
      </div>
    </div>
  );
};
