import React, { useState, useMemo } from 'react';
import {
  X,
  Bus,
  PlusCircle,
  Trash2,
  AlertTriangle,
  Clock,
  MapPin,
  CheckCircle2,
  Calendar,
  RotateCcw,
  Sparkles,
  ArrowRight,
  Filter,
  Search
} from 'lucide-react';
import { BusRouteInfo } from '../types';
import {
  useActiveBusRoutes,
  addBusRoute,
  deleteBusRoute,
  resetBusRoutesToDefault,
  NewBusRouteInput
} from '../utils/routesManager';
import {
  useActiveBusStops,
  addCustomStop,
  deleteStop,
  resetStopsToDefault,
  FlatStopItem
} from '../utils/stopsManager';
import { CorporateConfirmModal } from './CorporateConfirmModal';

interface BusRoutesManagerModalProps {
  onClose: () => void;
  showToast: (msg: string) => void;
}

export const BusRoutesManagerModal: React.FC<BusRoutesManagerModalProps> = ({
  onClose,
  showToast
}) => {
  const busRoutes = useActiveBusRoutes();
  const { flatStops, catalog } = useActiveBusStops();
  const [activeTab, setActiveTab] = useState<'list' | 'add_route' | 'stops'>('list');

  // Form state para agregar ruta
  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [outboundDay, setOutboundDay] = useState('Jueves');
  const [outboundTime, setOutboundTime] = useState('8:00 AM');
  const [inboundDay, setInboundDay] = useState('Miércoles');
  const [inboundTime, setInboundTime] = useState('12:00 PM');
  const [totalSeats, setTotalSeats] = useState(50);

  // Estado para confirmación de eliminación de ruta
  const [routeToDelete, setRouteToDelete] = useState<BusRouteInfo | null>(null);

  // Estado para gestión de paradas
  const [stopFilterCity, setStopFilterCity] = useState<string>('TODAS');
  const [stopFilterType, setStopFilterType] = useState<string>('TODOS');
  const [stopSearchQuery, setStopSearchQuery] = useState<string>('');
  const [showAddStopForm, setShowAddStopForm] = useState<boolean>(false);
  const [stopToDelete, setStopToDelete] = useState<FlatStopItem | null>(null);

  // Modal corporativo de confirmación
  const [confirmDialogConfig, setConfirmDialogConfig] = useState<{
    isOpen: boolean;
    title: string;
    subtitle?: string;
    message: string;
    notes?: string[];
    confirmText?: string;
    cancelText?: string;
    type?: 'primary' | 'success' | 'warning' | 'danger' | 'info';
    iconType?: 'bus' | 'check' | 'warning' | 'refresh' | 'trash' | 'info';
    onConfirm: () => void | Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {}
  });

  // Form state para agregar nueva parada
  const [newStopCity, setNewStopCity] = useState<string>('Gómez Palacio');
  const [newStopLabel, setNewStopLabel] = useState<string>('');
  const [newStopAddress, setNewStopAddress] = useState<string>('');
  const [newStopType, setNewStopType] = useState<'salida' | 'regreso' | 'ambas'>('ambas');

  // Ciudades disponibles para asociar paradas
  const distinctCities = useMemo(() => {
    const set = new Set<string>();
    catalog.forEach(c => set.add(c.cityName));
    busRoutes.forEach(r => {
      if (r.destination) set.add(r.destination);
    });
    set.add('Durango');
    set.add('Gómez Palacio');
    set.add('Torreón');
    set.add('Monclova');
    set.add('San Buenaventura');
    set.add('Cuatro Ciénegas');
    set.add('Chihuahua');
    set.add('Delicias');
    set.add('Múzquiz');
    set.add('Nueva Rosita');
    set.add('Sabinas');
    set.add('Ocampo');
    return Array.from(set);
  }, [catalog, busRoutes]);

  const handleAddRouteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!destination.trim()) {
      showToast('⚠️ Ingresa la ciudad o destino principal de la ruta');
      return;
    }

    const input: NewBusRouteInput = {
      name: name.trim() || `Camión ${destination.trim()}`,
      destination: destination.trim(),
      outboundDay,
      outboundTime: outboundTime.trim() || '8:00 AM',
      inboundDay,
      inboundTime: inboundTime.trim() || '12:00 PM',
      totalSeats: totalSeats || 50
    };

    const created = addBusRoute(input);
    showToast(`✅ Nueva ruta "${created.name}" activada con éxito`);

    // Limpiar formulario y volver al listado
    setName('');
    setDestination('');
    setOutboundTime('8:00 AM');
    setInboundTime('12:00 PM');
    setActiveTab('list');
  };

  const handleConfirmDeleteRoute = () => {
    if (!routeToDelete) return;
    const deletedName = routeToDelete.name;
    const ok = deleteBusRoute(routeToDelete.id);
    if (ok) {
      showToast(`🗑️ Ruta "${deletedName}" eliminada correctamente`);
      setRouteToDelete(null);
    } else {
      showToast('⚠️ No puedes eliminar todas las rutas. Debe haber al menos una.');
      setRouteToDelete(null);
    }
  };

  const handleResetRoutes = () => {
    setConfirmDialogConfig({
      isOpen: true,
      title: 'Restablecer Catálogo de Rutas',
      subtitle: 'Configuración Oficial de Fábrica',
      message: '¿Deseas restablecer el catálogo de rutas oficiales a su configuración original de fábrica?',
      notes: [
        'Se reactivarán las rutas oficiales originales de la operación minera.',
        'Las rutas personalizadas adicionales se eliminarán del catálogo local.'
      ],
      confirmText: 'Restablecer Rutas',
      cancelText: 'Cancelar',
      type: 'warning',
      iconType: 'refresh',
      onConfirm: () => {
        setConfirmDialogConfig(prev => ({ ...prev, isOpen: false }));
        resetBusRoutesToDefault();
        showToast('Rutas oficiales de fábrica restablecidas');
      }
    });
  };

  // Submit de nueva parada
  const handleAddStopSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStopLabel.trim()) {
      showToast('⚠️ Ingresa el nombre o referencia de la parada');
      return;
    }

    const created = addCustomStop({
      cityName: newStopCity.trim(),
      label: newStopLabel.trim(),
      fullAddress: newStopAddress.trim() || newStopLabel.trim(),
      type: newStopType
    });

    const typeDesc =
      created.type === 'ambas'
        ? 'Ambos sentidos (Salida y Regreso)'
        : created.type === 'salida'
        ? 'Salida de Mina (Descenso)'
        : 'Regreso a Mina (Abordaje)';

    showToast(`✅ Parada "${created.label}" agregada en ${created.cityName} (${typeDesc})`);

    // Limpiar form
    setNewStopLabel('');
    setNewStopAddress('');
    setShowAddStopForm(false);
  };

  const handleConfirmDeleteStop = () => {
    if (!stopToDelete) return;
    const label = stopToDelete.label;
    deleteStop(stopToDelete.fullAddress);
    showToast(`🗑️ Parada "${label}" eliminada correctamente`);
    setStopToDelete(null);
  };

  const handleResetStops = () => {
    setConfirmDialogConfig({
      isOpen: true,
      title: 'Restablecer Catálogo de Paradas',
      subtitle: 'Configuración Oficial de Fábrica',
      message: '¿Deseas restablecer todas las paradas oficiales a su configuración original de fábrica?',
      notes: [
        'Se restablecerán las paradas oficiales de ascenso y descenso en cada ciudad destino.',
        'Las paradas personalizadas agregadas manualmente se removerán.'
      ],
      confirmText: 'Restablecer Paradas',
      cancelText: 'Cancelar',
      type: 'warning',
      iconType: 'refresh',
      onConfirm: () => {
        setConfirmDialogConfig(prev => ({ ...prev, isOpen: false }));
        resetStopsToDefault();
        showToast('Paradas oficiales de fábrica restablecidas');
      }
    });
  };

  // Filtrado reactivo de paradas
  const filteredStops = useMemo(() => {
    return flatStops.filter(s => {
      // Filtro de ciudad
      if (stopFilterCity !== 'TODAS') {
        const cityMatch =
          s.cityName.toLowerCase().includes(stopFilterCity.toLowerCase()) ||
          stopFilterCity.toLowerCase().includes(s.cityName.toLowerCase());
        if (!cityMatch) return false;
      }

      // Filtro de tipo
      if (stopFilterType !== 'TODOS') {
        if (stopFilterType === 'salida' && s.type !== 'salida' && s.type !== 'ambas') return false;
        if (stopFilterType === 'regreso' && s.type !== 'regreso' && s.type !== 'ambas') return false;
        if (stopFilterType === 'ambas' && s.type !== 'ambas') return false;
      }

      // Filtro de búsqueda
      if (stopSearchQuery.trim()) {
        const q = stopSearchQuery.toLowerCase().trim();
        const match =
          s.label.toLowerCase().includes(q) ||
          s.fullAddress.toLowerCase().includes(q) ||
          s.cityName.toLowerCase().includes(q);
        if (!match) return false;
      }

      return true;
    });
  }, [flatStops, stopFilterCity, stopFilterType, stopSearchQuery]);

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
        zIndex: 99999,
        padding: '16px'
      }}
      onClick={onClose}
    >
      <div
        className="modal-card"
        style={{
          background: '#ffffff',
          borderRadius: '20px',
          width: '100%',
          maxWidth: '780px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 60px -15px rgba(15, 23, 42, 0.45)',
          overflow: 'hidden',
          border: '1px solid #e2e8f0',
          animation: 'fadeIn 0.2s ease-out'
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* ENCABEZADO */}
        <div
          style={{
            padding: '20px 24px',
            background: 'linear-gradient(135deg, #071754 0%, #152f8a 100%)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: '12px',
                background: 'rgba(255, 255, 255, 0.18)',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0
              }}
            >
              <Bus size={24} color="#ffffff" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
                Gestión de Rutas y Paradas de Transporte MLE
              </h3>
              <p style={{ margin: 0, fontSize: 12, color: 'rgba(255, 255, 255, 0.75)' }}>
                Agrega o elimina rutas y paradas oficiales de abordaje y descenso (sincronizado con Pases de Salida).
              </p>
            </div>
          </div>

          <button
            type="button"
            className="btn ghost"
            style={{ color: '#ffffff', padding: 6, borderRadius: '50%' }}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>

        {/* PESTAÑAS (TABS) */}
        <div
          style={{
            display: 'flex',
            background: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            padding: '8px 20px 0',
            gap: 6
          }}
        >
          <button
            type="button"
            className={`btn ${activeTab === 'list' ? 'primary' : 'ghost'}`}
            style={{
              borderRadius: '10px 10px 0 0',
              fontWeight: 700,
              fontSize: 13,
              gap: 8,
              borderBottom: 'none',
              background: activeTab === 'list' ? '#ffffff' : 'transparent',
              color: activeTab === 'list' ? '#071754' : '#64748b',
              border: activeTab === 'list' ? '1px solid #e2e8f0' : 'none',
              borderBottomColor: '#ffffff',
              padding: '10px 18px'
            }}
            onClick={() => setActiveTab('list')}
          >
            <Bus size={16} /> Rutas Activas ({busRoutes.length})
          </button>

          <button
            type="button"
            className={`btn ${activeTab === 'stops' ? 'primary' : 'ghost'}`}
            style={{
              borderRadius: '10px 10px 0 0',
              fontWeight: 700,
              fontSize: 13,
              gap: 8,
              background: activeTab === 'stops' ? '#ffffff' : 'transparent',
              color: activeTab === 'stops' ? '#071754' : '#64748b',
              border: activeTab === 'stops' ? '1px solid #e2e8f0' : 'none',
              borderBottomColor: '#ffffff',
              padding: '10px 18px'
            }}
            onClick={() => setActiveTab('stops')}
          >
            <MapPin size={16} /> Paradas Oficiales ({flatStops.length})
          </button>

          <button
            type="button"
            className={`btn ${activeTab === 'add_route' ? 'primary' : 'ghost'}`}
            style={{
              borderRadius: '10px 10px 0 0',
              fontWeight: 700,
              fontSize: 13,
              gap: 8,
              background: activeTab === 'add_route' ? '#ffffff' : 'transparent',
              color: activeTab === 'add_route' ? '#071754' : '#64748b',
              border: activeTab === 'add_route' ? '1px solid #e2e8f0' : 'none',
              borderBottomColor: '#ffffff',
              padding: '10px 18px'
            }}
            onClick={() => setActiveTab('add_route')}
          >
            <PlusCircle size={16} /> ➕ Agregar Nueva Ruta
          </button>
        </div>

        {/* CONTENIDO CON SCROLL */}
        <div style={{ padding: '22px 24px', overflowY: 'auto', flex: 1 }}>
          {/* TAB 1: LISTADO DE RUTAS ACTIVAS */}
          {activeTab === 'list' && (
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 16
                }}
              >
                <div>
                  <strong style={{ fontSize: 14, color: '#0f172a' }}>
                    Flota de Camiones y Corridas Oficiales
                  </strong>
                  <span style={{ display: 'block', fontSize: 12, color: '#64748b' }}>
                    Las rutas listadas aquí aparecen inmediatamente en la selección del Pase de Salida.
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ gap: 6, background: '#efe7ff', color: '#563098', borderColor: '#d4c2fa', fontWeight: 700 }}
                    onClick={() => setActiveTab('stops')}
                  >
                    <MapPin size={14} /> Gestionar Paradas
                  </button>
                  <button
                    type="button"
                    className="btn primary btn-sm"
                    style={{ gap: 6, background: '#15803d', borderColor: '#15803d' }}
                    onClick={() => setActiveTab('add_route')}
                  >
                    <PlusCircle size={14} /> Nueva Ruta
                  </button>
                </div>
              </div>

              {/* LISTA DE TARJETAS DE RUTAS */}
              <div style={{ display: 'grid', gap: 12 }}>
                {busRoutes.map(route => (
                  <div
                    key={route.id}
                    style={{
                      border: '1px solid #e2e8f0',
                      borderRadius: 14,
                      padding: '16px 18px',
                      background: '#ffffff',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 16,
                      boxShadow: '0 2px 4px rgba(15, 23, 42, 0.04)',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <div
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 12,
                          background: '#efe7ff',
                          color: '#563098',
                          display: 'grid',
                          placeItems: 'center',
                          flexShrink: 0
                        }}
                      >
                        <Bus size={22} />
                      </div>

                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <strong style={{ fontSize: 15, color: '#0f172a' }}>
                            {route.name}
                          </strong>
                          <span
                            style={{
                              background: '#e0f2fe',
                              color: '#0369a1',
                              fontSize: 11,
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: 6
                            }}
                          >
                            Destino: {route.destination}
                          </span>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            gap: 16,
                            marginTop: 6,
                            fontSize: 12,
                            color: '#475569',
                            flexWrap: 'wrap'
                          }}
                        >
                          <div>
                            <span style={{ fontWeight: 700, color: '#071754' }}>MLE ➔ Ciudad: </span>
                            {route.outbound.fullSchedule}
                          </div>
                          <div>
                            <span style={{ fontWeight: 700, color: '#071754' }}>Ciudad ➔ MLE: </span>
                            {route.inbound.fullSchedule}
                          </div>
                          <div style={{ color: '#15803d', fontWeight: 600 }}>
                            Capacidad: {route.totalSeats} asientos
                          </div>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                      {/* Botón Ver/Gestionar Paradas de esta ruta */}
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{
                          background: '#f8fafc',
                          color: '#334155',
                          border: '1px solid #cbd5e1',
                          borderRadius: 10,
                          padding: '7px 12px',
                          fontWeight: 700,
                          fontSize: 12,
                          gap: 5,
                          display: 'inline-flex',
                          alignItems: 'center',
                          cursor: 'pointer'
                        }}
                        onClick={() => {
                          setStopFilterCity(route.destination);
                          setActiveTab('stops');
                        }}
                        title={`Ver y gestionar paradas oficiales de ${route.name}`}
                      >
                        <MapPin size={14} color="#563098" /> Paradas
                      </button>

                      {/* Botón Eliminar Ruta */}
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{
                          background: '#fee2e2',
                          color: '#b91c1c',
                          border: '1px solid #fecaca',
                          borderRadius: 10,
                          padding: '7px 12px',
                          fontWeight: 700,
                          fontSize: 12,
                          gap: 5,
                          display: 'inline-flex',
                          alignItems: 'center',
                          cursor: 'pointer'
                        }}
                        onClick={() => setRouteToDelete(route)}
                        title={`Eliminar ${route.name}`}
                      >
                        <Trash2 size={14} /> Eliminar
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Botón para restablecer */}
              <div style={{ marginTop: 20, textAlign: 'center' }}>
                <button
                  type="button"
                  className="btn ghost btn-sm"
                  style={{ fontSize: 11.5, color: '#64748b', gap: 6 }}
                  onClick={handleResetRoutes}
                >
                  <RotateCcw size={13} /> Restablecer a las 6 rutas originales de fábrica
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: GESTIÓN DE PARADAS DE AUTOBÚS */}
          {activeTab === 'stops' && (
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: 16,
                  flexWrap: 'wrap',
                  gap: 12
                }}
              >
                <div>
                  <strong style={{ fontSize: 14, color: '#0f172a' }}>
                    Paradas Oficiales de Abordaje y Descenso
                  </strong>
                  <span style={{ display: 'block', fontSize: 12, color: '#64748b', marginTop: 2 }}>
                    Puntos autorizados donde los camiones hacen escala. Al agregar o eliminar una parada, se sincroniza en tiempo real con el Pase de Salida.
                  </span>
                </div>

                <button
                  type="button"
                  className="btn primary btn-sm"
                  style={{
                    gap: 6,
                    background: showAddStopForm ? '#64748b' : '#15803d',
                    borderColor: showAddStopForm ? '#64748b' : '#15803d'
                  }}
                  onClick={() => setShowAddStopForm(prev => !prev)}
                >
                  {showAddStopForm ? (
                    <>
                      <X size={14} /> Cerrar Formulario
                    </>
                  ) : (
                    <>
                      <PlusCircle size={14} /> ➕ Agregar Nueva Parada
                    </>
                  )}
                </button>
              </div>

              {/* FORMULARIO AGREGAR PARADA (DESPLEGABLE / INLINE) */}
              {showAddStopForm && (
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1.5px solid #cbd5e1',
                    borderRadius: 14,
                    padding: '18px 20px',
                    marginBottom: 20,
                    animation: 'fadeIn 0.2s ease-out'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                    <MapPin size={18} color="#071754" />
                    <strong style={{ fontSize: 14, color: '#071754' }}>
                      Registrar Nueva Parada Oficial para Camiones
                    </strong>
                  </div>

                  <form onSubmit={handleAddStopSubmit}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                      <div className="field">
                        <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                          Ciudad / Región de la parada *
                        </label>
                        <select
                          className="input"
                          value={newStopCity}
                          onChange={e => setNewStopCity(e.target.value)}
                          style={{ height: 40, borderRadius: 8, fontSize: 13 }}
                        >
                          {distinctCities.map(city => (
                            <option key={city} value={city}>
                              {city}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="field">
                        <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                          Nombre corto / Referencia *
                        </label>
                        <input
                          type="text"
                          required
                          className="input"
                          placeholder="Ej. Gasolinera Pemex Gómez, Oxxo Periférico..."
                          value={newStopLabel}
                          onChange={e => setNewStopLabel(e.target.value)}
                          style={{ height: 40, borderRadius: 8, fontSize: 13 }}
                        />
                      </div>

                      <div className="field" style={{ gridColumn: 'span 2' }}>
                        <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                          Dirección exacta o Punto de referencia *
                        </label>
                        <input
                          type="text"
                          required
                          className="input"
                          placeholder="Ej. Periférico Ejército Mexicano KM 4.5, frente al Oxxo, Gómez Palacio"
                          value={newStopAddress}
                          onChange={e => setNewStopAddress(e.target.value)}
                          style={{ height: 40, borderRadius: 8, fontSize: 13 }}
                        />
                      </div>

                      <div className="field" style={{ gridColumn: 'span 2' }}>
                        <label style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6, display: 'block' }}>
                          Sentido en que aplica esta parada *
                        </label>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => setNewStopType('ambas')}
                            style={{
                              padding: '7px 14px',
                              borderRadius: 10,
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: 'pointer',
                              border: newStopType === 'ambas' ? '2px solid #563098' : '1px solid #cbd5e1',
                              background: newStopType === 'ambas' ? '#efe7ff' : '#ffffff',
                              color: newStopType === 'ambas' ? '#563098' : '#475569',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6
                            }}
                          >
                            🔄 Ambos Sentidos (Salida y Regreso)
                          </button>

                          <button
                            type="button"
                            onClick={() => setNewStopType('salida')}
                            style={{
                              padding: '7px 14px',
                              borderRadius: 10,
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: 'pointer',
                              border: newStopType === 'salida' ? '2px solid #15803d' : '1px solid #cbd5e1',
                              background: newStopType === 'salida' ? '#f0fdf4' : '#ffffff',
                              color: newStopType === 'salida' ? '#15803d' : '#475569',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6
                            }}
                          >
                            🟢 Salida de Mina (Punto de Descenso)
                          </button>

                          <button
                            type="button"
                            onClick={() => setNewStopType('regreso')}
                            style={{
                              padding: '7px 14px',
                              borderRadius: 10,
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: 'pointer',
                              border: newStopType === 'regreso' ? '2px solid #0284c7' : '1px solid #cbd5e1',
                              background: newStopType === 'regreso' ? '#f0f9ff' : '#ffffff',
                              color: newStopType === 'regreso' ? '#0369a1' : '#475569',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6
                            }}
                          >
                            🔵 Regreso a Mina (Punto de Abordaje)
                          </button>
                        </div>
                      </div>
                    </div>

                    <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                      <button
                        type="button"
                        className="btn ghost btn-sm"
                        onClick={() => setShowAddStopForm(false)}
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="btn primary btn-sm"
                        style={{ background: '#071754', borderColor: '#071754', padding: '8px 18px', gap: 6 }}
                      >
                        <CheckCircle2 size={15} /> Guardar Parada Oficial
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* BARRA DE FILTROS Y BÚSQUEDA */}
              <div
                style={{
                  display: 'flex',
                  gap: 10,
                  marginBottom: 16,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  background: '#f8fafc',
                  padding: '10px 14px',
                  borderRadius: 12,
                  border: '1px solid #e2e8f0'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 200 }}>
                  <Search size={16} color="#64748b" />
                  <input
                    type="text"
                    className="input"
                    placeholder="Buscar parada o dirección..."
                    value={stopSearchQuery}
                    onChange={e => setStopSearchQuery(e.target.value)}
                    style={{ height: 36, fontSize: 12.5, borderRadius: 8, border: '1px solid #cbd5e1' }}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>Ciudad:</span>
                  <select
                    className="input"
                    value={stopFilterCity}
                    onChange={e => setStopFilterCity(e.target.value)}
                    style={{ height: 36, fontSize: 12, borderRadius: 8, padding: '4px 10px', minWidth: 140 }}
                  >
                    <option value="TODAS">Todas las Ciudades</option>
                    {distinctCities.map(city => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>Sentido:</span>
                  <select
                    className="input"
                    value={stopFilterType}
                    onChange={e => setStopFilterType(e.target.value)}
                    style={{ height: 36, fontSize: 12, borderRadius: 8, padding: '4px 10px', minWidth: 120 }}
                  >
                    <option value="TODOS">Todos</option>
                    <option value="salida">🟢 Salida (Descenso)</option>
                    <option value="regreso">🔵 Regreso (Abordaje)</option>
                    <option value="ambas">🔄 Ambos Sentidos</option>
                  </select>
                </div>
              </div>

              {/* LISTA DE PARADAS ACTIVAS */}
              <div style={{ display: 'grid', gap: 10 }}>
                {filteredStops.length === 0 ? (
                  <div style={{ padding: 36, textAlign: 'center', color: '#64748b' }}>
                    <MapPin size={36} style={{ opacity: 0.35, margin: '0 auto 8px' }} />
                    <div style={{ fontWeight: 700, fontSize: 14 }}>No se encontraron paradas</div>
                    <div style={{ fontSize: 12, marginTop: 4 }}>
                      Prueba cambiando los filtros o agrega una nueva parada con el botón superior.
                    </div>
                  </div>
                ) : (
                  filteredStops.map(stop => {
                    const isAmbas = stop.type === 'ambas';
                    const isSalida = stop.type === 'salida' || isAmbas;
                    const isRegreso = stop.type === 'regreso' || isAmbas;

                    return (
                      <div
                        key={stop.id}
                        style={{
                          border: '1px solid #e2e8f0',
                          borderRadius: 12,
                          padding: '12px 16px',
                          background: '#ffffff',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 14,
                          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.03)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: 1 }}>
                          <div
                            style={{
                              width: 36,
                              height: 36,
                              borderRadius: 10,
                              background: isAmbas ? '#efe7ff' : isSalida ? '#f0fdf4' : '#f0f9ff',
                              color: isAmbas ? '#563098' : isSalida ? '#15803d' : '#0284c7',
                              display: 'grid',
                              placeItems: 'center',
                              flexShrink: 0,
                              marginTop: 2
                            }}
                          >
                            <MapPin size={18} />
                          </div>

                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <strong style={{ fontSize: 13.5, color: '#0f172a' }}>
                                {stop.label}
                              </strong>

                              <span
                                style={{
                                  background: '#f1f5f9',
                                  color: '#334155',
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  padding: '2px 7px',
                                  borderRadius: 6
                                }}
                              >
                                📍 {stop.cityName}
                              </span>

                              {isSalida && (
                                <span
                                  style={{
                                    background: '#f0fdf4',
                                    color: '#15803d',
                                    fontSize: 10,
                                    fontWeight: 700,
                                    padding: '2px 7px',
                                    borderRadius: 6,
                                    border: '1px solid #bbf7d0'
                                  }}
                                >
                                  🟢 Descenso (Salida)
                                </span>
                              )}

                              {isRegreso && (
                                <span
                                  style={{
                                    background: '#f0f9ff',
                                    color: '#0369a1',
                                    fontSize: 10,
                                    fontWeight: 700,
                                    padding: '2px 7px',
                                    borderRadius: 6,
                                    border: '1px solid #bae6fd'
                                  }}
                                >
                                  🔵 Abordaje (Regreso)
                                </span>
                              )}

                              {stop.isCustom && (
                                <span
                                  style={{
                                    background: '#fef3c7',
                                    color: '#92400e',
                                    fontSize: 9.5,
                                    fontWeight: 800,
                                    padding: '2px 6px',
                                    borderRadius: 6
                                  }}
                                >
                                  ➕ Campamento
                                </span>
                              )}
                            </div>

                            <div style={{ fontSize: 12, color: '#475569', marginTop: 4, lineHeight: 1.35 }}>
                              {stop.fullAddress}
                            </div>
                          </div>
                        </div>

                        {/* Botón Eliminar Parada */}
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{
                            background: '#fee2e2',
                            color: '#b91c1c',
                            border: '1px solid #fecaca',
                            borderRadius: 8,
                            padding: '6px 12px',
                            fontWeight: 700,
                            fontSize: 11.5,
                            gap: 5,
                            display: 'inline-flex',
                            alignItems: 'center',
                            flexShrink: 0,
                            cursor: 'pointer'
                          }}
                          onClick={() => setStopToDelete(stop)}
                          title={`Eliminar parada ${stop.label}`}
                        >
                          <Trash2 size={13} /> Eliminar
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Botón para restablecer paradas */}
              <div style={{ marginTop: 20, textAlign: 'center' }}>
                <button
                  type="button"
                  className="btn ghost btn-sm"
                  style={{ fontSize: 11.5, color: '#64748b', gap: 6 }}
                  onClick={handleResetStops}
                >
                  <RotateCcw size={13} /> Restablecer paradas originales de fábrica
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: AGREGAR NUEVA RUTA */}
          {activeTab === 'add_route' && (
            <form onSubmit={handleAddRouteSubmit}>
              <div
                style={{
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  borderRadius: 12,
                  padding: '12px 16px',
                  marginBottom: 18,
                  fontSize: 12.5,
                  color: '#166534',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10
                }}
              >
                <Sparkles size={18} color="#15803d" />
                <span>
                  Al registrar una nueva ruta, aparecerá de inmediato en la flota de camiones y los trabajadores podrán seleccionarla al crear su Pase de Salida.
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div className="field">
                  <label style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
                    Ciudad o Destino Principal *
                  </label>
                  <input
                    type="text"
                    required
                    className="input"
                    placeholder="Ej. Saltillo, Monclova, Zacatecas, Delicias..."
                    value={destination}
                    onChange={e => setDestination(e.target.value)}
                    style={{ height: 42, borderRadius: 8, fontSize: 13.5 }}
                  />
                </div>

                <div className="field">
                  <label style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
                    Nombre Oficial del Camión *
                  </label>
                  <input
                    type="text"
                    required
                    className="input"
                    placeholder="Ej. Camión Saltillo, Corrida Express Torreón..."
                    value={name}
                    onChange={e => setName(e.target.value)}
                    style={{ height: 42, borderRadius: 8, fontSize: 13.5 }}
                  />
                </div>

                {/* Salida de Mina */}
                <div className="field">
                  <label style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
                    Día de Salida de Mina (MLE ➔ Ciudad)
                  </label>
                  <select
                    className="input"
                    value={outboundDay}
                    onChange={e => setOutboundDay(e.target.value)}
                    style={{ height: 42, borderRadius: 8, fontSize: 13.5 }}
                  >
                    <option value="Miércoles">Miércoles</option>
                    <option value="Jueves">Jueves</option>
                    <option value="Viernes">Viernes</option>
                    <option value="Sábado">Sábado</option>
                    <option value="Domingo">Domingo</option>
                    <option value="Lunes">Lunes</option>
                    <option value="Martes">Martes</option>
                  </select>
                </div>

                <div className="field">
                  <label style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
                    Hora de Salida de Mina
                  </label>
                  <input
                    type="text"
                    required
                    className="input"
                    placeholder="Ej. 7:30 PM, 8:00 AM..."
                    value={outboundTime}
                    onChange={e => setOutboundTime(e.target.value)}
                    style={{ height: 42, borderRadius: 8, fontSize: 13.5 }}
                  />
                </div>

                {/* Regreso a Mina */}
                <div className="field">
                  <label style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
                    Día de Regreso a Mina (Ciudad ➔ MLE)
                  </label>
                  <select
                    className="input"
                    value={inboundDay}
                    onChange={e => setInboundDay(e.target.value)}
                    style={{ height: 42, borderRadius: 8, fontSize: 13.5 }}
                  >
                    <option value="Miércoles">Miércoles</option>
                    <option value="Jueves">Jueves</option>
                    <option value="Viernes">Viernes</option>
                    <option value="Sábado">Sábado</option>
                    <option value="Domingo">Domingo</option>
                    <option value="Lunes">Lunes</option>
                    <option value="Martes">Martes</option>
                  </select>
                </div>

                <div className="field">
                  <label style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
                    Hora de Regreso a Mina
                  </label>
                  <input
                    type="text"
                    required
                    className="input"
                    placeholder="Ej. 5:00 AM, 12:00 PM..."
                    value={inboundTime}
                    onChange={e => setInboundTime(e.target.value)}
                    style={{ height: 42, borderRadius: 8, fontSize: 13.5 }}
                  />
                </div>

                <div className="field">
                  <label style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
                    Capacidad de Asientos
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={80}
                    className="input"
                    value={totalSeats}
                    onChange={e => setTotalSeats(parseInt(e.target.value, 10) || 50)}
                    style={{ height: 42, borderRadius: 8, fontSize: 13.5 }}
                  />
                </div>
              </div>

              <div
                style={{
                  marginTop: 20,
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: 12
                }}
              >
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setActiveTab('list')}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  className="btn primary"
                  style={{ gap: 8, background: '#071754', borderColor: '#071754', padding: '10px 22px' }}
                >
                  <PlusCircle size={16} /> Guardar y Activar Nueva Ruta
                </button>
              </div>
            </form>
          )}
        </div>

        {/* PIE DEL MODAL */}
        <div
          style={{
            padding: '14px 24px',
            background: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <span style={{ fontSize: 12, color: '#64748b' }}>
            Minera La Encantada · Control de Transporte y Logística
          </span>
          <button
            type="button"
            className="btn ghost btn-sm"
            onClick={onClose}
          >
            Cerrar
          </button>
        </div>
      </div>

      {/* MODAL DE CONFIRMACIÓN: ¿CONFIRMAS QUE DESEAS ELIMINAR ESTA RUTA DE TRANSPORTE? */}
      {routeToDelete && (
        <div
          className="modal-overlay"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.7)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100000,
            padding: '16px'
          }}
          onClick={() => setRouteToDelete(null)}
        >
          <div
            className="modal-card"
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '480px',
              boxShadow: '0 20px 40px -10px rgba(185, 28, 28, 0.35)',
              overflow: 'hidden',
              border: '2px solid #fecaca',
              animation: 'fadeIn 0.2s ease-out'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div
              style={{
                padding: '20px',
                background: 'linear-gradient(135deg, #b91c1c 0%, #7f1d1d 100%)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                gap: 12
              }}
            >
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: '10px',
                  background: 'rgba(255, 255, 255, 0.2)',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0
                }}
              >
                <AlertTriangle size={22} color="#ffffff" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>
                  ¿CONFIRMAS QUE DESEAS ELIMINAR ESTA RUTA DE TRANSPORTE?
                </h3>
                <span style={{ fontSize: 12, opacity: 0.85 }}>
                  Esta acción retirará la unidad del sistema oficial.
                </span>
              </div>
            </div>

            <div style={{ padding: '20px 24px', fontSize: '13px', color: '#334155', lineHeight: 1.5 }}>
              <p style={{ margin: '0 0 10px 0' }}>
                Estás a punto de eliminar la siguiente corrida de camión:
              </p>
              <div
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fee2e2',
                  borderRadius: 10,
                  padding: '12px 14px',
                  marginBottom: 12
                }}
              >
                <strong style={{ fontSize: 14, color: '#991b1b', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Bus size={15} /> {routeToDelete.name}
                </strong>
                <div style={{ fontSize: 12, color: '#7f1d1d', marginTop: 4 }}>
                  Destino: {routeToDelete.destination} · Capacidad: {routeToDelete.totalSeats} asientos
                </div>
              </div>
              <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>
                Al eliminarla, dejará de aparecer inmediatamente en el Pase de Salida para el personal.
              </p>
            </div>

            <div
              style={{
                padding: '14px 20px',
                background: '#f8fafc',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 10
              }}
            >
              <button
                type="button"
                className="btn ghost"
                onClick={() => setRouteToDelete(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn"
                style={{
                  background: '#b91c1c',
                  color: '#ffffff',
                  borderColor: '#b91c1c',
                  gap: 6
                }}
                onClick={handleConfirmDeleteRoute}
              >
                <Trash2 size={16} /> Sí, Eliminar Ruta
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMACIÓN: ¿CONFIRMAS QUE DESEAS ELIMINAR ESTA PARADA OFICIAL? */}
      {stopToDelete && (
        <div
          className="modal-overlay"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.7)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100000,
            padding: '16px'
          }}
          onClick={() => setStopToDelete(null)}
        >
          <div
            className="modal-card"
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '480px',
              boxShadow: '0 20px 40px -10px rgba(185, 28, 28, 0.35)',
              overflow: 'hidden',
              border: '2px solid #fecaca',
              animation: 'fadeIn 0.2s ease-out'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div
              style={{
                padding: '20px',
                background: 'linear-gradient(135deg, #b91c1c 0%, #7f1d1d 100%)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                gap: 12
              }}
            >
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: '10px',
                  background: 'rgba(255, 255, 255, 0.2)',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0
                }}
              >
                <AlertTriangle size={22} color="#ffffff" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>
                  ¿CONFIRMAS QUE DESEAS ELIMINAR ESTA PARADA OFICIAL?
                </h3>
                <span style={{ fontSize: 12, opacity: 0.85 }}>
                  Esta acción retirará la parada de la ruta oficial.
                </span>
              </div>
            </div>

            <div style={{ padding: '20px 24px', fontSize: '13px', color: '#334155', lineHeight: 1.5 }}>
              <p style={{ margin: '0 0 10px 0' }}>
                Estás a punto de eliminar la siguiente parada oficial:
              </p>
              <div
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fee2e2',
                  borderRadius: 10,
                  padding: '12px 14px',
                  marginBottom: 12
                }}
              >
                <strong style={{ fontSize: 14, color: '#991b1b', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <MapPin size={15} /> {stopToDelete.label} ({stopToDelete.cityName})
                </strong>
                <div style={{ fontSize: 12, color: '#7f1d1d', marginTop: 4 }}>
                  {stopToDelete.fullAddress}
                </div>
                <div style={{ marginTop: 6, fontSize: 11, color: '#64748b' }}>
                  Aplica para:{' '}
                  <strong>
                    {stopToDelete.type === 'ambas'
                      ? 'Ambos Sentidos (Salida y Regreso)'
                      : stopToDelete.type === 'salida'
                      ? 'Salida de Mina (Descenso)'
                      : 'Regreso a Mina (Abordaje)'}
                  </strong>
                </div>
              </div>
              <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>
                Al eliminarla, dejará de aparecer inmediatamente en las sugerencias del Pase de Salida para el personal.
              </p>
            </div>

            <div
              style={{
                padding: '14px 20px',
                background: '#f8fafc',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 10
              }}
            >
              <button
                type="button"
                className="btn ghost"
                onClick={() => setStopToDelete(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn"
                style={{
                  background: '#b91c1c',
                  color: '#ffffff',
                  borderColor: '#b91c1c',
                  gap: 6
                }}
                onClick={handleConfirmDeleteStop}
              >
                <Trash2 size={16} /> Sí, Eliminar Parada
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Corporativo de Confirmación */}
      <CorporateConfirmModal
        isOpen={confirmDialogConfig.isOpen}
        title={confirmDialogConfig.title}
        subtitle={confirmDialogConfig.subtitle}
        message={confirmDialogConfig.message}
        notes={confirmDialogConfig.notes}
        confirmText={confirmDialogConfig.confirmText}
        cancelText={confirmDialogConfig.cancelText}
        type={confirmDialogConfig.type}
        iconType={confirmDialogConfig.iconType}
        onConfirm={confirmDialogConfig.onConfirm}
        onCancel={() => setConfirmDialogConfig(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
