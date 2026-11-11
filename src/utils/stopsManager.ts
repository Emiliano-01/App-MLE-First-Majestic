import { useState, useEffect } from 'react';
import { StopOption, CityRouteStops, OFFICIAL_BUS_STOPS, normalizeCityText } from './busStopsCatalog';
import { BusRouteInfo } from '../types';
import { getActiveBusRoutes } from './routesManager';

const STORAGE_KEY_CUSTOM_STOPS = 'mle_bus_stops_custom_v1';
const STORAGE_KEY_DELETED_STOPS = 'mle_bus_stops_deleted_v1';
export const STOPS_CHANGE_EVENT = 'mle_bus_stops_updated';

export interface CustomStop {
  id: string;
  cityKey: string;
  cityName: string;
  label: string;
  fullAddress: string;
  type: 'salida' | 'regreso' | 'ambas';
  assignedBusIds: string[];
  isCustom: boolean;
  createdAt?: string;
}

export interface NewStopInput {
  cityKey?: string;
  cityName: string;
  label: string;
  fullAddress: string;
  type: 'salida' | 'regreso' | 'ambas';
  assignedBusIds?: string[];
}

/**
 * Obtiene las paradas personalizadas agregadas por Supervisión de Campamento.
 */
export const getActiveCustomStops = (): CustomStop[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CUSTOM_STOPS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch (e) {
    console.error('Error cargando paradas personalizadas:', e);
  }
  return [];
};

/**
 * Guarda las paradas personalizadas en localStorage y emite el evento global.
 */
export const saveActiveCustomStops = (stops: CustomStop[]): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_CUSTOM_STOPS, JSON.stringify(stops));
    window.dispatchEvent(new Event(STOPS_CHANGE_EVENT));
  } catch (e) {
    console.error('Error guardando paradas personalizadas:', e);
  }
};

/**
 * Obtiene la lista de identificadores/direcciones de paradas oficiales eliminadas.
 */
export const getDeletedStopKeys = (): string[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DELETED_STOPS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch (e) {
    console.error('Error cargando paradas eliminadas:', e);
  }
  return [];
};

/**
 * Guarda la lista de paradas eliminadas en localStorage y emite el evento global.
 */
export const saveDeletedStopKeys = (keys: string[]): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_DELETED_STOPS, JSON.stringify(keys));
    window.dispatchEvent(new Event(STOPS_CHANGE_EVENT));
  } catch (e) {
    console.error('Error guardando paradas eliminadas:', e);
  }
};

/**
 * Agrega una nueva parada oficial a la logística de transporte.
 */
export const addCustomStop = (input: NewStopInput): CustomStop => {
  const currentCustom = getActiveCustomStops();
  const cleanLabel = input.label.trim();
  const cleanAddress = input.fullAddress.trim() || cleanLabel;
  const cleanCity = input.cityName.trim();
  const cityKey = input.cityKey || normalizeCityText(cleanCity).replace(/[^a-z0-9]/g, '_');

  // Si no se especificaron camiones, determinar automáticamente según la ciudad
  let assignedBusIds = input.assignedBusIds && input.assignedBusIds.length > 0 ? input.assignedBusIds : [];
  if (assignedBusIds.length === 0) {
    const activeRoutes = getActiveBusRoutes();
    const cityNorm = normalizeCityText(cleanCity);
    
    // Buscar si es de la familia de Durango (Torreón, Gómez, Monclova, San Buena, Cuatro Ciénegas)
    if (
      cityNorm.includes('durango') ||
      cityNorm.includes('torreon') ||
      cityNorm.includes('gomez') ||
      cityNorm.includes('lerdo') ||
      cityNorm.includes('monclova') ||
      cityNorm.includes('buena') ||
      cityNorm.includes('cienegas')
    ) {
      assignedBusIds = ['camion_1_dgo', 'camion_2_dgo'];
    } else if (
      cityNorm.includes('chihuahua') ||
      cityNorm.includes('delicias') ||
      cityNorm.includes('camargo') ||
      cityNorm.includes('jimenez')
    ) {
      assignedBusIds = ['camion_chih'];
    } else if (cityNorm.includes('muzquiz') || cityNorm.includes('palau')) {
      assignedBusIds = ['camion_muzquiz'];
    } else if (cityNorm.includes('rosita') || cityNorm.includes('sabinas')) {
      assignedBusIds = ['camion_rosita'];
    } else if (cityNorm.includes('ocampo')) {
      assignedBusIds = ['camion_ocampo'];
    }

    // Agregar cualquier ruta activa adicional que coincida
    activeRoutes.forEach(r => {
      const rDestNorm = normalizeCityText(r.destination);
      if (rDestNorm === cityNorm || cityNorm.includes(rDestNorm) || rDestNorm.includes(cityNorm)) {
        if (!assignedBusIds.includes(r.id)) {
          assignedBusIds.push(r.id);
        }
      }
    });
  }

  const id = `stop_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
  const newStop: CustomStop = {
    id,
    cityKey,
    cityName: cleanCity,
    label: cleanLabel,
    fullAddress: cleanAddress,
    type: input.type,
    assignedBusIds,
    isCustom: true,
    createdAt: new Date().toISOString()
  };

  const updated = [newStop, ...currentCustom];
  saveActiveCustomStops(updated);

  // Si estaba marcada como eliminada previamente, desmarcarla
  const deletedKeys = getDeletedStopKeys();
  const filteredDeleted = deletedKeys.filter(
    k => k !== normalizeCityText(cleanAddress) && k !== id
  );
  if (filteredDeleted.length !== deletedKeys.length) {
    saveDeletedStopKeys(filteredDeleted);
  }

  return newStop;
};

/**
 * Elimina una parada (ya sea personalizada o de las oficiales por defecto).
 */
export const deleteStop = (stopIdOrAddress: string): boolean => {
  const normKey = normalizeCityText(stopIdOrAddress);

  // 1. Si es personalizada, removerla de la lista de personalizadas
  const currentCustom = getActiveCustomStops();
  const isCustomMatch = currentCustom.some(
    s => s.id === stopIdOrAddress || normalizeCityText(s.fullAddress) === normKey || normalizeCityText(s.label) === normKey
  );

  if (isCustomMatch) {
    const filtered = currentCustom.filter(
      s => s.id !== stopIdOrAddress && normalizeCityText(s.fullAddress) !== normKey && normalizeCityText(s.label) !== normKey
    );
    saveActiveCustomStops(filtered);
    return true;
  }

  // 2. Si es una parada oficial por defecto, agregarla al registro de paradas eliminadas
  const deletedKeys = getDeletedStopKeys();
  if (!deletedKeys.includes(normKey)) {
    deletedKeys.push(normKey);
    saveDeletedStopKeys(deletedKeys);
  }
  return true;
};

/**
 * Restablece todas las paradas a su configuración oficial original de fábrica.
 */
export const resetStopsToDefault = (): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEY_CUSTOM_STOPS);
    localStorage.removeItem(STORAGE_KEY_DELETED_STOPS);
    window.dispatchEvent(new Event(STOPS_CHANGE_EVENT));
  } catch (e) {
    console.error('Error restableciendo paradas:', e);
  }
};

/**
 * Obtiene el catálogo completo de paradas fusionando las oficiales de fábrica
 * (menos las eliminadas) con las agregadas dinámicamente por Campamento.
 */
export const getActiveCatalogStops = (): CityRouteStops[] => {
  const customStops = getActiveCustomStops();
  const deletedKeys = new Set(getDeletedStopKeys().map(k => normalizeCityText(k)));

  // Clonar el catálogo base oficial y filtrar paradas eliminadas
  const catalog: CityRouteStops[] = OFFICIAL_BUS_STOPS.map(city => {
    return {
      ...city,
      dropoffStops: city.dropoffStops.filter(
        s => !deletedKeys.has(normalizeCityText(s.fullAddress)) && !deletedKeys.has(normalizeCityText(s.label))
      ),
      returnPickupStops: city.returnPickupStops.filter(
        s => !deletedKeys.has(normalizeCityText(s.fullAddress)) && !deletedKeys.has(normalizeCityText(s.label))
      )
    };
  });

  // Fusionar las paradas personalizadas
  customStops.forEach(cs => {
    const csNormKey = normalizeCityText(cs.fullAddress);
    if (deletedKeys.has(csNormKey)) return;

    // Buscar si ya existe la ciudad en el catálogo
    const targetCityNorm = normalizeCityText(cs.cityName);
    let cityEntry = catalog.find(
      c => c.cityKey === cs.cityKey || normalizeCityText(c.cityName) === targetCityNorm
    );

    if (!cityEntry) {
      // Crear nueva entrada de ciudad si no existía (ej. nueva ruta Saltillo)
      cityEntry = {
        cityKey: cs.cityKey,
        cityName: cs.cityName,
        assignedBusIds: cs.assignedBusIds,
        busRouteName: `Camión a ${cs.cityName}`,
        busRouteNote: `Ruta con escalas en ${cs.cityName}`,
        dropoffStops: [],
        returnPickupStops: []
      };
      catalog.push(cityEntry);
    }

    const stopOpt: StopOption = {
      label: cs.label,
      fullAddress: cs.fullAddress,
      isPrimary: false
    };

    if (cs.type === 'salida' || cs.type === 'ambas') {
      const alreadyHasDrop = cityEntry.dropoffStops.some(
        s => normalizeCityText(s.fullAddress) === csNormKey
      );
      if (!alreadyHasDrop) {
        cityEntry.dropoffStops.push(stopOpt);
      }
    }

    if (cs.type === 'regreso' || cs.type === 'ambas') {
      const alreadyHasPickup = cityEntry.returnPickupStops.some(
        s => normalizeCityText(s.fullAddress) === csNormKey
      );
      if (!alreadyHasPickup) {
        cityEntry.returnPickupStops.push(stopOpt);
      }
    }
  });

  return catalog;
};

export interface FlatStopItem {
  id: string;
  cityKey: string;
  cityName: string;
  label: string;
  fullAddress: string;
  type: 'salida' | 'regreso' | 'ambas';
  isCustom: boolean;
  assignedBusIds: string[];
}

/**
 * Obtiene una lista plana de todas las paradas activas para la interfaz de gestión de Campamento.
 */
export const getAllActiveStopsFlat = (): FlatStopItem[] => {
  const catalog = getActiveCatalogStops();
  const customStops = getActiveCustomStops();
  const customMap = new Map<string, CustomStop>();
  customStops.forEach(cs => {
    customMap.set(normalizeCityText(cs.fullAddress), cs);
  });

  const list: FlatStopItem[] = [];
  const visitedAddresses = new Set<string>();

  catalog.forEach(city => {
    // Paradas que están en ambos sentidos
    const dropAddresses = new Map(city.dropoffStops.map(s => [normalizeCityText(s.fullAddress), s]));
    const pickupAddresses = new Map(city.returnPickupStops.map(s => [normalizeCityText(s.fullAddress), s]));

    // Revisar dropoff
    city.dropoffStops.forEach(drop => {
      const normAddr = normalizeCityText(drop.fullAddress);
      if (visitedAddresses.has(normAddr)) return;
      visitedAddresses.add(normAddr);

      const hasPickup = pickupAddresses.has(normAddr);
      const customInfo = customMap.get(normAddr);

      list.push({
        id: customInfo ? customInfo.id : `def_${city.cityKey}_${normAddr.slice(0, 15)}`,
        cityKey: city.cityKey,
        cityName: city.cityName,
        label: drop.label,
        fullAddress: drop.fullAddress,
        type: hasPickup ? 'ambas' : 'salida',
        isCustom: !!customInfo,
        assignedBusIds: customInfo ? customInfo.assignedBusIds : city.assignedBusIds
      });
    });

    // Revisar pickup que no estaban en dropoff
    city.returnPickupStops.forEach(pick => {
      const normAddr = normalizeCityText(pick.fullAddress);
      if (visitedAddresses.has(normAddr)) return;
      visitedAddresses.add(normAddr);

      const customInfo = customMap.get(normAddr);
      list.push({
        id: customInfo ? customInfo.id : `def_${city.cityKey}_${normAddr.slice(0, 15)}`,
        cityKey: city.cityKey,
        cityName: city.cityName,
        label: pick.label,
        fullAddress: pick.fullAddress,
        type: 'regreso',
        isCustom: !!customInfo,
        assignedBusIds: customInfo ? customInfo.assignedBusIds : city.assignedBusIds
      });
    });
  });

  return list;
};

/**
 * Hook reactivo para que los componentes se actualicen al agregar o eliminar paradas.
 */
export const useActiveBusStops = () => {
  const [catalog, setCatalog] = useState<CityRouteStops[]>(() => getActiveCatalogStops());
  const [flatStops, setFlatStops] = useState<FlatStopItem[]>(() => getAllActiveStopsFlat());

  useEffect(() => {
    const handleUpdate = () => {
      setCatalog(getActiveCatalogStops());
      setFlatStops(getAllActiveStopsFlat());
    };

    window.addEventListener(STOPS_CHANGE_EVENT, handleUpdate);
    return () => {
      window.removeEventListener(STOPS_CHANGE_EVENT, handleUpdate);
    };
  }, []);

  return { catalog, flatStops };
};
