import React from 'react';
import {
  X,
  ShieldCheck,
  Lock,
  FileText,
  UserCheck,
  EyeOff,
  Building2,
  CheckCircle2,
  AlertCircle,
  Shield,
  QrCode
} from 'lucide-react';

interface PrivacyNoticeModalProps {
  onClose: () => void;
}

export const PrivacyNoticeModal: React.FC<PrivacyNoticeModalProps> = ({ onClose }) => {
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
          maxWidth: '720px',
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
        {/* ENCABEZADO INSTITUCIONAL */}
        <div
          style={{
            padding: '20px 24px',
            background: 'linear-gradient(135deg, #0b2559 0%, #03102b 100%)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                background: 'rgba(255, 255, 255, 0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#60a5fa'
              }}
            >
              <ShieldCheck size={26} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    background: '#1e3a8a',
                    color: '#93c5fd',
                    padding: '2px 8px',
                    borderRadius: 4
                  }}
                >
                  Cumplimiento LFPDPPP · México
                </span>
                <span style={{ fontSize: 11, color: '#94a3b8' }}>Versión 2.0 (2026)</span>
              </div>
              <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700, color: '#ffffff' }}>
                Aviso de Privacidad Integral
              </h2>
              <p style={{ margin: 0, fontSize: 12, color: '#cbd5e1', marginTop: 2 }}>
                Minera La Encantada, S.A. de C.V. · First Majestic Silver Corp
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
              justifyContent: 'center',
              transition: 'background 0.2s'
            }}
            title="Cerrar aviso"
          >
            <X size={18} />
          </button>
        </div>

        {/* CUERPO DEL AVISO CON SCROLL */}
        <div
          style={{
            padding: '24px',
            overflowY: 'auto',
            fontSize: '13.5px',
            lineHeight: 1.6,
            color: '#334155'
          }}
        >
          {/* BANNER DE INTRODUCCIÓN */}
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderLeft: '4px solid #0b2559',
              borderRadius: '8px',
              padding: '12px 16px',
              marginBottom: 20
            }}
          >
            <p style={{ margin: 0, fontSize: 12.5, color: '#475569' }}>
              En estricto apego a la <strong>Ley Federal de Protección de Datos Personales en Posesión de los Particulares (LFPDPPP)</strong> y su Reglamento, <strong>Minera La Encantada, S.A. de C.V.</strong>, subsidiaria de First Majestic Silver Corp, pone a disposición de sus colaboradores, personal contratista y usuarios autorizados el presente Aviso de Privacidad Integral relativo al uso del <strong>Portal Digital de Gestión de Salidas, Transporte y Campamento</strong>.
            </p>
          </div>

          {/* 1. RESPONSABLE */}
          <div style={{ marginBottom: 20 }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: '#0b2559', display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 6px 0' }}>
              <Building2 size={16} /> 1. Identidad y Domicilio del Responsable
            </h3>
            <p style={{ margin: 0 }}>
              El responsable del tratamiento de sus datos personales es <strong>Minera La Encantada, S.A. de C.V.</strong>, con domicilio operativo en Unidad Minera La Encantada, Municipio de Ocampo, Coahuila, México, a través de la Dirección de Recursos Humanos y la Gerencia General de la Unidad.
            </p>
          </div>

          {/* 2. DATOS RECABADOS */}
          <div style={{ marginBottom: 20 }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: '#0b2559', display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 6px 0' }}>
              <UserCheck size={16} /> 2. Datos Personales Recabados
            </h3>
            <p style={{ margin: '0 0 8px 0' }}>
              Para la correcta operación y validación de los pases de salida y servicios del portal, se recaban los siguientes datos de identificación y laborales:
            </p>
            <ul style={{ margin: 0, paddingLeft: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '4px 16px' }}>
              <li>Nombre completo del trabajador</li>
              <li>Número de nómina / Ficha interna</li>
              <li>Departamento y puesto de trabajo</li>
              <li>Correo institucional o de registro</li>
              <li>Fechas de periodo de descanso / salida</li>
              <li>Destino de traslado (Torreón, Durango, etc.)</li>
              <li>Asignación de autobús y asiento</li>
              <li>Registros de hora y fecha de abordaje (Garita)</li>
            </ul>
            <div
              style={{
                marginTop: 10,
                fontSize: 12,
                color: '#0369a1',
                background: '#f0f9ff',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid #bae6fd',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>
                <strong>Protección de Datos Sensibles:</strong> La plataforma <strong>no recaba datos patrimoniales, financieros ni biométricos invasivos</strong>. Los motivos médicos o de incapacidad se gestionan exclusivamente con RH y Servicio Médico bajo estricto secreto profesional.
              </span>
            </div>
          </div>

          {/* 3. FINALIDADES */}
          <div style={{ marginBottom: 20 }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: '#0b2559', display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 6px 0' }}>
              <FileText size={16} /> 3. Finalidades del Tratamiento
            </h3>
            <p style={{ margin: '0 0 6px 0' }}>Sus datos personales son tratados exclusivamente para las siguientes <strong>Finalidades Primarias</strong> necesarias para el servicio:</p>
            <ol style={{ margin: 0, paddingLeft: 20 }}>
              <li><strong>Gestión y Aprobación de Pases de Salida:</strong> Enrutamiento jerárquico automatizado para la revisión y visto bueno de su Jefe Inmediato, Seguridad Industrial y Recursos Humanos.</li>
              <li><strong>Logística y Asignación de Transporte:</strong> Reserva, control de capacidad y asignación de asientos en autobuses foráneos de la unidad minera (rutas Torreón, Durango y particulares).</li>
              <li><strong>Seguridad Patrimonial y Censo en Garita:</strong> Validación de abordaje y verificación de identidad mediante código QR en Garita Principal (SEPMISA) para salvaguardar la integridad de las personas e instalaciones.</li>
              <li><strong>Atención a Solicitudes de Campamento:</strong> Registro de reportes de mantenimiento y habitabilidad en dormitorios del complejo minero.</li>
            </ol>
            <p style={{ margin: '8px 0 0 0', fontSize: 12, color: '#64748b' }}>
              <em>Nota: Sus datos <strong>NO</strong> serán utilizados para prospección comercial, publicidad ni compartidos con empresas externas ajenas a la operación minera de First Majestic.</em>
            </p>
          </div>

          {/* 4. PRIVACIDAD POR DISEÑO */}
          <div style={{ marginBottom: 20 }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: '#0b2559', display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 6px 0' }}>
              <Lock size={16} /> 4. Medidas de Seguridad y Privacidad por Diseño
            </h3>
            <p style={{ margin: '0 0 8px 0' }}>
              La plataforma implementa estándares corporativos de ciberseguridad para garantizar la confidencialidad de la información:
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 10 }}>
              <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                <strong style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12.5, color: '#0f172a', marginBottom: 2 }}>
                  <Lock size={13} style={{ color: '#0c2474' }} />
                  Row Level Security (RLS en PostgreSQL)
                </strong>
                <span style={{ fontSize: 11.5, color: '#64748b' }}>
                  Cada supervisor únicamente puede consultar el personal de su propio departamento; ningún usuario puede ver información ajena a sus funciones.
                </span>
              </div>
              <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                <strong style={{ display: 'block', fontSize: 12.5, color: '#0f172a', marginBottom: 2 }}>
                  <EyeOff size={13} style={{ display: 'inline', marginRight: 4 }} />
                  Principio de Mínimo Privilegio en Garita
                </strong>
                <span style={{ fontSize: 11.5, color: '#64748b' }}>
                  El personal de seguridad SEPMISA únicamente visualiza confirmación de salida y número de autobús, protegiendo información personal o médica.
                </span>
              </div>
              <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                <strong style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12.5, color: '#0f172a', marginBottom: 2 }}>
                  <Shield size={13} style={{ color: '#15803d' }} />
                  Cifrado en Tránsito y Reposo
                </strong>
                <span style={{ fontSize: 11.5, color: '#64748b' }}>
                  Comunicaciones protegidas mediante HTTPS / TLS 1.3 y contraseñas cifradas con algoritmos de hashing no reversibles.
                </span>
              </div>
              <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                <strong style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12.5, color: '#0f172a', marginBottom: 2 }}>
                  <QrCode size={13} style={{ color: '#563098' }} />
                  Códigos QR Dinámicos
                </strong>
                <span style={{ fontSize: 11.5, color: '#64748b' }}>
                  Pases intransferibles vinculados exclusivamente a la nómina del colaborador para evitar falsificaciones o suplantaciones.
                </span>
              </div>
            </div>
          </div>

          {/* 5. DERECHOS ARCO */}
          <div style={{ marginBottom: 16 }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: '#0b2559', display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 6px 0' }}>
              <CheckCircle2 size={16} /> 5. Ejercicio de Derechos ARCO
            </h3>
            <p style={{ margin: '0 0 6px 0' }}>
              Usted tiene derecho a conocer qué datos personales tenemos de usted, para qué los utilizamos y las condiciones de su uso (<strong>Acceso</strong>); solicitar la corrección de su información en caso de que esté desactualizada, sea inexacta o incompleta (<strong>Rectificación</strong>); que la eliminemos de nuestros registros cuando considere que no está siendo utilizada conforme a los principios de ley (<strong>Cancelación</strong>); así como oponerse al uso de los mismos para fines específicos (<strong>Oposición</strong>).
            </p>
            <p style={{ margin: 0, fontSize: 12.5, color: '#475569' }}>
              Para el ejercicio de sus derechos ARCO, podrá acudir directamente a las oficinas de <strong>Recursos Humanos de Minera La Encantada</strong> o enviar su solicitud formal al correo institucional:{' '}
              <a href="mailto:recursoshumanos.mle@firstmajestic.com" style={{ color: '#0b2559', fontWeight: 600 }}>
                recursoshumanos.mle@firstmajestic.com
              </a>.
            </p>
          </div>

          {/* 6. MODIFICACIONES */}
          <div style={{ fontSize: 12, color: '#64748b', borderTop: '1px solid #e2e8f0', paddingTop: 12 }}>
            <strong>Modificaciones al Aviso de Privacidad:</strong> Minera La Encantada se reserva el derecho de efectuar en cualquier momento modificaciones o actualizaciones al presente aviso de privacidad, las cuales estarán disponibles para consulta en este mismo portal institucional.
          </div>
        </div>

        {/* PIE DEL MODAL CON BOTÓN DE CIERRE */}
        <div
          style={{
            padding: '14px 24px',
            background: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#64748b' }}>
            <ShieldCheck size={16} style={{ color: '#059669' }} />
            <span>Documento Oficial de Seguridad de la Información</span>
          </div>

          <button
            type="button"
            className="btn primary"
            onClick={onClose}
            style={{
              padding: '8px 20px',
              fontSize: 13,
              fontWeight: 600,
              borderRadius: 8
            }}
          >
            Entendido y Aceptado
          </button>
        </div>
      </div>
    </div>
  );
};
