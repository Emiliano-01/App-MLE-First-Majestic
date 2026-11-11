import React, { useState } from 'react';
import {
  QrCode,
  FileText,
  Wrench,
  Clock,
  CheckCircle2,
  XCircle,
  Bus,
  Info,
  Eye,
  Trash2,
  X,
  ShieldCheck,
  UserCheck,
  Building2,
  Calendar,
  CalendarRange,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Zap,
  ShieldAlert
} from 'lucide-react';
import { RequestRecord, UserProfile } from '../types';
import { QRModal } from './QRModal';
import { SwipeRow } from './SwipeRow';
import { supabase } from '../supabase';

// Utilidades para formatear y calcular periodos de descanso sin desfases de zona horaria
const parseDateSafe = (dStr?: string): Date | null => {
  if (!dStr) return null;
  const match = dStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const y = parseInt(match[1], 10);
    const m = parseInt(match[2], 10) - 1;
    const d = parseInt(match[3], 10);
    return new Date(y, m, d);
  }
  const dateObj = new Date(dStr);
  return isNaN(dateObj.getTime()) ? null : dateObj;
};

const formatDateFriendly = (dStr?: string): string => {
  const d = parseDateSafe(dStr);
  if (!d) return dStr || 'Fecha no registrada';
  const formatted = d.toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
};

const getDaysDifference = (startStr?: string, endStr?: string, fallbackDays?: number): number | null => {
  if (typeof fallbackDays === 'number' && fallbackDays > 0) return fallbackDays;
  const start = parseDateSafe(startStr);
  const end = parseDateSafe(endStr);
  if (!start || !end) return null;
  const diffTime = end.getTime() - start.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
  return diffDays > 0 ? diffDays : null;
};

interface MyRequestsViewProps {
  user: UserProfile;
  requests: RequestRecord[];
  onRefresh: () => void;
  showToast?: (msg: string) => void;
}

export const MyRequestsView: React.FC<MyRequestsViewProps> = ({
  user,
  requests,
  onRefresh,
  showToast
}) => {
  const [selectedQR, setSelectedQR] = useState<RequestRecord | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<RequestRecord | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Estado para el modal de confirmación de borrado/cancelación
  const [deleteModalPass, setDeleteModalPass] = useState<RequestRecord | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'aprobado':
        return (
          <span className="status aprobado">
            <CheckCircle2 size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> 100% Aprobado
          </span>
        );
      case 'aprobado_jefe':
        return <span className="status pendiente">Vo.Bo. Jefe (Falta Seg. Ind. y RH)</span>;
      case 'aprobado_seguridad':
        return <span className="status pendiente">Vo.Bo. Seg. Ind. (Falta RH)</span>;
      case 'aprobado_rh':
        return <span className="status pendiente">Vo.Bo. RH (Falta Jefe)</span>;
      case 'en_proceso':
        return (
          <span className="status pendiente" style={{ background: '#e0f2fe', color: '#0369a1' }}>
            En atención por Cuadrilla
          </span>
        );
      case 'terminado':
        return (
          <span className="status aprobado" style={{ background: '#dcfce7', color: '#15803d' }}>
            <CheckCircle2 size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> Tarea Terminada
          </span>
        );
      case 'rechazado':
      case 'rechazado_jefe':
      case 'rechazado_seguridad':
      case 'rechazado_rh':
        return (
          <span className="status rechazado">
            <XCircle size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> Rechazado / Cancelado
          </span>
        );
      default:
        return (
          <span className="status pendiente">
            <Clock size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> Pendiente
          </span>
        );
    }
  };

  const handleOpenQR = (req: RequestRecord) => {
    setSelectedQR({
      ...req,
      applicant_name: user.full_name,
      applicant_payroll: user.payroll_number,
      applicant_department: user.department
    });
  };

  // Abre el modal de confirmación de borrado
  const handleCancelRequest = (req: RequestRecord) => {
    setDeleteModalPass(req);
  };

  // Ejecución segura de eliminación o cancelación confirmada
  const handleConfirmDeletePass = async () => {
    if (!deleteModalPass) return;
    setDeleting(true);
    setCancellingId(deleteModalPass.id);
    const folio = deleteModalPass.id.slice(0, 8).toUpperCase();
    const isApproved = deleteModalPass.status === 'aprobado';

    try {
      // 1. Intentar DELETE directo en la base de datos
      const { error: delError } = await supabase
        .from('requests')
        .delete()
        .eq('id', deleteModalPass.id);

      if (delError) {
        console.warn('DELETE directo restringido por RLS, procediendo con cancelación lógica y liberación:', delError);
        // Fallback: Si la política RLS bloquea DELETE duro, marcamos como cancelado y liberamos asiento
        const { error: updError } = await supabase
          .from('requests')
          .update({
            status: 'rechazado',
            departure_seat: null,
            form: {
              ...(deleteModalPass.form || {}),
              departure_seat: null,
              cancelled_by_user: true,
              cancelled_at: new Date().toISOString(),
              cancellation_reason: isApproved
                ? 'Pase de salida autorizado borrado por el colaborador (cambio de ruta / corrección)'
                : 'Solicitud cancelada por el colaborador'
            }
          })
          .eq('id', deleteModalPass.id);

        if (updError) {
          showToast?.('Error al eliminar el pase: ' + updError.message);
          return;
        }
      }

      showToast?.(
        isApproved
          ? `Pase de salida autorizado #${folio} borrado exitosamente`
          : `Solicitud #${folio} cancelada exitosamente`
      );

      const deletedId = deleteModalPass.id;
      setDeleteModalPass(null);
      if (selectedDetail?.id === deletedId) {
        setSelectedDetail(null);
      }
      if (selectedQR?.id === deletedId) {
        setSelectedQR(null);
      }
      onRefresh();
    } catch {
      showToast?.('Error de conexión al procesar la eliminación');
    } finally {
      setDeleting(false);
      setCancellingId(null);
    }
  };

  return (
    <div>
      <div
        className="section-head"
        style={{
          marginBottom: 16,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12
        }}
      >
        <div>
          <h2>Mis solicitudes registradas</h2>
          <p>Consulta el estado de autorización de tus pases de salida y reportes.</p>
        </div>
      </div>

      {/* Indicador / Tip de deslizamiento interactivo (React Bits Swipe Row) */}
      {requests.length > 0 && (
        <div className="swipe-info-hint">
          <Info size={15} color="#563098" />
          <span>
            <strong>Función deslizable:</strong> Arrastra cualquier fila hacia la izquierda con el mouse o desliza con el dedo para <strong>Ver tu Pase QR</strong>, consultar el <strong>Detalle de firmas</strong> o <strong>Cancelar</strong> solicitudes pendientes.
          </span>
        </div>
      )}

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {requests.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
            <FileText size={40} style={{ opacity: 0.5, margin: '0 auto 12px' }} />
            <p>No tienes solicitudes registradas aún.</p>
          </div>
        ) : (
          <div className="swipe-table-container">
            {/* Encabezados de la tabla (4 columnas oficiales) */}
            <div className="swipe-table-header">
              <div className="col-tipo">TIPO</div>
              <div className="col-periodo">PERIODO / UBICACIÓN</div>
              <div className="col-estado">ESTADO</div>
              <div className="col-qr">PASE DE SALIDA QR</div>
            </div>

            {/* Lista de filas deslizables estilo React Bits Swipe Row */}
            <div className="swipe-rows-list">
              {requests.map(req => {
                const isApproved = req.status === 'aprobado';
                const isExitPass = req.type === 'descanso' || req.type === 'salida';
                const canCancel =
                  req.status === 'pendiente' ||
                  req.status === 'aprobado_jefe' ||
                  req.status === 'aprobado_seguridad' ||
                  req.status === 'aprobado_rh';

                // Definición de acciones contextuales al deslizar
                let actionsNode: React.ReactNode;
                let actionWidth = 140;

                if (isApproved && isExitPass) {
                  actionWidth = 230;
                  actionsNode = (
                    <div className="swipe-actions-wrapper">
                      <button
                        type="button"
                        className="swipe-action-item qr"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenQR(req);
                        }}
                        title="Abrir Pase de Salida con Código QR"
                      >
                        <div className="swipe-action-icon-box">
                          <QrCode size={18} color="#fff" />
                        </div>
                        <span className="swipe-action-label">Ver Pase QR</span>
                      </button>
                      <button
                        type="button"
                        className="swipe-action-item cancel"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteModalPass(req);
                        }}
                        disabled={cancellingId === req.id}
                        title="Borrar pase de salida autorizado por error o cambio de ruta"
                      >
                        <div className="swipe-action-icon-box">
                          <Trash2 size={17} color="#fff" />
                        </div>
                        <span className="swipe-action-label">Borrar Pase</span>
                      </button>
                    </div>
                  );
                } else if (canCancel) {
                  actionWidth = 195;
                  actionsNode = (
                    <div className="swipe-actions-wrapper">
                      <button
                        type="button"
                        className="swipe-action-item detail"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedDetail(req);
                        }}
                        title="Ver seguimiento y firmas de autorización"
                      >
                        <div className="swipe-action-icon-box">
                          <Eye size={17} color="#fff" />
                        </div>
                        <span className="swipe-action-label">Detalle</span>
                      </button>
                      <button
                        type="button"
                        className="swipe-action-item cancel"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCancelRequest(req);
                        }}
                        disabled={cancellingId === req.id}
                        title="Cancelar solicitud por error o cambio de fecha"
                      >
                        <div className="swipe-action-icon-box">
                          <Trash2 size={17} color="#fff" />
                        </div>
                        <span className="swipe-action-label">Cancelar</span>
                      </button>
                    </div>
                  );
                } else {
                  actionWidth = 120;
                  actionsNode = (
                    <div className="swipe-actions-wrapper">
                      <button
                        type="button"
                        className="swipe-action-item detail"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedDetail(req);
                        }}
                        title="Consultar detalles del trámite"
                      >
                        <div className="swipe-action-icon-box">
                          <Eye size={17} color="#fff" />
                        </div>
                        <span className="swipe-action-label">Detalle</span>
                      </button>
                    </div>
                  );
                }

                return (
                  <SwipeRow
                    key={req.id}
                    actions={actionsNode}
                    actionWidth={actionWidth}
                  >
                    {/* Celda 1: Tipo */}
                    <div className="col-tipo">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 10,
                            background: isExitPass ? 'rgba(86, 48, 152, 0.08)' : 'rgba(12, 36, 116, 0.08)',
                            display: 'grid',
                            placeItems: 'center',
                            flexShrink: 0
                          }}
                        >
                          {isExitPass ? <FileText size={18} color="#563098" /> : <Wrench size={18} color="#0c2474" />}
                        </div>
                        <div>
                          <strong style={{ fontSize: 13, color: '#0f172a' }}>
                            {isExitPass ? 'Pase de salida' : 'Mantenimiento'}
                          </strong>
                          {req.form?.is_last_minute && (
                            <div style={{ marginTop: 2 }}>
                              <span style={{ background: '#fef3c7', color: '#92400e', border: '1px solid #f59e0b', borderRadius: 4, padding: '1px 5px', fontSize: 9.5, fontWeight: 900, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                <Zap size={10} /> Salida Momentánea
                              </span>
                            </div>
                          )}
                          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                            {new Date(req.created_at).toLocaleDateString('es-MX')}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Celda 2: Periodo / Ubicación */}
                    <div className="col-periodo">
                      {isExitPass ? (
                        <div>
                          <div style={{ fontSize: 13 }}>
                            <strong>{req.start_date || 'N/A'}</strong> al <strong>{req.return_date || 'N/A'}</strong>
                          </div>
                          {(req.destination || req.dropoff_location || req.form?.destination) && (
                            <div style={{ fontSize: 12, color: '#563098', fontWeight: 600, marginTop: 3 }}>
                              Destino: {req.destination || '---'} · Baja en: {req.dropoff_location || req.destination || '---'}
                            </div>
                          )}
                          {req.form?.return_pickup_location && req.form?.return_pickup_location !== req.dropoff_location && (
                            <div style={{ fontSize: 11, color: '#0369a1', marginTop: 2 }}>
                              Regreso aborda en: {req.form.return_pickup_location}
                            </div>
                          )}
                          {isApproved && (
                            <div style={{ marginTop: 4 }}>
                              {req.departure_seat || req.form?.departure_seat ? (
                                <span
                                  className="badge"
                                  style={{ background: '#e7fbe3', color: '#15803d', fontWeight: 800, fontSize: 11 }}
                                >
                                  <Bus size={12} style={{ marginRight: 3 }} /> Asiento #{req.departure_seat || req.form?.departure_seat}
                                </span>
                              ) : (
                                <span className="badge" style={{ background: '#fef3c7', color: '#b45309', fontSize: 10 }}>
                                  Asiento por asignar en Campamento
                                </span>
                              )}
                            </div>
                          )}
                          {req.form?.reason && (
                            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3 }}>
                              Motivo: {req.form.reason}
                            </div>
                          )}
                          {req.form?.important_note && (
                            <div style={{ fontSize: 11, color: '#b45309', fontWeight: 700, marginTop: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
                              <Zap size={11} /> {req.form.important_note}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div>
                          <strong style={{ fontSize: 13 }}>{req.location}</strong>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                            {req.description?.substring(0, 50)}...
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Celda 3: Estado */}
                    <div className="col-estado">
                      {getStatusBadge(req.status)}
                      {req.boarded_at && (
                        <div
                          style={{
                            marginTop: 4,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontSize: 11,
                            color: '#0d5e03',
                            fontWeight: 700
                          }}
                        >
                          <Bus size={13} /> Abordó: {new Date(req.boarded_at).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      )}
                    </div>

                    {/* Celda 4: Pase QR */}
                    <div className="col-qr">
                      {isExitPass ? (
                        isApproved ? (
                          <button
                            type="button"
                            className="btn primary btn-sm"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 14px' }}
                            onClick={() => handleOpenQR(req)}
                            title="Abrir Pase de Salida con Código QR"
                          >
                            <QrCode size={16} /> Ver Pase QR
                          </button>
                        ) : (
                          <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                            Disponible al aprobarse
                          </span>
                        )
                      ) : (
                        <span style={{ fontSize: 11, color: 'var(--muted)', fontStyle: 'italic' }}>
                          No aplica (Solo pases)
                        </span>
                      )}
                    </div>
                  </SwipeRow>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Modal oficial de Pase QR con Tarjeta 3D Flip */}
      {selectedQR && (
        <QRModal request={selectedQR} onClose={() => setSelectedQR(null)} />
      )}

      {/* Modal de Detalle y Seguimiento de Autorización */}
      {/* Modal de Detalle y Seguimiento de Autorización (Diseño sólido de alto contraste) */}
      {selectedDetail && (
        <div className="modal-backdrop" onClick={() => setSelectedDetail(null)}>
          <div
            className="request-detail-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Encabezado del Modal */}
            <div className="detail-modal-header">
              <div>
                <span className="detail-folio-badge">
                  FOLIO #{selectedDetail.id.slice(0, 8).toUpperCase()}
                </span>
                <h3 className="detail-modal-title">
                  {selectedDetail.type === 'descanso' || selectedDetail.type === 'salida'
                    ? 'Detalle de Pase de Salida'
                    : 'Detalle de Reporte de Mantenimiento'}
                </h3>
              </div>
              <button
                type="button"
                className="detail-close-btn"
                onClick={() => setSelectedDetail(null)}
                title="Cerrar ventana"
              >
                <X size={18} />
              </button>
            </div>

            {/* Banner de Estatus Actual */}
            <div className="detail-status-banner">
              <span className="detail-status-label">Estado actual del trámite:</span>
              <div>{getStatusBadge(selectedDetail.status)}</div>
            </div>

            {/* Periodo de Descanso y Validación de Fechas */}
            {(selectedDetail.type === 'descanso' || selectedDetail.type === 'salida') && (() => {
              const daysCount = getDaysDifference(selectedDetail.start_date, selectedDetail.return_date, selectedDetail.days);
              const isDetailCancellable =
                selectedDetail.status === 'pendiente' ||
                selectedDetail.status === 'aprobado_jefe' ||
                selectedDetail.status === 'aprobado_seguridad' ||
                selectedDetail.status === 'aprobado_rh';

              return (
                <div className="detail-period-card">
                  <div className="detail-period-header">
                    <div className="detail-period-title">
                      <CalendarRange size={18} color="#563098" />
                      <span>Periodo de Descanso Programado</span>
                    </div>
                    {daysCount && (
                      <span className="detail-period-days-badge">
                        {daysCount} {daysCount === 1 ? 'Día' : 'Días'} de descanso
                      </span>
                    )}
                  </div>

                  {/* Bloque visual de fechas de Salida y Regreso */}
                  <div className="detail-period-dates">
                    <div className="detail-date-box departure">
                      <div className="detail-date-sub">Salida de la Unidad</div>
                      <div className="detail-date-main">{formatDateFriendly(selectedDetail.start_date)}</div>
                      <div className="detail-date-tag">Fecha: {selectedDetail.start_date || 'No especificada'}</div>
                    </div>

                    <div className="detail-date-divider">
                      <ArrowRight size={17} color="#563098" />
                    </div>

                    <div className="detail-date-box return">
                      <div className="detail-date-sub">Regreso a la Unidad</div>
                      <div className="detail-date-main">{formatDateFriendly(selectedDetail.return_date)}</div>
                      <div className="detail-date-tag">Fecha: {selectedDetail.return_date || 'No especificada'}</div>
                    </div>
                  </div>

                  {/* Alerta de Verificación de Fechas por si se equivocó */}
                  <div className={`detail-date-notice ${isDetailCancellable ? 'warning' : 'info'}`}>
                    <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                    <div>
                      <strong>¿Tus fechas coinciden con tu rol de descanso?</strong>
                      <p>
                        {isDetailCancellable ? (
                          <>
                            Verifica atentamente tus fechas de salida y regreso. Si te equivocaste de fecha o tu rol cambió, puedes <strong>cancelar esta solicitud</strong> abajo con el botón rojo mientras esté en trámite y volver a registrarla con las fechas correctas.
                          </>
                        ) : selectedDetail.status === 'aprobado' ? (
                          <>
                            Este pase ya fue <strong>autorizado oficialmente</strong>. Si existe un error en tus fechas, acércate directamente con tu Supervisor o con Recursos Humanos para el ajuste.
                          </>
                        ) : (
                          <>
                            Esta solicitud ya está concluida o cancelada. Si necesitas salir en otra fecha, genera una nueva solicitud.
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Metadatos adicionales de rotación y motivo */}
                  <div className="detail-period-meta">
                    <div className="detail-period-meta-item">
                      <span className="meta-label">Motivo:</span>
                      <span className="meta-value">{selectedDetail.form?.reason || 'Descanso programado'}</span>
                    </div>
                    <div className="detail-period-meta-item">
                      <span className="meta-label">Rotación / Turno:</span>
                      <span className="meta-value">
                        {selectedDetail.form?.rotation || user.rotation || 'A'}
                      </span>
                    </div>
                    {selectedDetail.form?.substitute && (
                      <div className="detail-period-meta-item">
                        <span className="meta-label">Cubre turno:</span>
                        <span className="meta-value">{selectedDetail.form.substitute}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Cadena de Firmas Jerárquicas con Stepper Visual */}
            {(selectedDetail.type === 'descanso' || selectedDetail.type === 'salida') && (
              <div className="detail-stepper-card">
                <div className="detail-stepper-header">
                  <ShieldCheck size={16} color="#563098" />
                  <span>Cadena de Autorizaciones Requeridas</span>
                </div>
                <div className="detail-stepper-list">
                  {/* Paso 1: Jefe Directo */}
                  <div className="detail-step-item">
                    <div className="detail-step-left">
                      <div className="detail-step-icon">
                        <UserCheck size={15} color="#563098" />
                      </div>
                      <span>1. Vo.Bo. Jefe Directo</span>
                    </div>
                    {['aprobado_jefe', 'aprobado_seguridad', 'aprobado_rh', 'aprobado'].includes(selectedDetail.status) ? (
                      <span className="badge" style={{ background: '#dcfce7', color: '#15803d', fontWeight: 800 }}>
                        ✓ Autorizado
                      </span>
                    ) : selectedDetail.status === 'rechazado_jefe' ? (
                      <span className="badge" style={{ background: '#fee2e2', color: '#dc2626', fontWeight: 800 }}>
                        ✕ Rechazado
                      </span>
                    ) : (
                      <span className="badge" style={{ background: '#fef3c7', color: '#b45309', fontWeight: 700 }}>
                        ⏳ En espera...
                      </span>
                    )}
                  </div>

                  {/* Paso 2: Seguridad Industrial */}
                  <div className="detail-step-item">
                    <div className="detail-step-left">
                      <div className="detail-step-icon">
                        <ShieldCheck size={15} color="#563098" />
                      </div>
                      <span>2. Vo.Bo. Seguridad Industrial</span>
                    </div>
                    {['aprobado_seguridad', 'aprobado_rh', 'aprobado'].includes(selectedDetail.status) ? (
                      <span className="badge" style={{ background: '#dcfce7', color: '#15803d', fontWeight: 800 }}>
                        ✓ Autorizado
                      </span>
                    ) : selectedDetail.status === 'rechazado_seguridad' ? (
                      <span className="badge" style={{ background: '#fee2e2', color: '#dc2626', fontWeight: 800 }}>
                        ✕ Rechazado
                      </span>
                    ) : selectedDetail.status === 'aprobado_jefe' ? (
                      <span className="badge" style={{ background: '#fef3c7', color: '#b45309', fontWeight: 700 }}>
                        ⏳ En revisión...
                      </span>
                    ) : (
                      <span className="badge" style={{ background: '#f1f5f9', color: '#94a3b8', fontWeight: 600 }}>
                        Pendiente paso 1
                      </span>
                    )}
                  </div>

                  {/* Paso 3: Recursos Humanos */}
                  <div className="detail-step-item">
                    <div className="detail-step-left">
                      <div className="detail-step-icon">
                        <Building2 size={15} color="#563098" />
                      </div>
                      <span>3. Vo.Bo. Recursos Humanos</span>
                    </div>
                    {selectedDetail.status === 'aprobado' ? (
                      <span className="badge" style={{ background: '#dcfce7', color: '#15803d', fontWeight: 800 }}>
                        ✓ Autorizado (Final)
                      </span>
                    ) : selectedDetail.status === 'rechazado_rh' ? (
                      <span className="badge" style={{ background: '#fee2e2', color: '#dc2626', fontWeight: 800 }}>
                        ✕ Rechazado
                      </span>
                    ) : (
                      <span className="badge" style={{ background: '#f1f5f9', color: '#94a3b8', fontWeight: 600 }}>
                        Pendiente
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Información del Itinerario o Falla en Tarjetas Cuadriculadas */}
            <div className="detail-info-grid">
              {selectedDetail.type === 'descanso' || selectedDetail.type === 'salida' ? (
                <>
                  <div className="detail-info-item">
                    <div className="detail-info-label">Duración y Turno</div>
                    <div className="detail-info-value">
                      {getDaysDifference(selectedDetail.start_date, selectedDetail.return_date, selectedDetail.days)
                        ? `${getDaysDifference(selectedDetail.start_date, selectedDetail.return_date, selectedDetail.days)} días naturales`
                        : 'Periodo programado'}{' '}
                      · Rol {selectedDetail.form?.rotation || user.rotation || 'A'}
                    </div>
                  </div>

                  <div className="detail-info-item">
                    <div className="detail-info-label">Destino y Parada</div>
                    <div className="detail-info-value">
                      {selectedDetail.destination || 'N/A'} · Baja en:{' '}
                      {selectedDetail.dropoff_location || selectedDetail.destination || 'N/A'}
                    </div>
                  </div>

                  <div className="detail-info-item">
                    <div className="detail-info-label">Asiento en Camión</div>
                    <div className="detail-info-value">
                      {selectedDetail.departure_seat ? (
                        <span className="badge" style={{ background: '#e7fbe3', color: '#15803d', fontWeight: 800 }}>
                          <Bus size={12} style={{ marginRight: 4 }} /> Asiento #{selectedDetail.departure_seat}
                        </span>
                      ) : (
                        <span className="badge" style={{ background: '#fef3c7', color: '#b45309' }}>
                          Por asignar en Campamento
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="detail-info-item">
                    <div className="detail-info-label">Punto de Retorno</div>
                    <div className="detail-info-value">
                      {selectedDetail.return_pickup_location ||
                        selectedDetail.form?.return_pickup_location ||
                        selectedDetail.dropoff_location ||
                        'Por confirmar'}
                    </div>
                  </div>

                  {selectedDetail.form?.reason && (
                    <div className="detail-info-item full-width">
                      <div className="detail-info-label">Motivo de Salida</div>
                      <div className="detail-info-value" style={{ fontWeight: 500, color: '#334155' }}>
                        {selectedDetail.form.reason}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="detail-info-item">
                    <div className="detail-info-label">Ubicación / Módulo</div>
                    <div className="detail-info-value">{selectedDetail.location}</div>
                  </div>

                  <div className="detail-info-item">
                    <div className="detail-info-label">Nivel de Prioridad</div>
                    <div className="detail-info-value" style={{ textTransform: 'capitalize' }}>
                      {selectedDetail.priority || 'Normal'}
                    </div>
                  </div>

                  <div className="detail-info-item full-width">
                    <div className="detail-info-label">Descripción de la Falla</div>
                    <div className="detail-info-value" style={{ fontWeight: 500, color: '#334155' }}>
                      {selectedDetail.description}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Acciones del Modal */}
            <div className="detail-modal-footer">
              {(selectedDetail.status === 'pendiente' ||
                selectedDetail.status === 'aprobado_jefe' ||
                selectedDetail.status === 'aprobado_seguridad' ||
                selectedDetail.status === 'aprobado_rh') && (
                <button
                  type="button"
                  className="detail-cancel-btn"
                  onClick={() => handleCancelRequest(selectedDetail)}
                  disabled={cancellingId === selectedDetail.id}
                >
                  <Trash2 size={16} /> Cancelar Solicitud
                </button>
              )}

              {selectedDetail.status === 'aprobado' &&
                (selectedDetail.type === 'descanso' || selectedDetail.type === 'salida') && (
                  <>
                    <button
                      type="button"
                      className="btn primary"
                      style={{ gap: 6, padding: '8px 18px', borderRadius: 10 }}
                      onClick={() => {
                        const req = selectedDetail;
                        setSelectedDetail(null);
                        handleOpenQR(req);
                      }}
                    >
                      <QrCode size={16} /> Ver Pase QR Oficial
                    </button>

                    <button
                      type="button"
                      className="detail-cancel-btn"
                      style={{
                        background: '#fee2e2',
                        color: '#b91c1c',
                        border: '1px solid #fca5a5'
                      }}
                      onClick={() => setDeleteModalPass(selectedDetail)}
                      title="Borrar pase de salida autorizado por error o cambio de ruta"
                    >
                      <Trash2 size={16} /> Borrar Pase Autorizado
                    </button>
                  </>
                )}

              <button
                type="button"
                className="detail-close-action-btn"
                onClick={() => setSelectedDetail(null)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmación Oficial: ¿QUIERES BORRAR TU PASE DE SALIDA AUTORIZADO? */}
      {deleteModalPass && (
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
            zIndex: 99999,
            padding: '16px'
          }}
          onClick={() => !deleting && setDeleteModalPass(null)}
        >
          <div
            className="modal-card"
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              width: '100%',
              maxWidth: '500px',
              boxShadow: '0 25px 60px -15px rgba(15, 23, 42, 0.45)',
              overflow: 'hidden',
              border: '1px solid #fecaca',
              animation: 'fadeIn 0.2s ease-out',
              color: '#0f172a'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header con icono de alerta */}
            <div
              style={{
                background: 'linear-gradient(135deg, #b91c1c 0%, #7f1d1d 100%)',
                color: '#ffffff',
                padding: '20px 24px',
                display: 'flex',
                alignItems: 'center',
                gap: 14
              }}
            >
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: '12px',
                  background: 'rgba(255, 255, 255, 0.2)',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0
                }}
              >
                <AlertTriangle size={24} color="#ffffff" />
              </div>
              <div>
                <h3
                  style={{
                    margin: 0,
                    fontSize: '15.5px',
                    fontWeight: 800,
                    letterSpacing: '0.02em',
                    lineHeight: 1.25,
                    textTransform: 'uppercase'
                  }}
                >
                  {deleteModalPass.status === 'aprobado'
                    ? '¿QUIERES BORRAR TU PASE DE SALIDA AUTORIZADO?'
                    : '¿QUIERES CANCELAR ESTA SOLICITUD?'}
                </h3>
                <span style={{ fontSize: '12px', opacity: 0.9 }}>
                  Folio: #{deleteModalPass.id.slice(0, 8).toUpperCase()}
                </span>
              </div>
            </div>

            {/* Contenido / Resumen del pase a eliminar */}
            <div style={{ padding: '22px 24px', fontSize: '13.5px', color: '#334155' }}>
              <div
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fee2e2',
                  borderRadius: '12px',
                  padding: '14px 16px',
                  marginBottom: '16px'
                }}
              >
                <div style={{ display: 'grid', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: '#64748b', fontSize: '12.5px' }}>Estado actual:</span>
                    <div>{getStatusBadge(deleteModalPass.status)}</div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b', fontSize: '12.5px' }}>Periodo:</span>
                    <strong>{deleteModalPass.start_date || 'N/A'} al {deleteModalPass.return_date || 'N/A'}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748b', fontSize: '12.5px' }}>Destino / Bajada:</span>
                    <strong>{deleteModalPass.destination || deleteModalPass.dropoff_location || 'No especificado'}</strong>
                  </div>
                  {(deleteModalPass.departure_seat || deleteModalPass.form?.departure_seat) && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b', fontSize: '12.5px' }}>Asiento Asignado:</span>
                      <strong style={{ color: '#b91c1c' }}>
                        Asiento #{deleteModalPass.departure_seat || deleteModalPass.form?.departure_seat}
                      </strong>
                    </div>
                  )}
                  {deleteModalPass.form?.reason && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b', fontSize: '12.5px' }}>Motivo:</span>
                      <span>{deleteModalPass.form.reason}</span>
                    </div>
                  )}
                </div>
              </div>

              <p style={{ margin: '0 0 10px 0', lineHeight: 1.5, color: '#334155' }}>
                Si hubo algún error en tus fechas, destino, o de último minuto necesitas tomar otra ruta o corregir tus datos, al borrar este pase se liberará tu asiento y podrás generar una nueva solicitud de inmediato.
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: 0, fontSize: '12px', color: '#b91c1c', fontWeight: 600 }}>
                <ShieldAlert size={14} style={{ flexShrink: 0 }} />
                <span>Esta acción desactivará el código QR en Garita SEPMISA y liberará tu lugar en el transporte de personal.</span>
              </div>
            </div>

            {/* Botones de acción: Cancelar o Aceptar */}
            <div
              style={{
                padding: '16px 24px',
                background: '#f8fafc',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '12px'
              }}
            >
              <button
                type="button"
                className="btn ghost"
                style={{
                  padding: '9px 18px',
                  borderRadius: '10px',
                  fontWeight: 600,
                  fontSize: '13.5px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff'
                }}
                disabled={deleting}
                onClick={() => setDeleteModalPass(null)}
              >
                Cancelar
              </button>

              <button
                type="button"
                className="btn"
                style={{
                  background: '#dc2626',
                  color: '#ffffff',
                  border: 'none',
                  padding: '9px 20px',
                  borderRadius: '10px',
                  fontWeight: 700,
                  fontSize: '13.5px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  boxShadow: '0 4px 12px rgba(220, 38, 38, 0.3)',
                  cursor: 'pointer'
                }}
                disabled={deleting}
                onClick={handleConfirmDeletePass}
              >
                {deleting ? (
                  <>Borrando...</>
                ) : (
                  <>
                    <Trash2 size={16} /> Aceptar
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
