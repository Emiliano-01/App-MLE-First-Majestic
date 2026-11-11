import React, { useState } from 'react';
import { Wrench, Send } from 'lucide-react';
import { UserProfile, DEPARTMENTS } from '../types';
import { supabase } from '../supabase';

interface MaintenanceFormProps {
  user: UserProfile;
  onSuccess: () => void;
  showToast: (msg: string) => void;
}

export const MaintenanceForm: React.FC<MaintenanceFormProps> = ({ user, onSuccess, showToast }) => {
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    unit: user.unit || 'M.L.E',
    department: user.department || 'Campamento',
    location: '',
    priority: 'normal' as 'normal' | 'urgente',
    description: ''
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.location || !formData.description) {
      showToast('Ingresa la ubicación y la descripción del reporte');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('requests')
        .insert({
          created_by: user.id,
          type: 'mantenimiento',
          status: 'pendiente',
          unit: formData.unit,
          department: formData.department,
          location: formData.location,
          priority: formData.priority,
          description: formData.description
        })
        .select()
        .single();

      if (error) {
        showToast('Error al enviar reporte: ' + error.message);
      } else {
        showToast('✅ Reporte canalizado al personal de Campamento/Mantenimiento');
        onSuccess();
      }
    } catch (err: any) {
      showToast('Error de conexión');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card form-card">
      <div className="section-head" style={{ marginBottom: 20 }}>
        <div>
          <h2>Reporte a Mantenimiento y Campamento</h2>
          <p>Levanta solicitudes de atención para habitaciones, áreas comunes o instalaciones.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          <div className="field span-4">
            <label>Unidad de negocio</label>
            <input className="input" type="text" value={formData.unit} readOnly disabled />
          </div>

          <div className="field span-4">
            <label>Reportado por</label>
            <input className="input" type="text" value={user.full_name} readOnly disabled />
          </div>

          <div className="field span-4">
            <label>Prioridad</label>
            <select
              className="select"
              value={formData.priority}
              onChange={e => setFormData({ ...formData, priority: e.target.value as any })}
            >
              <option value="normal">Normal</option>
              <option value="urgente">Urgente (Afecta habitabilidad / seguridad)</option>
            </select>
          </div>

          <div className="field span-6">
            <label>Departamento o Área</label>
            <select
              className="select"
              value={formData.department}
              onChange={e => setFormData({ ...formData, department: e.target.value })}
            >
              {DEPARTMENTS.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <div className="field span-6">
            <label>Ubicación exacta (Casa / Módulo / Habitación)</label>
            <input
              className="input"
              type="text"
              required
              placeholder="Ej: Módulo B, Habitación 14"
              value={formData.location}
              onChange={e => setFormData({ ...formData, location: e.target.value })}
            />
          </div>

          <div className="field span-12">
            <label>Descripción detallada del desperfecto</label>
            <textarea
              className="input"
              style={{ minHeight: 90, resize: 'vertical' }}
              required
              placeholder="Detalla la avería (fuga de agua, cerradura, energía eléctrica, etc.)"
              value={formData.description}
              onChange={e => setFormData({ ...formData, description: e.target.value })}
            />
          </div>
        </div>

        <div className="approval-info" style={{ marginTop: 20 }}>
          <strong>Canalización automática:</strong> Este reporte se asigna directamente al Supervisor y Jefe de Campamento.
        </div>

        <div className="form-actions" style={{ marginTop: 22 }}>
          <button className="btn primary" type="submit" disabled={loading}>
            <Wrench size={18} /> {loading ? 'Enviando...' : 'Enviar reporte de mantenimiento'}
          </button>
        </div>
      </form>
    </div>
  );
};
