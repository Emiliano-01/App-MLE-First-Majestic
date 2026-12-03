import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  X,
  CheckCircle2,
  Bus,
  ShieldCheck,
  RotateCw,
  User,
  Calendar,
  MapPin,
  Building2,
  Sparkles,
  Zap
} from 'lucide-react';
import { RequestRecord, BUS_ROUTES } from '../types';
import { getActiveBusRoutes } from '../utils/routesManager';

interface QRModalProps {
  request: RequestRecord;
  onClose: () => void;
}

export const QRModal: React.FC<QRModalProps> = ({ request, onClose }) => {
  const [isFlipped, setIsFlipped] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0, gx: 50, gy: 50, glare: 0 });

  const activeRoutes = getActiveBusRoutes();
  const busRouteId = request.departure_bus || request.form?.departure_bus || request.form?.preferred_bus;
  const foundBus = activeRoutes.find(b => b.id === busRouteId) || BUS_ROUTES.find(b => b.id === busRouteId);
  const busName = foundBus
    ? `${foundBus.name} (${foundBus.outbound.day} ${foundBus.outbound.time})`
    : busRouteId === 'particular'
    ? 'Transporte Particular (Propio)'
    : 'Por asignar en Campamento';

  const returnBusRouteId = request.return_bus || request.form?.return_bus;
  const foundReturnBus = activeRoutes.find(b => b.id === returnBusRouteId) || BUS_ROUTES.find(b => b.id === returnBusRouteId);
  const returnBusName = foundReturnBus
    ? `${foundReturnBus.name} (${foundReturnBus.inbound.day} ${foundReturnBus.inbound.time})`
    : returnBusRouteId === 'particular'
    ? 'Transporte Particular (Propio)'
    : busName;

  const seatNumber = request.departure_seat || request.form?.departure_seat;
  const returnSeatNumber = request.return_seat || request.form?.return_seat;
  const destination = request.destination || request.form?.destination || 'Durango';
  const dropoff = request.dropoff_location || request.form?.dropoff_location || destination;
  const returnPickup = request.return_pickup_location || request.form?.return_pickup_location || dropoff;

  const applicantName = request.applicant_name || request.form?.applicant_name || 'Colaborador';
  const applicantPayroll = request.applicant_payroll || request.form?.payroll || 'S/N';
  const applicantDepartment = request.applicant_department || request.form?.department || request.department || 'Mina';
  const applicantPosition = request.applicant_position || request.form?.position || 'Operador';
  const isLastMinute = !!(request.form?.is_last_minute || request.form?.important_note);
  const importantNote = request.form?.important_note || '';

  // El código QR es exclusivamente para pases de salida
  if (request.type !== 'descanso' && request.type !== 'salida') {
    return null;
  }

  // Payload que leerá el guardia de SEPMISA
  const qrData = JSON.stringify({
    id: request.id,
    t: 'salida',
    p: applicantPayroll,
    n: applicantName,
    d: applicantDepartment,
    s: request.status,
    r: request.return_date || request.form?.return_date || '',
    b: busName,
    as: seatNumber ? `Asiento #${seatNumber}` : 'Pendiente',
    ret_b: returnBusName,
    ret_as: returnSeatNumber ? `Asiento #${returnSeatNumber}` : null,
    drop: dropoff,
    ret: returnPickup,
    lm: isLastMinute,
    note: importantNote
  });

  // Efecto de inclinación 3D y brillo reactivo al cursor (inspirado en React Bits)
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
    const py = Math.min(Math.max((e.clientY - rect.top) / rect.height, 0), 1);
    const tiltMax = 7;
    const tiltX = (0.5 - py) * 2 * tiltMax;
    const tiltY = (px - 0.5) * 2 * tiltMax;
    setTilt({
      x: tiltX,
      y: tiltY,
      gx: px * 100,
      gy: py * 100,
      glare: 1
    });
  };

  const handlePointerLeave = () => {
    setTilt({ x: 0, y: 0, gx: 50, gy: 50, glare: 0 });
  };

  const cardTransformStyle = {
    transform: `${isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)'} rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
    ['--glare-x' as any]: `${tilt.gx}%`,
    ['--glare-y' as any]: `${tilt.gy}%`,
    ['--glare-opacity' as any]: tilt.glare
  } as React.CSSProperties;

  return (
    <div className="qr-modal-overlay" onClick={onClose}>
      <div className="qr-modal-wrapper" onClick={e => e.stopPropagation()}>
        {/* Botón Cerrar */}
        <button className="qr-modal-close-btn" onClick={onClose} title="Cerrar ventana">
          <X size={18} />
        </button>

        {/* 3D Flip Card Container */}
        <div className="qr-flip-container">
          <div
            className={`qr-flip-card ${isFlipped ? 'flipped' : ''}`}
            style={cardTransformStyle}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onClick={() => setIsFlipped(!isFlipped)}
          >
            {/* Capa de Brillo Reactivo (Sheen Glare) */}
            <div className="qr-flip-glare" />

            {/* ========================================================
                CARA FRONTAL: CÓDIGO QR Y CONTROL DE ABORDAJE
               ======================================================== */}
            <div className="qr-flip-face qr-flip-face--front">
              {/* Encabezado Frontal */}
              <div className="qr-card-topbar">
                <div className="qr-brand-mini">
                  <img src={`${import.meta.env.BASE_URL}logo-official.png`} alt="First Majestic" />
                  <div>
                    <strong>MINERA LA ENCANTADA</strong>
                  </div>
                </div>
                <span className="qr-badge-authorized">
                  <ShieldCheck size={13} /> Autorizado
                </span>
              </div>

              {/* Título */}
              <div className="qr-card-title-box">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                  <h3>{isLastMinute ? 'Pase de Salida Momentánea' : 'Pase de Salida Digital'}</h3>
                  {isLastMinute && (
                    <span
                      style={{
                        background: '#fef3c7',
                        color: '#92400e',
                        border: '1px solid #f59e0b',
                        padding: '1px 6px',
                        borderRadius: 6,
                        fontSize: 10,
                        fontWeight: 900,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3
                      }}
                    >
                      <Zap size={10} /> Última Hora
                    </span>
                  )}
                </div>
                <p>Presenta este código ante vigilancia <strong>SEPMISA</strong> para abordar en garita o reingresar.</p>
              </div>

              {/* Banner visual si es salida momentánea / última hora */}
              {isLastMinute && (
                <div
                  style={{
                    background: '#fffbeb',
                    border: '1.5px solid #f59e0b',
                    borderRadius: 8,
                    padding: '6px 12px',
                    margin: '6px 12px',
                    textAlign: 'center',
                    boxShadow: '0 2px 6px rgba(245, 158, 11, 0.18)'
                  }}
                >
                  <div style={{ color: '#92400e', fontWeight: 900, fontSize: 11.5, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                    <Zap size={13} color="#d97706" />
                    <span>NOTA DE SALIDA MOMENTÁNEA</span>
                  </div>
                  <div style={{ color: '#78350f', fontSize: 10.5, fontWeight: 700, marginTop: 2 }}>
                    {importantNote || 'Registrado de última hora por Campamento'}
                  </div>
                </div>
              )}

              {/* Código QR Oficial */}
              <div className="qr-canvas-box">
                <QRCodeSVG
                  value={qrData}
                  size={190}
                  level="H"
                  includeMargin={true}
                  imageSettings={{
                    src: `${import.meta.env.BASE_URL}logo-official.png`,
                    x: undefined,
                    y: undefined,
                    height: 32,
                    width: 32,
                    excavate: true
                  }}
                />
              </div>

              {/* Tira Resumen Rápida */}
              <div className="qr-quick-strip">
                <div className="qr-quick-row">
                  <span className="qr-quick-label">Colaborador:</span>
                  <span className="qr-quick-val">{applicantName} ({applicantPayroll})</span>
                </div>
                <div className="qr-quick-row">
                  <span className="qr-quick-label">Transporte Salida:</span>
                  <span className="qr-quick-val" style={{ color: '#0369a1' }}>{busName}</span>
                </div>
                <div className="qr-quick-row">
                  <span className="qr-quick-label">Asiento Salida:</span>
                  <span className={seatNumber ? 'qr-seat-highlight' : 'qr-quick-val'} style={!seatNumber ? { color: '#d97706' } : {}}>
                    {seatNumber ? `Asiento #${seatNumber}` : 'Por asignar'}
                  </span>
                </div>
                {returnSeatNumber && (
                  <div className="qr-quick-row" style={{ borderTop: '1px dashed #cbd5e1', paddingTop: 4, marginTop: 4 }}>
                    <span className="qr-quick-label">Asiento Regreso:</span>
                    <span className="qr-seat-highlight" style={{ background: '#dcfce7', color: '#15803d', borderColor: '#86efac' }}>
                      Asiento #{returnSeatNumber}
                    </span>
                  </div>
                )}
              </div>

              {/* Pista interactiva de giro */}
              <div className="qr-flip-hint">
                <RotateCw size={13} className="flip-icon-spin" />
                <span>Toca la tarjeta para ver los datos completos</span>
              </div>
            </div>

            {/* ========================================================
                CARA TRASERA: DATOS COMPLETOS Y VALIDACIONES JERÁRQUICAS
               ======================================================== */}
            <div className="qr-flip-face qr-flip-face--back">
              {/* Encabezado Reverso */}
              <div className="qr-back-header">
                <div className="qr-brand-mini">
                  <img src={`${import.meta.env.BASE_URL}logo-official.png`} alt="First Majestic" />
                  <strong>DATOS DEL PASE</strong>
                </div>
                <span className="qr-back-folio">FOLIO #{request.id.slice(0, 8).toUpperCase()}</span>
              </div>

              {/* Sección 0: Nota de Salida Momentánea */}
              {isLastMinute && (
                <div className="qr-back-section" style={{ background: '#fffdf5', border: '1.5px solid #fde68a', borderRadius: 8, padding: '8px 10px', marginBottom: 8 }}>
                  <div className="qr-back-section-title" style={{ color: '#92400e', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Zap size={13} color="#d97706" /> Nota Oficial de Campamento (Último Momento)
                  </div>
                  <strong style={{ color: '#78350f', fontSize: 11.5, display: 'block', marginTop: 3 }}>
                    {importantNote || 'Salida Momentánea autorizada de última hora por Campamento'}
                  </strong>
                </div>
              )}

              {/* Sección 1: Datos del Trabajador */}
              <div className="qr-back-section">
                <div className="qr-back-section-title">
                  <User size={12} /> Información del Colaborador
                </div>
                <div className="qr-back-grid">
                  <div className="qr-back-item full">
                    <span>Nombre completo</span>
                    <strong>{applicantName}</strong>
                  </div>
                  <div className="qr-back-item">
                    <span>Nómina</span>
                    <strong>{applicantPayroll}</strong>
                  </div>
                  <div className="qr-back-item">
                    <span>Departamento</span>
                    <strong>{applicantDepartment}</strong>
                  </div>
                  {applicantPosition && (
                    <div className="qr-back-item full">
                      <span>Puesto</span>
                      <strong>{applicantPosition}</strong>
                    </div>
                  )}
                </div>
              </div>

              {/* Sección 2: Logística y Transporte */}
              <div className="qr-back-section">
                <div className="qr-back-section-title">
                  <Bus size={12} /> Logística y Asignación de Autobús
                </div>
                <div className="qr-back-grid">
                  <div className="qr-back-item full">
                    <span>Ruta de Autobús</span>
                    <strong style={{ color: '#0369a1' }}>{busName}</strong>
                  </div>
                  <div className="qr-back-item">
                    <span>Asiento Oficial</span>
                    <strong style={{ color: seatNumber ? '#15803d' : '#d97706' }}>
                      {seatNumber ? `Asiento #${seatNumber}` : 'Asignado en Campamento'}
                    </strong>
                  </div>
                  <div className="qr-back-item">
                    <span>Lugar de Bajada</span>
                    <strong style={{ color: '#0f172a' }}>{dropoff}</strong>
                  </div>
                  <div className="qr-back-item full">
                    <span>Aborda de regreso en</span>
                    <strong style={{ color: '#475569' }}>{returnPickup}</strong>
                  </div>
                </div>
              </div>

              {/* Sección 3: Fechas y Vigencia */}
              <div className="qr-back-section">
                <div className="qr-back-section-title">
                  <Calendar size={12} /> Vigencia del Pase
                </div>
                <div className="qr-back-grid">
                  <div className="qr-back-item">
                    <span>Fecha de Salida</span>
                    <strong>{request.start_date || 'Inmediata'}</strong>
                  </div>
                  <div className="qr-back-item">
                    <span>Fecha de Retorno</span>
                    <strong style={{ color: '#0b2559' }}>{request.return_date || request.form?.return_date || 'N/A'}</strong>
                  </div>
                </div>
              </div>

              {/* Sección 4: Cadena de 3 Firmas de Autorización */}
              <div className="qr-back-section" style={{ marginBottom: 4 }}>
                <div className="qr-back-section-title">
                  <ShieldCheck size={12} /> Firmas de Autorización
                </div>
                <div className="qr-signatures-row">
                  <div className="qr-signature-box">
                    <span className="qr-signature-role">Jefe Inmediato</span>
                    <span className="qr-signature-status">
                      <CheckCircle2 size={11} /> Autorizado
                    </span>
                  </div>
                  <div className="qr-signature-box">
                    <span className="qr-signature-role">Seg. Industrial</span>
                    <span className="qr-signature-status">
                      <CheckCircle2 size={11} /> Autorizado
                    </span>
                  </div>
                  <div className="qr-signature-box">
                    <span className="qr-signature-role">Rec. Humanos</span>
                    <span className="qr-signature-status">
                      <CheckCircle2 size={11} /> Autorizado
                    </span>
                  </div>
                </div>
              </div>

              {/* Pista interactiva para regresar al frente */}
              <div className="qr-flip-hint">
                <RotateCw size={13} className="flip-icon-spin" />
                <span>Toca la tarjeta para volver al código QR</span>
              </div>
            </div>
          </div>
        </div>

        {/* Botón de acción exterior para mayor accesibilidad */}
        <button
          type="button"
          className="qr-flip-action-btn"
          onClick={() => setIsFlipped(!isFlipped)}
        >
          <RotateCw size={15} />
          <span>{isFlipped ? 'Voltear y Ver Código QR' : 'Voltear y Ver Detalles del Pase'}</span>
        </button>
      </div>
    </div>
  );
};
