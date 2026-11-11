import React, { useState } from 'react';
import { Check, X, Shield, FileText, User, Clock } from 'lucide-react';
import { UserProfile, RequestRecord } from '../types';
import { supabase } from '../supabase';

interface ApprovalsViewProps {
  user: UserProfile;
  pendingRequests: RequestRecord[];
  onActionComplete: () => void;
  showToast: (msg: string) => void;
}

export const ApprovalsView: React.FC<ApprovalsViewProps> = ({
  user,
  pendingRequests,
  onActionComplete,
  showToast
}) => {
  const [processingId, setProcessingId] = useState<string | null>(null);

  const handleAction = async (
    requestId: string,
    approvalType: string,
    action: 'aprobado' | 'rechazado',
    isSubstitute = false
  ) => {
    setProcessingId(requestId);
    try {
      const actionNote =
        action === 'aprobado'
          ? isSubstitute
            ? `Autorizado por ${user.full_name} (${user.position || user.role}) en suplencia departamental`
            : `Autorizado por ${user.full_name} (${user.position || user.role})`
          : 'Rechazado';

      const { error } = await supabase.rpc('process_approval_action', {
        p_request_id: requestId,
        p_approver_id: user.id,
        p_approval_type: approvalType,
        p_new_status: action,
        p_note: actionNote
      });

      if (error) {
        showToast('Error: ' + error.message);
      } else {
        showToast(
          action === 'aprobado'
            ? isSubstitute
              ? 'Solicitud autorizada en suplencia departamental'
              : 'Solicitud autorizada con éxito'
            : 'Solicitud rechazada'
        );
        onActionComplete();
      }
    } catch (err: any) {
      showToast('Error de conexión');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div>
      <div className="section-head" style={{ marginBottom: 18 }}>
        <div>
          <h2>Autorizaciones pendientes</h2>
          <p>Revisa y aprueba solicitudes de tu equipo de trabajo y de tu área.</p>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {pendingRequests.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
            <Shield size={40} style={{ opacity: 0.5, margin: '0 auto 12px' }} />
            <p>No tienes autorizaciones pendientes en este momento.</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table">
              <thead>
                <tr>
                  <th>Colaborador</th>
                  <th>Tipo y Departamento</th>
                  <th>Periodo solicitado</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {pendingRequests.map(req => {
                  const isExitPass = req.type === 'descanso' || req.type === 'salida';
                  
                  // Identificar el tipo de aprobación específico para este ítem
                  const approvalType: 'jefe_inmediato' | 'seguridad_industrial' | 'recursos_humanos' =
                    req.pending_approval_type ||
                    (user.department === 'Seguridad Industrial'
                      ? 'seguridad_industrial'
                      : user.role === 'rh'
                      ? 'recursos_humanos'
                      : 'jefe_inmediato');

                  let stageBadge = {
                    label: req.is_substitute_approval
                      ? 'Paso 1: Vo.Bo. Jefe Directo (Suplencia)'
                      : 'Paso 1: Vo.Bo. Jefe Directo',
                    bg: req.is_substitute_approval ? '#eff6ff' : '#e0f2fe',
                    color: req.is_substitute_approval ? '#1d4ed8' : '#0369a1'
                  };

                  if (approvalType === 'seguridad_industrial') {
                    stageBadge = {
                      label: 'Paso 2: Vo.Bo. Seguridad Industrial',
                      bg: '#fef3c7',
                      color: '#92400e'
                    };
                  } else if (approvalType === 'recursos_humanos') {
                    stageBadge = {
                      label: 'Paso 3: Vo.Bo. Recursos Humanos',
                      bg: '#f3e8ff',
                      color: '#7e22ce'
                    };
                  }

                  const isProcessing = processingId === req.id;

                  return (
                    <tr key={req.id}>
                      <td>
                        <div>
                          <strong>{req.applicant_name}</strong>
                          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                            Nómina: {req.applicant_payroll} · {req.applicant_position}
                          </div>
                        </div>
                      </td>
                      <td>
                        <div>
                          <strong>Pase de salida</strong>
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>
                            {req.applicant_department || req.department}
                          </div>
                          <span
                            className="badge"
                            style={{
                              background: stageBadge.bg,
                              color: stageBadge.color,
                              fontSize: 10.5,
                              fontWeight: 800,
                              padding: '2px 8px',
                              borderRadius: 6
                            }}
                          >
                            {stageBadge.label}
                          </span>
                          {req.is_substitute_approval && (
                            <div style={{ fontSize: 10, color: '#1d4ed8', fontWeight: 700, marginTop: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
                              <Clock size={11} /> Suplencia: supervisor ausente o en descanso
                            </div>
                          )}
                        </div>
                      </td>
                      <td>
                        <div>
                          <strong>{req.start_date}</strong> al <strong>{req.return_date}</strong>
                          {(req.destination || req.dropoff_location) && (
                            <div style={{ fontSize: 11, color: '#0369a1', marginTop: 2 }}>
                              Destino: {req.destination || req.dropoff_location}
                            </div>
                          )}
                          {req.form?.reason && (
                            <div style={{ fontSize: 11, color: 'var(--muted)' }}>Motivo: {req.form.reason}</div>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            className="btn primary btn-sm"
                            disabled={isProcessing}
                            onClick={() => handleAction(req.id, approvalType, 'aprobado', req.is_substitute_approval)}
                            title="Autorizar solicitud"
                          >
                            <Check size={14} /> Aprobar
                          </button>
                          <button
                            className="btn ghost btn-sm"
                            style={{ color: '#ab0b10' }}
                            disabled={isProcessing}
                            onClick={() => handleAction(req.id, approvalType, 'rechazado', req.is_substitute_approval)}
                            title="Rechazar solicitud"
                          >
                            <X size={14} /> Rechazar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
