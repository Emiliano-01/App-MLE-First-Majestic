import React, { useEffect } from 'react';
import {
  Bus,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Trash2,
  Info,
  ShieldAlert,
  X,
  Loader2
} from 'lucide-react';

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  message: string;
  notes?: string[];
  confirmText?: string;
  cancelText?: string;
  type?: 'primary' | 'success' | 'warning' | 'danger' | 'info';
  iconType?: 'bus' | 'check' | 'warning' | 'refresh' | 'trash' | 'info' | 'shield';
  isLoading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export const CorporateConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  subtitle,
  message,
  notes,
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  type = 'primary',
  iconType = 'check',
  isLoading = false,
  onConfirm,
  onCancel
}) => {
  // Manejo de tecla Escape para cerrar
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen) return null;

  // Icono minimalista según el tipo
  const renderIcon = () => {
    switch (iconType) {
      case 'bus':
        return <Bus size={26} className="text-[#0c2474]" />;
      case 'warning':
        return <AlertTriangle size={26} className="text-[#b45309]" />;
      case 'refresh':
        return <RotateCcw size={26} className="text-[#563098]" />;
      case 'trash':
        return <Trash2 size={26} className="text-[#b91c1c]" />;
      case 'shield':
        return <ShieldAlert size={26} className="text-[#0c2474]" />;
      case 'info':
        return <Info size={26} className="text-[#0369a1]" />;
      case 'check':
      default:
        return <CheckCircle2 size={26} className="text-[#15803d]" />;
    }
  };

  // Color de acento para la cabecera e icono
  const getHeaderTheme = () => {
    switch (type) {
      case 'danger':
        return {
          iconBg: 'rgba(239, 68, 68, 0.12)',
          iconBorder: 'rgba(239, 68, 68, 0.25)',
          btnBg: 'linear-gradient(135deg, #b91c1c, #dc2626)',
          btnHoverShadow: '0 8px 20px rgba(185, 28, 28, 0.35)',
          badgeBg: '#fee2e2',
          badgeColor: '#991b1b',
          badgeText: 'ACCIÓN IRREVERSIBLE'
        };
      case 'warning':
        return {
          iconBg: 'rgba(245, 158, 11, 0.14)',
          iconBorder: 'rgba(245, 158, 11, 0.28)',
          btnBg: 'linear-gradient(135deg, #b45309, #d97706)',
          btnHoverShadow: '0 8px 20px rgba(180, 83, 9, 0.35)',
          badgeBg: '#fef3c7',
          badgeColor: '#92400e',
          badgeText: 'PREPARACIÓN DE UNIDAD'
        };
      case 'success':
        return {
          iconBg: 'rgba(22, 163, 74, 0.12)',
          iconBorder: 'rgba(22, 163, 74, 0.25)',
          btnBg: 'linear-gradient(135deg, #15803d, #16a34a)',
          btnHoverShadow: '0 8px 20px rgba(22, 163, 74, 0.35)',
          badgeBg: '#dcfce7',
          badgeColor: '#166534',
          badgeText: 'REGISTRO DE REINGRESO'
        };
      case 'info':
        return {
          iconBg: 'rgba(2, 132, 199, 0.12)',
          iconBorder: 'rgba(2, 132, 199, 0.25)',
          btnBg: 'linear-gradient(135deg, #0369a1, #0284c7)',
          btnHoverShadow: '0 8px 20px rgba(3, 105, 161, 0.35)',
          badgeBg: '#e0f2fe',
          badgeColor: '#075985',
          badgeText: 'INFORMACIÓN OFICIAL'
        };
      case 'primary':
      default:
        return {
          iconBg: 'rgba(86, 48, 152, 0.12)',
          iconBorder: 'rgba(86, 48, 152, 0.25)',
          btnBg: 'linear-gradient(135deg, #071754, #152f8a)',
          btnHoverShadow: '0 8px 20px rgba(7, 23, 84, 0.35)',
          badgeBg: '#efe7ff',
          badgeColor: '#563098',
          badgeText: 'DESPACHO OPERATIVO'
        };
    }
  };

  const theme = getHeaderTheme();

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        background: 'rgba(3, 7, 30, 0.72)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        animation: 'corpModalFadeIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLoading) {
          onCancel();
        }
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '520px',
          background: '#ffffff',
          borderRadius: '20px',
          boxShadow: '0 25px 60px -15px rgba(2, 7, 32, 0.4), 0 0 0 1px rgba(255, 255, 255, 0.1)',
          overflow: 'hidden',
          animation: 'corpModalSlideUp 0.22s cubic-bezier(0.16, 1, 0.3, 1)',
          fontFamily: "'Plus Jakarta Sans', Inter, -apple-system, sans-serif"
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barra superior con gradiente corporativo */}
        <div
          style={{
            height: '5px',
            background: 'linear-gradient(90deg, #071754 0%, #152f8a 35%, #563098 70%, #15803d 100%)'
          }}
        />

        {/* Encabezado formal */}
        <div
          style={{
            padding: '20px 24px 16px',
            borderBottom: '1px solid #f1f5f9',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '14px'
          }}
        >
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '14px',
              background: theme.iconBg,
              border: `1px solid ${theme.iconBorder}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            {renderIcon()}
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  background: theme.badgeBg,
                  color: theme.badgeColor,
                  padding: '2px 8px',
                  borderRadius: '6px'
                }}
              >
                {theme.badgeText}
              </span>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
                First Majestic Silver Corp.
              </span>
            </div>
            <h3
              style={{
                margin: 0,
                fontSize: '18px',
                fontWeight: 800,
                color: '#0f172a',
                lineHeight: 1.3
              }}
            >
              {title}
            </h3>
            {subtitle && (
              <p
                style={{
                  margin: '3px 0 0',
                  fontSize: '12px',
                  color: '#64748b',
                  fontWeight: 500
                }}
              >
                {subtitle}
              </p>
            )}
          </div>

          {!isLoading && (
            <button
              onClick={onCancel}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#94a3b8',
                padding: '6px',
                borderRadius: '8px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.15s'
              }}
              aria-label="Cerrar"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Cuerpo del modal */}
        <div style={{ padding: '20px 24px' }}>
          <div
            style={{
              fontSize: '14px',
              color: '#334155',
              lineHeight: 1.6,
              fontWeight: 500
            }}
          >
            {message}
          </div>

          {notes && notes.length > 0 && (
            <div
              style={{
                marginTop: '16px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}
            >
              {notes.map((note, index) => (
                <div
                  key={index}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '8px',
                    fontSize: '12.5px',
                    color: '#475569',
                    lineHeight: 1.45
                  }}
                >
                  <div
                    style={{
                      width: '5px',
                      height: '5px',
                      borderRadius: '50%',
                      background: '#563098',
                      marginTop: '7px',
                      flexShrink: 0
                    }}
                  />
                  <span>{note}</span>
                </div>
              ))}
            </div>
          )}

          {/* Nota de bitácora oficial */}
          <div
            style={{
              marginTop: '14px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '11px',
              color: '#94a3b8',
              fontWeight: 500
            }}
          >
            <ShieldAlert size={13} style={{ color: '#0c2474', flexShrink: 0 }} />
            <span>Registro oficial en bitácora digital de Operación Minera La Encantada.</span>
          </div>
        </div>

        {/* Pie con botones de acción */}
        <div
          style={{
            padding: '14px 24px 20px',
            background: '#fafafa',
            borderTop: '1px solid #f1f5f9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '12px'
          }}
        >
          <button
            type="button"
            disabled={isLoading}
            onClick={onCancel}
            style={{
              padding: '10px 18px',
              borderRadius: '12px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#475569',
              fontSize: '13.5px',
              fontWeight: 600,
              cursor: isLoading ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s ease',
              opacity: isLoading ? 0.6 : 1
            }}
          >
            {cancelText}
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={async () => {
              await onConfirm();
            }}
            style={{
              padding: '10px 22px',
              borderRadius: '12px',
              border: 'none',
              background: theme.btnBg,
              color: '#ffffff',
              fontSize: '13.5px',
              fontWeight: 700,
              cursor: isLoading ? 'not-allowed' : 'pointer',
              boxShadow: '0 4px 12px rgba(15, 23, 42, 0.15)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              transition: 'all 0.15s ease',
              opacity: isLoading ? 0.75 : 1
            }}
          >
            {isLoading && <Loader2 size={16} className="animate-spin" />}
            <span>{isLoading ? 'Procesando...' : confirmText}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
