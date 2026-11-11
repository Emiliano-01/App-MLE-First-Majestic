import { useState, useEffect } from 'react';
import { BusRouteInfo, BUS_ROUTES } from '../types';

const STORAGE_KEY_ROUTES = 'mle_bus_routes_custom_v1';
export const ROUTES_CHANGE_EVENT = 'mle_bus_routes_updated';

/**
 * Obtiene todas las rutas de autobuses activas (incluyendo las agregadas por Campamento).
 */
export const getActiveBusRoutes = (): BusRouteInfo[] => {
  if (typeof window === 'undefined') return BUS_ROUTES;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ROUTES);
    if (!raw) return BUS_ROUTES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch (e) {
    console.error('Error cargando rutas de autobús desde almacenamiento:', e);
  }
  return BUS_ROUTES;
};

/**
 * Guarda las rutas activas en almacenamiento persistente y notifica a todos los componentes.
 */
export const saveActiveBusRoutes = (routes: BusRouteInfo[]): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_ROUTES, JSON.stringify(routes));
    window.dispatchEvent(new Event(ROUTES_CHANGE_EVENT));
  } catch (e) {
    console.error('Error guardando rutas:', e);
  }
};

export interface NewBusRouteInput {
  name: string;
  destination: string;
  outboundDay: string;
  outboundTime: string;
  inboundDay: string;
  inboundTime: string;
  totalSeats?: number;
}

/**
 * Agrega una nueva ruta de autobús a la flota oficial de Campamento.
 */
export const addBusRoute = (input: NewBusRouteInput): BusRouteInfo => {
  const currentRoutes = getActiveBusRoutes();
  const cleanDest = input.destination.trim();
  const slug = cleanDest.toLowerCase().replace(/[^a-z0-9]/g, '_') + '_' + Date.now().toString(36);
  const id = `camion_${slug}`;

  const created: BusRouteInfo = {
    id,
    name: input.name.trim() || `Camión ${cleanDest}`,
    destination: cleanDest,
    outbound: {
      origin: 'MLE (La Encantada)',
      destination: cleanDest,
      day: input.outboundDay.trim() || 'Jueves',
      time: input.outboundTime.trim() || '8:00 AM',
      fullSchedule: `Sale - ${input.outboundDay.trim() || 'Jueves'} ${input.outboundTime.trim() || '8:00 AM'}`
    },
    inbound: {
      origin: cleanDest,
      destination: 'MLE (La Encantada)',
      day: input.inboundDay.trim() || 'Miércoles',
      time: input.inboundTime.trim() || '12:00 PM',
      fullSchedule: `Sale - ${input.inboundDay.trim() || 'Miércoles'} ${input.inboundTime.trim() || '12:00 PM'}`
    },
    totalSeats: input.totalSeats || 50
  };

  const updated = [...currentRoutes, created];
  saveActiveBusRoutes(updated);
  return created;
};

/**
 * Elimina una ruta de autobús del sistema.
 */
export const deleteBusRoute = (routeId: string): boolean => {
  const currentRoutes = getActiveBusRoutes();
  const filtered = currentRoutes.filter(r => r.id !== routeId);
  // Al menos conservar 1 ruta si se intenta borrar todo
  if (filtered.length === 0) {
    return false;
  }
  saveActiveBusRoutes(filtered);
  return true;
};

/**
 * Restablece las rutas al catálogo predeterminado de fábrica (6 camiones oficiales).
 */
export const resetBusRoutesToDefault = (): void => {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY_ROUTES);
  window.dispatchEvent(new Event(ROUTES_CHANGE_EVENT));
};

/**
 * Obtiene la lista única de destinos de las rutas activas para sugerir en Pases de Salida.
 */
export const getActiveDestinations = (): string[] => {
  const routes = getActiveBusRoutes();
  const destinationsSet = new Set<string>();
  routes.forEach(r => {
    if (r.destination) {
      destinationsSet.add(r.destination.trim());
    }
  });
  return Array.from(destinationsSet);
};

/**
 * Hook reactivo para que cualquier componente escuche y se actualice al agregar o eliminar rutas.
 */
export const useActiveBusRoutes = (): BusRouteInfo[] => {
  const [routes, setRoutes] = useState<BusRouteInfo[]>(() => getActiveBusRoutes());

  useEffect(() => {
    const handleUpdate = () => {
      setRoutes(getActiveBusRoutes());
    };

    window.addEventListener(ROUTES_CHANGE_EVENT, handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener(ROUTES_CHANGE_EVENT, handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  return routes;
};
