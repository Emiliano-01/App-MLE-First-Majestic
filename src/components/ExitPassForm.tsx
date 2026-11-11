import React, { useState, useMemo } from 'react';
import { Send, FileText, Bus, Info, MapPin, Sparkles, Lock, CheckCircle2 } from 'lucide-react';
import { UserProfile, DEPARTMENTS } from '../types';
import { supabase } from '../supabase';
import { useActiveBusRoutes } from '../utils/routesManager';
import { useActiveBusStops } from '../utils/stopsManager';
import {
  getStopsForDestination,
  getAllOfficialDropoffStops,
  detectBusForDestination,
  OFFICIAL_CITIES_FOR_FORM
} from '../utils/busStopsCatalog';

interface ExitPassFormProps {
  user: UserProfile;
  onSuccess: () => void;
  showToast: (msg: string) => void;
}

export const ExitPassForm: React.FC<ExitPassFormProps> = ({ user, onSuccess, showToast }) => {
  const [loading, setLoading] = useState(false);
  const activeRoutes = useActiveBusRoutes();
  const { catalog: activeCatalog } = useActiveBusStops();
  const [formData, setFormData] = useState({
    unit: user.unit || 'M.L.E',
    department: user.department || 'Mina',
    reason: 'Descanso',
    startDate: '',
    endDate: '',
    substitute: '',
    rotation: user.rotation || 'A',
    requiresBus: true,
    destination: '',
    dropoffLocation: '',
    returnPickupLocation: ''
  });

  // Paradas oficiales inteligentes según el destino escrito o seleccionado (actualizadas dinámicamente)
  const destinationStops = useMemo(() => {
    return getStopsForDestination(formData.destination, activeCatalog);
  }, [formData.destination, activeCatalog]);

  // Detección automática del autobús que cubre el destino y parada ingresados
  const detectedBus = useMemo(() => {
    return detectBusForDestination(
      formData.destination,
      formData.dropoffLocation,
      activeRoutes
    );
  }, [formData.destination, formData.dropoffLocation, activeRoutes]);

  // Lista de ciudades y destinos cubiertos (combina catálogo oficial + rutas y paradas creadas por Campamento)
  const availableCities = useMemo(() => {
    const list = [...OFFICIAL_CITIES_FOR_FORM];
    activeRoutes.forEach(r => {
      const alreadyHas = list.some(
        c => c.city.toLowerCase() === r.destination.toLowerCase()
      );
      if (!alreadyHas && r.destination) {
        list.push({
          city: r.destination,
          label: r.destination,
          busCoverage: r.name
        });
      }
    });

    // Agregar ciudades con paradas dinámicas si no están en la lista
    activeCatalog.forEach(c => {
      const alreadyHas = list.some(
        item => item.city.toLowerCase() === c.cityName.toLowerCase()
      );
      if (!alreadyHas && c.cityName) {
        list.push({
          city: c.cityName,
          label: c.cityName,
          busCoverage: c.busRouteName || 'Transporte Oficial'
        });
      }
    });

    return list;
  }, [activeRoutes, activeCatalog]);

  // Lista única y limpia de nombres de ciudades para el datalist (sin duplicados, sin camiones ni horarios)
  const uniqueCityNames = useMemo(() => {
    const set = new Set<string>();
    availableCities.forEach(c => set.add(c.city));
    activeRoutes.forEach(r => {
      if (r.destination) set.add(r.destination.trim());
    });
    activeCatalog.forEach(c => {
      if (c.cityName) set.add(c.cityName.trim());
    });
    return Array.from(set);
  }, [availableCities, activeRoutes, activeCatalog]);

  const allDropoffStops = useMemo(() => getAllOfficialDropoffStops(), [activeCatalog]);

  // Función para seleccionar destino oficial y pre-llenar paradas autorizadas en 1 clic
  const handleSelectDestination = (dest: string) => {
    const stops = getStopsForDestination(dest, activeCatalog);
    const primaryDrop = stops?.dropoffStops.find(s => s.isPrimary)?.fullAddress || stops?.dropoffStops[0]?.fullAddress || dest;

    setFormData(prev => ({
      ...prev,
      destination: dest,
      dropoffLocation: primaryDrop,
      returnPickupLocation: '' // El regreso es programado por Campamento
    }));
  };

  const getApprovalDescription = () => {
    switch (user.role) {
      case 'colaborador':
        return 'Requiere 3 autorizaciones: 1) Supervisor de Área ➔ 2) Seguridad Industrial ➔ 3) Recursos Humanos';
      case 'supervisor':
        return 'Requiere 3 autorizaciones: 1) Jefe de Área ➔ 2) Seguridad Industrial ➔ 3) Recursos Humanos';
      case 'jefe_area':
        return 'Requiere 3 autorizaciones: 1) Superintendente ➔ 2) Seguridad Industrial ➔ 3) Recursos Humanos';
      case 'superintendente':
        return 'Requiere aprobación de: Gerente General únicamente';
      default:
        return 'Aprobación jerárquica con Seguridad Industrial y Recursos Humanos';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.startDate || !formData.endDate) {
      showToast('Selecciona fecha de salida y fecha de retorno');
      return;
    }

    setLoading(true);
    try {
      const finalDestination = formData.requiresBus
        ? (formData.destination.trim() || 'No especificado')
        : 'Particular';
      const finalDropoff = formData.requiresBus
        ? (formData.dropoffLocation.trim() || formData.destination.trim() || 'No especificado')
        : 'Vehículo Particular (No requiere autobús)';
      const finalReturnPickup = formData.requiresBus
        ? (formData.returnPickupLocation.trim() || finalDropoff)
        : 'Particular';

      const detected = formData.requiresBus
        ? detectBusForDestination(finalDestination, finalDropoff, activeRoutes)
        : null;
      const suggestedBusId = detected ? detected.busId : null;

      const { data, error } = await supabase
        .from('requests')
        .insert({
          created_by: user.id,
          type: 'descanso',
          status: 'pendiente',
          unit: formData.unit,
          department: formData.department,
          start_date: formData.startDate,
          return_date: formData.endDate,
          destination: finalDestination,
          dropoff_location: finalDropoff,
          departure_bus: null,
          departure_seat: null,
          return_bus: null,
          return_seat: null,
          form: {
            reason: formData.reason,
            substitute: formData.substitute,
            rotation: (user.rotation || formData.rotation || 'A').toUpperCase(),
            boss_name: user.boss_name,
            requires_bus: formData.requiresBus,
            destination: finalDestination,
            dropoff_location: finalDropoff,
            return_pickup_location: 'Coordinado por Campamento',
            detected_bus_id: suggestedBusId,
            detected_bus_name: detected?.busName || null,
            detected_bus_note: detected?.busRouteNote || null
          }
        })
        .select()
        .single();

      if (error) {
        showToast('Error al enviar: ' + error.message);
      } else {
        showToast('✅ Pase de salida enviado para autorización');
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
          <h2>Solicitud de Pase de Salida</h2>
          <p>Captura el periodo de salida, motivo y datos laborales.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          <div className="field span-4">
            <label>Unidad de negocio</label>
            <select
              className="select"
              value={formData.unit}
              onChange={e => setFormData({ ...formData, unit: e.target.value })}
            >
              <option value="M.L.E">M.L.E (La Encantada)</option>
              <option value="Santa Elena">Santa Elena</option>
              <option value="San Dimas">San Dimas</option>
            </select>
          </div>

          <div className="field span-4">
            <label>Número de nómina</label>
            <input className="input" type="text" value={user.payroll_number} readOnly disabled />
          </div>

          <div className="field span-4">
            <label>Fecha de hoy</label>
            <input className="input" type="text" value={new Date().toLocaleDateString('es-MX')} readOnly disabled />
          </div>

          <div className="field span-6">
            <label>Nombre del colaborador</label>
            <input className="input" type="text" value={user.full_name} readOnly disabled />
          </div>

          <div className="field span-6">
            <label>Puesto</label>
            <input className="input" type="text" value={user.position} readOnly disabled />
          </div>

          <div className="field span-4">
            <label>Departamento</label>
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

          <div className="field span-4">
            <label>Jefe inmediato</label>
            <input className="input" type="text" value={user.boss_name || 'Asignado por RH'} readOnly disabled />
          </div>

          <div className="field span-4">
            <label>Motivo de salida</label>
            <select
              className="select"
              value={formData.reason}
              onChange={e => setFormData({ ...formData, reason: e.target.value })}
            >
              <option value="Descanso">Descanso programado</option>
              <option value="Permiso">Permiso especial</option>
              <option value="Comisión">Comisión laboral</option>
              <option value="Médico">Atención médica</option>
              <option value="Personal">Asunto personal</option>
              <option value="Incapacidad">Incapacidad</option>
            </select>
          </div>

          <div className="field span-4">
            <label>Fecha de salida</label>
            <input
              className="input"
              type="date"
              required
              value={formData.startDate}
              onChange={e => setFormData({ ...formData, startDate: e.target.value })}
            />
          </div>

          <div className="field span-4">
            <label>Fecha para presentarse a laborar</label>
            <input
              className="input"
              type="date"
              required
              value={formData.endDate}
              onChange={e => setFormData({ ...formData, endDate: e.target.value })}
            />
          </div>

          <div className="field span-4">
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
              <Lock size={14} color="#64748b" />
              Rol Operativo (14×7)
            </label>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: 'var(--radius)',
                padding: '6px 12px',
                minHeight: 42
              }}
              title="Tu rol operativo oficial está fijado por Recursos Humanos. Si tomas vacaciones adicionales, tu rol base no cambia y Campamento programará tu regreso en el autobús de tu fecha de reingreso."
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '3px 10px',
                    borderRadius: 20,
                    fontSize: 13,
                    fontWeight: 800,
                    background: (user.rotation || 'A').toUpperCase() === 'B' ? '#ede9fe' : (user.rotation || 'A').toUpperCase() === 'C' ? '#dcfce7' : (user.rotation || 'A').toUpperCase() === 'FIJO' ? '#f1f5f9' : '#dbeafe',
                    color: (user.rotation || 'A').toUpperCase() === 'B' ? '#6d28d9' : (user.rotation || 'A').toUpperCase() === 'C' ? '#15803d' : (user.rotation || 'A').toUpperCase() === 'FIJO' ? '#475569' : '#1d4ed8',
                    border: (user.rotation || 'A').toUpperCase() === 'B' ? '1px solid #c4b5fd' : (user.rotation || 'A').toUpperCase() === 'C' ? '1px solid #86efac' : '1px solid #93c5fd'
                  }}
                >
                  Rol {(user.rotation || 'A').toUpperCase()}
                </span>
                <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>
                  Oficial RH
                </span>
              </div>
              <span style={{ fontSize: 11, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Lock size={12} /> Fijo en sistema
              </span>
            </div>
            <span style={{ fontSize: 11, color: '#64748b', marginTop: 4, display: 'block', lineHeight: 1.35 }}>
              Rol oficial asignado por RH (fijo). Si tomas días de vacaciones extra, aparecerás en la lista del camión de regreso del rol que viaje en esa fecha (ej. Rol B o C), pero en el sistema seguirás siendo del Rol {(user.rotation || 'A').toUpperCase()}.
            </span>
          </div>

          {/* Transporte y Destino */}
          <div className="field span-12">
            <label>Tipo de transporte para el descanso</label>
            <select
              className="select"
              value={formData.requiresBus ? 'autobus' : 'particular'}
              onChange={e => setFormData({ ...formData, requiresBus: e.target.value === 'autobus' })}
            >
              <option value="autobus">Autobús Oficial de Personal MLE (Campamento asigna camión y asiento)</option>
              <option value="particular">Vehículo Particular / Propio (No requiere lugar en autobús)</option>
            </select>
          </div>

          {formData.requiresBus ? (
            <>
              <div className="field span-12">
                <label>Ciudad o Destino general al que vas</label>
                <input
                  className="input"
                  type="text"
                  required
                  list="destinos-sugeridos"
                  placeholder="Escribe tu destino (Ej. Durango, Torreón, Múzquiz, Monclova, Delicias, Rosita...)"
                  value={formData.destination}
                  onChange={e => {
                    const val = e.target.value;
                    const stops = getStopsForDestination(val, activeCatalog);
                    if (stops && (!formData.dropoffLocation || formData.dropoffLocation === formData.destination)) {
                      const primaryDrop = stops.dropoffStops.find(s => s.isPrimary)?.fullAddress || stops.dropoffStops[0]?.fullAddress || val;
                      setFormData(prev => ({
                        ...prev,
                        destination: val,
                        dropoffLocation: primaryDrop
                      }));
                    } else {
                      setFormData(prev => ({ ...prev, destination: val }));
                    }
                  }}
                />
                <datalist id="destinos-sugeridos">
                  {uniqueCityNames.map(cityName => (
                    <option key={cityName} value={cityName} />
                  ))}
                </datalist>

                {/* Acceso directo a las ciudades con transporte oficial */}
                <div style={{ marginTop: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#563098', display: 'block', marginBottom: 5 }}>
                    Ciudades y Destinos con Servicio de Transporte MLE:
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {availableCities.map(c => {
                      const isSelected = formData.destination.trim().toLowerCase() === c.city.toLowerCase();
                      return (
                        <button
                          key={c.city}
                          type="button"
                          onClick={() => handleSelectDestination(c.city)}
                          style={{
                            background: isSelected ? '#563098' : '#f8fafc',
                            color: isSelected ? '#ffffff' : '#334155',
                            border: isSelected ? '1.5px solid #563098' : '1px solid #cbd5e1',
                            borderRadius: 16,
                            padding: '5px 12px',
                            fontSize: 11.5,
                            fontWeight: isSelected ? 800 : 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            transition: 'all 0.15s ease'
                          }}
                          title={`${c.city} — Asignación automática: ${c.busCoverage}`}
                        >
                          <MapPin size={12} color={isSelected ? '#ffffff' : '#563098'} />
                          {c.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Banner de Detección Automática de Camión */}
                {detectedBus && (
                  <div
                    style={{
                      marginTop: 10,
                      background: '#f0fdf4',
                      border: '1.5px solid #86efac',
                      borderRadius: 12,
                      padding: '10px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      animation: 'fadeIn 0.2s ease-out'
                    }}
                  >
                    <div
                      style={{
                        background: '#15803d',
                        color: '#ffffff',
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        display: 'grid',
                        placeItems: 'center',
                        flexShrink: 0
                      }}
                    >
                      <Bus size={18} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 800, color: '#166534', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span>
                          Ruta Oficial: {detectedBus.busName}
                        </span>
                      </div>
                      <div style={{ fontSize: 11.5, color: '#15803d', marginTop: 2, lineHeight: 1.4 }}>
                        {detectedBus.busRouteNote}. <strong>Tú no necesitas elegir autobús ni horario</strong>: al registrar tu ciudad de destino, tu solicitud se canaliza automáticamente al panel de Campamento {detectedBus.candidateBusIds.length > 1 ? 'a la lista de espera de AMBOS camiones para que el supervisor decida en cuál unidad asignarte' : 'en esta ruta para que el supervisor asigne tu número de asiento'} según disponibilidad y tu punto de bajada.
                      </div>
                    </div>
                  </div>
                )}

                <span style={{ fontSize: 11, color: 'var(--muted)', marginTop: 8, display: 'block' }}>
                  Selecciona tu ciudad destino para autocompletar tus paradas oficiales o escribe cualquier comunidad en ruta.
                </span>
              </div>

              {/* Parada de Descenso (Salida de Mina LE -> Ciudad) */}
              <div className="field span-12">
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <MapPin size={15} color="#15803d" />
                  Lugar o parada donde bajarás (Salida de Mina)
                </label>
                <input
                  className="input"
                  type="text"
                  required
                  list="paradas-bajada-sugeridas"
                  placeholder="Ej. Blvd Fco Villa (Letras Durango), HEB Senderos, Caseta..."
                  value={formData.dropoffLocation}
                  onChange={e => setFormData({ ...formData, dropoffLocation: e.target.value })}
                />
                <datalist id="paradas-bajada-sugeridas">
                  {(destinationStops?.dropoffStops || allDropoffStops).map((stop, idx) => (
                    <option key={`drop-${idx}`} value={stop.fullAddress}>
                      {stop.label}
                    </option>
                  ))}
                </datalist>

                {/* Chips de paradas oficiales autorizadas para esta ruta */}
                {destinationStops && destinationStops.dropoffStops.length > 0 && (
                  <div style={{ marginTop: 8 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#166534', display: 'flex', alignItems: 'center', gap: 4, marginBottom: 5 }}>
                      <Sparkles size={12} color="#15803d" /> Paradas oficiales de descenso ({destinationStops.cityName}):
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {destinationStops.dropoffStops.map((stop, idx) => {
                        const isSelected = formData.dropoffLocation.trim() === stop.fullAddress.trim();
                        return (
                          <button
                            key={`drop-chip-${idx}`}
                            type="button"
                            onClick={() => setFormData({ ...formData, dropoffLocation: stop.fullAddress })}
                            style={{
                              background: isSelected ? '#15803d' : '#f0fdf4',
                              color: isSelected ? '#ffffff' : '#166534',
                              border: isSelected ? '1.5px solid #15803d' : '1px solid #bbf7d0',
                              borderRadius: 14,
                              padding: '4px 10px',
                              fontSize: 11,
                              fontWeight: isSelected ? 800 : 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              transition: 'all 0.15s ease'
                            }}
                            title={stop.fullAddress}
                          >
                            <MapPin size={11} color={isSelected ? '#ffffff' : '#15803d'} />
                            {stop.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <span style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4, display: 'block' }}>
                  Aparecerá en el Manifiesto oficial para SEPMISA y en la hoja de ruta del Chofer.
                </span>
              </div>

              {/* Nota informativa: El regreso es programado por Campamento */}
              <div className="field span-12">
                <div
                  style={{
                    background: '#f0f9ff',
                    border: '1.5px solid #bae6fd',
                    borderRadius: 12,
                    padding: '12px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12
                  }}
                >
                  <div
                    style={{
                      background: '#0284c7',
                      color: '#ffffff',
                      width: 32,
                      height: 32,
                      borderRadius: 10,
                      display: 'grid',
                      placeItems: 'center',
                      flexShrink: 0
                    }}
                  >
                    <Info size={17} />
                  </div>
                  <div style={{ fontSize: 12, color: '#0369a1', lineHeight: 1.45 }}>
                    <strong>Programación de Retorno a Mina (Campamento):</strong> Tú no necesitas programar tu regreso. Tu autobús, horario, parada de abordaje y asiento de retorno a la mina serán coordinados y asignados directamente por Supervisión de Campamento en el sistema conforme a tu fecha de regreso y rol operativo.
                  </div>
                </div>
              </div>

              <div className="field span-12">
                <div style={{
                  background: '#f8f5ff',
                  border: '1.5px solid #d4c2fa',
                  borderRadius: 12,
                  padding: '12px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12
                }}>
                  <div style={{ background: '#563098', color: '#fff', padding: 8, borderRadius: 8, display: 'flex', flexShrink: 0 }}>
                    <Bus size={18} />
                  </div>
                  <div style={{ fontSize: 12, color: '#3b0764', lineHeight: 1.45 }}>
                    <strong>Logística Oficial de Campamento y SEPMISA:</strong> Los puntos de descenso seleccionados son los oficiales autorizados para los autobuses de personal. La unidad solo realiza paradas en los puntos autorizados de la ruta. Supervisión de Campamento asignará tu camión y asiento numerado conforme al listado oficial.
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="field span-12" style={{ padding: '8px 0' }}>
              <span style={{ fontSize: 12, color: 'var(--muted)', fontStyle: 'italic', display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={13} color="#15803d" /> Salida en vehículo particular: No se te reservará asiento en ningún autobús y no aparecerás en el manifiesto de abordaje de SEPMISA.
              </span>
            </div>
          )}

          <div className="field span-12">
            <label>Colaborador que lo sustituye (opcional)</label>
            <input
              className="input"
              type="text"
              placeholder="Nombre del compañero que cubre el turno"
              value={formData.substitute}
              onChange={e => setFormData({ ...formData, substitute: e.target.value })}
            />
          </div>
        </div>

        <div className="approval-info" style={{ marginTop: 20 }}>
          <strong>Cadena de autorización:</strong> {getApprovalDescription()}
        </div>

        <div className="form-actions" style={{ marginTop: 22 }}>
          <button className="btn primary" type="submit" disabled={loading}>
            <Send size={18} /> {loading ? 'Enviando...' : 'Enviar solicitud de pase'}
          </button>
        </div>
      </form>
    </div>
  );
};
