/**
 * Catálogo Oficial de Paradas y Motor de Detección de Camiones MLE
 * (Minera La Encantada - First Majestic Silver Corp)
 * 
 * Basado en las directrices oficiales de Campamento y SEPMISA
 * para abordaje (ingreso a mina) y descenso (salida de mina).
 */

import { BusRouteInfo } from '../types';
import { getActiveCatalogStops } from './stopsManager';

export interface StopOption {
  label: string;
  fullAddress: string;
  isPrimary?: boolean;
}

export interface CityRouteStops {
  cityKey: string;
  cityName: string;
  // Identificadores de los camiones de Campamento que cubren esta ciudad / parada
  assignedBusIds: string[];
  busRouteName: string;
  busRouteNote: string;
  // Paradas de descenso (Salida de Mina LE ➔ Ciudad)
  dropoffStops: StopOption[];
  // Paradas de abordaje (Regreso a Mina Ciudad ➔ LE)
  returnPickupStops: StopOption[];
}

export const OFFICIAL_BUS_STOPS: CityRouteStops[] = [
  {
    cityKey: 'durango',
    cityName: 'Durango',
    assignedBusIds: ['camion_1_dgo', 'camion_2_dgo'],
    busRouteName: 'Camión a Durango',
    busRouteNote: 'Destino final de la corrida (Durango Capital)',
    dropoffStops: [
      {
        label: 'Blvd. Fco. Villa (Letras Durango)',
        fullAddress: 'Blvd Fco Villa Parada de Camión Urbano (Letras Durango) enseguida Central Camionera',
        isPrimary: true
      },
      {
        label: 'Central Médica Zaragoza',
        fullAddress: 'Central Médica Zaragoza, en Zaragoza 532, zona centro'
      },
      {
        label: 'Caseta León Guzmán',
        fullAddress: 'Caseta de cobro León Guzmán'
      },
      {
        label: 'Caseta Cuencamé',
        fullAddress: 'Caseta de cobro Cuencamé'
      }
    ],
    returnPickupStops: [
      {
        label: 'Central Médica Zaragoza',
        fullAddress: 'Central Médica Zaragoza, en Zaragoza 532, zona centro CP 34000',
        isPrimary: true
      },
      {
        label: 'Blvd. Fco. Villa (Letras Durango)',
        fullAddress: 'Blvd Fco Villa Parada de Camión Urbano (Letras Durango) enseguida Central Camionera'
      },
      {
        label: 'Caseta León Guzmán',
        fullAddress: 'Caseta de cobro León Guzmán'
      },
      {
        label: 'Caseta Cuencamé',
        fullAddress: 'Caseta de cobro Cuencamé'
      }
    ]
  },
  {
    cityKey: 'torreon',
    cityName: 'Torreón',
    assignedBusIds: ['camion_1_dgo', 'camion_2_dgo'],
    busRouteName: 'Camión a Durango',
    busRouteNote: 'Esta unidad cubre la ruta a Torreón y La Laguna',
    dropoffStops: [
      {
        label: 'HEB Senderos',
        fullAddress: 'HEB Senderos (San Pedro de las Colonias - Torreón 1950, Ejido la Unión)',
        isPrimary: true
      },
      {
        label: 'Soriana Verde',
        fullAddress: 'Soriana Verde (Carretera Torreón San Pedro KM 3.7 Con entronque a la Unión)'
      },
      {
        label: 'Caseta San Pedro',
        fullAddress: 'Caseta de cobro San Pedro'
      },
      {
        label: 'Caseta León Guzmán',
        fullAddress: 'Caseta de cobro León Guzmán'
      }
    ],
    returnPickupStops: [
      {
        label: 'Soriana Verde',
        fullAddress: 'Soriana Verde (Carretera Torreón San Pedro KM 3.7 Con entronque a la Unión)',
        isPrimary: true
      },
      {
        label: 'HEB Senderos',
        fullAddress: 'HEB Senderos (San Pedro de las Colonias - Torreón 1950, Ejido la Unión)'
      },
      {
        label: 'Caseta San Pedro',
        fullAddress: 'Caseta de cobro San Pedro'
      },
      {
        label: 'Caseta León Guzmán',
        fullAddress: 'Caseta de cobro León Guzmán'
      }
    ]
  },
  {
    cityKey: 'gomez_palacio',
    cityName: 'Gómez Palacio / Lerdo',
    assignedBusIds: ['camion_1_dgo', 'camion_2_dgo'],
    busRouteName: 'Camión a Durango',
    busRouteNote: 'Esta unidad cubre la escala en Gómez Palacio y Lerdo',
    dropoffStops: [
      {
        label: 'Caseta León Guzmán',
        fullAddress: 'Caseta de cobro León Guzmán',
        isPrimary: true
      },
      {
        label: 'HEB Senderos (Torreón)',
        fullAddress: 'HEB Senderos (San Pedro de las Colonias - Torreón 1950, Ejido la Unión)'
      }
    ],
    returnPickupStops: [
      {
        label: 'Caseta León Guzmán',
        fullAddress: 'Caseta de cobro León Guzmán',
        isPrimary: true
      },
      {
        label: 'Soriana Verde (Torreón)',
        fullAddress: 'Soriana Verde (Carretera Torreón San Pedro KM 3.7 Con entronque a la Unión)'
      }
    ]
  },
  {
    cityKey: 'monclova',
    cityName: 'Monclova',
    assignedBusIds: ['camion_1_dgo', 'camion_2_dgo'],
    busRouteName: 'Camión a Durango',
    busRouteNote: 'Esta unidad cubre la escala en Monclova (Sarahgas / Mobil)',
    dropoffStops: [
      {
        label: 'Gasera Sarahgas',
        fullAddress: 'Gasera Sarahgas (Estableros del Nte., Monclova)',
        isPrimary: true
      },
      {
        label: 'Oxxo Gasolinera Mobil (Monumento Azul)',
        fullAddress: 'Oxxo en gasolinera Mobil (Frente a Monumento Azul, Carretera 57 KM 6.5)'
      }
    ],
    returnPickupStops: [
      {
        label: 'Oxxo Gasolinera Mobil (Monumento Azul)',
        fullAddress: 'Oxxo en gasolinera Mobil (Frente a Monumento Azul, Carretera 57 KM 6.5)',
        isPrimary: true
      },
      {
        label: 'Gasera Sarahgas',
        fullAddress: 'Gasera Sarahgas (Estableros del Nte., Monclova)'
      }
    ]
  },
  {
    cityKey: 'san_buena',
    cityName: 'San Buenaventura',
    assignedBusIds: ['camion_1_dgo', 'camion_2_dgo'],
    busRouteName: 'Camión a Durango',
    busRouteNote: 'Esta unidad cubre la escala en San Buenaventura',
    dropoffStops: [
      {
        label: 'Refaccionaria D-LUNA',
        fullAddress: 'Magisterio 108, Col. 18 de Febrero, San Buenaventura (A un costado de refaccionaria D-LUNA)',
        isPrimary: true
      },
      {
        label: 'Gasolinera Windstar',
        fullAddress: '100 Francisco I. Madero, San Buenaventura (Enfrente Gasolinera Windstar)'
      }
    ],
    returnPickupStops: [
      {
        label: 'Gasolinera Windstar (Fco. I. Madero)',
        fullAddress: '100 Francisco I. Madero, San Buenaventura (Enfrente Gasolinera Windstar)',
        isPrimary: true
      },
      {
        label: 'Refaccionaria D-LUNA',
        fullAddress: 'Magisterio 108, Col. 18 de Febrero, San Buenaventura (A un costado de refaccionaria D-LUNA)'
      }
    ]
  },
  {
    cityKey: 'cuatro_cienegas',
    cityName: 'Cuatro Ciénegas',
    assignedBusIds: ['camion_1_dgo', 'camion_2_dgo'],
    busRouteName: 'Camión a Durango',
    busRouteNote: 'Esta unidad cubre la escala en Cuatro Ciénegas',
    dropoffStops: [
      {
        label: 'Gasolinera salida a Sacramento (Oxxo)',
        fullAddress: 'Cuatro Ciénegas – Gasolinera salida a Sacramento (Oxxo)',
        isPrimary: true
      }
    ],
    returnPickupStops: [
      {
        label: 'Gasolinera salida a Sacramento (Oxxo)',
        fullAddress: 'Cuatro Ciénegas – Gasolinera salida a Sacramento (Oxxo)',
        isPrimary: true
      }
    ]
  },
  {
    cityKey: 'muzquiz',
    cityName: 'Múzquiz',
    assignedBusIds: ['camion_muzquiz'],
    busRouteName: 'Camión Múzquiz',
    busRouteNote: 'Destino directo hacia Múzquiz y Palaú',
    dropoffStops: [
      {
        label: 'Oficinas de la empresa en Múzquiz',
        fullAddress: 'Oficinas de la empresa Minera La Encantada en Múzquiz',
        isPrimary: true
      },
      {
        label: 'Central Camionera Múzquiz',
        fullAddress: 'Central Camionera de Múzquiz'
      },
      {
        label: 'Entronque / Caseta Palaú',
        fullAddress: 'Entronque / Caseta a Palaú'
      }
    ],
    returnPickupStops: [
      {
        label: 'Oficinas de la empresa en Múzquiz',
        fullAddress: 'Oficinas de la empresa Minera La Encantada en Múzquiz (14:00 hrs)',
        isPrimary: true
      },
      {
        label: 'Entronque / Caseta Palaú',
        fullAddress: 'Entronque / Caseta a Palaú'
      }
    ]
  },
  {
    cityKey: 'nueva_rosita',
    cityName: 'Nueva Rosita',
    assignedBusIds: ['camion_rosita'],
    busRouteName: 'Camión Rosita',
    busRouteNote: 'Destino directo hacia Nueva Rosita y Sabinas',
    dropoffStops: [
      {
        label: 'Área oficial de abordaje Nueva Rosita',
        fullAddress: 'Área oficial de abordaje de personal en Nueva Rosita',
        isPrimary: true
      },
      {
        label: 'Entronque Sabinas',
        fullAddress: 'Entronque Carretera Sabinas - Nueva Rosita'
      }
    ],
    returnPickupStops: [
      {
        label: 'Área oficial de abordaje Nueva Rosita',
        fullAddress: 'Área oficial de abordaje de personal en Nueva Rosita (13:00 hrs)',
        isPrimary: true
      },
      {
        label: 'Entronque Sabinas',
        fullAddress: 'Entronque Carretera Sabinas - Nueva Rosita'
      }
    ]
  },
  {
    cityKey: 'ocampo',
    cityName: 'Ocampo',
    assignedBusIds: ['camion_ocampo'],
    busRouteName: 'Camión Ocampo',
    busRouteNote: 'Destino directo hacia Ocampo y Ejido San Miguel',
    dropoffStops: [
      {
        label: 'Gasolinera salida Ejido San Miguel',
        fullAddress: 'Gasolinera salida a Ejido San Miguel, Ocampo',
        isPrimary: true
      }
    ],
    returnPickupStops: [
      {
        label: 'Gasolinera salida Ejido San Miguel',
        fullAddress: 'Gasolinera salida a Ejido San Miguel, Ocampo (13:00 hrs)',
        isPrimary: true
      }
    ]
  },
  {
    cityKey: 'chihuahua',
    cityName: 'Chihuahua',
    assignedBusIds: ['camion_chihuahua'],
    busRouteName: 'Camión Chihuahua',
    busRouteNote: 'Esta unidad cubre Jiménez, Camargo, Delicias y Chihuahua',
    dropoffStops: [
      {
        label: 'Blvd. Juan Pablo II (Frente Central)',
        fullAddress: 'Blvd. Juan Pablo II trayecto al aeropuerto, parada de camión urbano enfrente de la Central de Autobuses Chihuahua',
        isPrimary: true
      },
      {
        label: 'Caseta Camargo',
        fullAddress: 'Caseta de cobro Camargo'
      },
      {
        label: 'Delicias (Entronque)',
        fullAddress: 'Entronque / Parada Delicias'
      },
      {
        label: 'Caseta Jiménez',
        fullAddress: 'Caseta de cobro Jiménez'
      }
    ],
    returnPickupStops: [
      {
        label: 'Blvd. Juan Pablo II (Frente Central)',
        fullAddress: 'Blvd. Juan Pablo II trayecto al aeropuerto, parada de camión urbano enfrente de la Central de Autobuses Chihuahua (04:00 AM)',
        isPrimary: true
      },
      {
        label: 'Caseta Camargo',
        fullAddress: 'Caseta de cobro Camargo'
      },
      {
        label: 'Delicias (Entronque)',
        fullAddress: 'Entronque / Parada Delicias'
      },
      {
        label: 'Caseta Jiménez',
        fullAddress: 'Caseta de cobro Jiménez'
      }
    ]
  }
];

/**
 * Normaliza un texto para comparaciones flexibles (quita acentos, puntuación y mayúsculas).
 */
export const normalizeCityText = (text: string): string => {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
};

/**
 * Busca las paradas oficiales asignadas a un destino dado.
 * Considera paradas oficiales de fábrica y personalizadas agregadas por Campamento.
 */
export const getStopsForDestination = (
  destination: string,
  providedCatalog?: CityRouteStops[]
): CityRouteStops | null => {
  if (!destination || !destination.trim()) return null;
  const target = normalizeCityText(destination);
  const catalog = providedCatalog || getActiveCatalogStops();

  // Búsqueda directa o por coincidencia parcial
  for (const entry of catalog) {
    const key = normalizeCityText(entry.cityKey);
    const name = normalizeCityText(entry.cityName);

    if (
      target.includes(key) ||
      key.includes(target) ||
      target.includes(name) ||
      name.includes(target)
    ) {
      return entry;
    }
  }

  // Casos especiales y alias comunes
  if (target.includes('dgo') || target.includes('durango')) {
    return catalog.find(s => s.cityKey === 'durango') || null;
  }
  if (target.includes('torreon') || target.includes('laguna') || target.includes('san pedro')) {
    return catalog.find(s => s.cityKey === 'torreon') || null;
  }
  if (target.includes('gomez') || target.includes('lerdo')) {
    return catalog.find(s => s.cityKey === 'gomez_palacio') || null;
  }
  if (target.includes('buena') || target.includes('san buena') || target.includes('buenaventura')) {
    return catalog.find(s => s.cityKey === 'san_buena') || null;
  }
  if (target.includes('monclova') || target.includes('frontera') || target.includes('estancia')) {
    return catalog.find(s => s.cityKey === 'monclova') || null;
  }
  if (target.includes('cienegas') || target.includes('cuatro')) {
    return catalog.find(s => s.cityKey === 'cuatro_cienegas') || null;
  }
  if (target.includes('muzquiz') || target.includes('palau') || target.includes('esperanzas')) {
    return catalog.find(s => s.cityKey === 'muzquiz') || null;
  }
  if (target.includes('rosita') || target.includes('sabinas') || target.includes('nueva rosita') || target.includes('cloete') || target.includes('agujita')) {
    return catalog.find(s => s.cityKey === 'nueva_rosita') || null;
  }
  if (target.includes('ocampo') || target.includes('san miguel')) {
    return catalog.find(s => s.cityKey === 'ocampo') || null;
  }
  if (
    target.includes('chih') ||
    target.includes('chihuahua') ||
    target.includes('delicias') ||
    target.includes('camargo') ||
    target.includes('jimenez')
  ) {
    return catalog.find(s => s.cityKey === 'chihuahua') || null;
  }

  return null;
};

export interface DetectedBusInfo {
  busId: string;
  busName: string;
  busRouteNote: string;
  cityName: string;
  candidateBusIds: string[];
}

/**
 * Motor de detección automática de autobús según la ciudad o parada ingresada por el trabajador.
 * Soporta múltiples unidades para un mismo destino (ej. 1er y 2do Camión a Durango,
 * o si en el futuro se agregan más camiones a Chihuahua, Torreón, etc.).
 * Garantiza que la solicitud se canalice a las listas de espera de TODOS los camiones que cubren la ruta.
 */
export const detectBusForDestination = (
  destination: string,
  dropoffLocation?: string,
  customRoutes: BusRouteInfo[] = []
): DetectedBusInfo | null => {
  const destClean = (destination || '').trim();
  const dropClean = (dropoffLocation || '').trim();
  const combined = `${destClean} ${dropClean}`;

  if (!destClean && !dropClean) return null;

  const destNorm = normalizeCityText(destClean);
  const dropNorm = normalizeCityText(dropClean);
  const combNorm = normalizeCityText(combined);

  // 1. Buscar en el catálogo oficial de paradas y ciudades (ej. Durango, Torreón, Monclova, Chihuahua, etc.)
  const cityStops = getStopsForDestination(destClean) || getStopsForDestination(dropClean);

  // Conjunto de IDs de camiones candidatos (sin duplicados)
  const candidateIdsSet = new Set<string>();

  // Si existe en el catálogo oficial, agregar los camiones asignados por defecto
  if (cityStops) {
    cityStops.assignedBusIds.forEach(id => candidateIdsSet.add(id));
  }

  // 2. Buscar en TODAS las rutas activas de Campamento (rutas oficiales y nuevas rutas creadas en el sistema)
  customRoutes.forEach(r => {
    const rDestNorm = normalizeCityText(r.destination);
    const rNameNorm = normalizeCityText(r.name);

    let isMatch = false;

    // A) Coincidencia directa por destino o nombre de la ruta
    if (
      destNorm &&
      (rDestNorm === destNorm ||
        rDestNorm.includes(destNorm) ||
        destNorm.includes(rDestNorm) ||
        rNameNorm.includes(destNorm))
    ) {
      isMatch = true;
    }

    // B) Coincidencia por parada de descenso
    if (
      dropNorm &&
      (rDestNorm.includes(dropNorm) || dropNorm.includes(rDestNorm) || rNameNorm.includes(dropNorm))
    ) {
      isMatch = true;
    }

    // C) Coincidencia con la familia o cabecera de la ciudad del catálogo
    if (cityStops) {
      const catCityNorm = normalizeCityText(cityStops.cityName);

      // Si la ruta va a la misma ciudad cabecera (ej. 2do camión de Chihuahua, refuerzo Durango, etc.)
      if (
        rDestNorm === catCityNorm ||
        rDestNorm.includes(catCityNorm) ||
        catCityNorm.includes(rDestNorm) ||
        rNameNorm.includes(catCityNorm)
      ) {
        isMatch = true;
      }

      // Escalas de la ruta a Durango (Torreón, Gómez Palacio, Monclova, San Buena, Cuatro Ciénegas)
      if (
        cityStops.assignedBusIds.includes('camion_1_dgo') ||
        cityStops.assignedBusIds.includes('camion_2_dgo')
      ) {
        if (rDestNorm.includes('durango') || rNameNorm.includes('durango')) {
          isMatch = true;
        }
      }

      // Escalas de la ruta a Chihuahua (Delicias, Camargo, Jiménez)
      if (cityStops.assignedBusIds.includes('camion_chih')) {
        if (rDestNorm.includes('chihuahua') || rNameNorm.includes('chihuahua')) {
          isMatch = true;
        }
      }

      // Escalas de la ruta a Rosita (Sabinas, Agujita, Cloete)
      if (cityStops.assignedBusIds.includes('camion_rosita')) {
        if (rDestNorm.includes('rosita') || rNameNorm.includes('rosita') || rDestNorm.includes('sabinas')) {
          isMatch = true;
        }
      }
    }

    if (isMatch) {
      candidateIdsSet.add(r.id);
    }
  });

  // Filtrar para conservar únicamente los camiones que existen y están activos en customRoutes (si customRoutes fue provisto)
  const candidateBusIds: string[] = [];
  candidateIdsSet.forEach(id => {
    if (customRoutes.length === 0 || customRoutes.some(r => r.id === id)) {
      candidateBusIds.push(id);
    }
  });

  if (candidateBusIds.length === 0) {
    return null;
  }

  // Buscar información de las unidades coincidentes
  const matchingBuses = customRoutes.filter(r => candidateBusIds.includes(r.id));
  const cityName = cityStops ? cityStops.cityName : (matchingBuses[0]?.destination || destClean);

  let busName = '';
  let busRouteNote = '';

  if (candidateBusIds.length === 1) {
    const single = matchingBuses[0];
    busName = single ? single.name : (cityStops?.busRouteName || `Camión a ${cityName}`);
    busRouteNote = cityStops?.busRouteNote || `Ruta oficial directa a ${cityName}`;
  } else if (candidateBusIds.length === 2) {
    const isDurangoFamily =
      candidateBusIds.includes('camion_1_dgo') ||
      candidateBusIds.includes('camion_2_dgo') ||
      cityName.toLowerCase().includes('durango') ||
      cityName.toLowerCase().includes('torre');

    if (isDurangoFamily) {
      busName = 'Ruta a Durango (1er y 2do Camión)';
      busRouteNote =
        cityStops?.busRouteNote ||
        'Ruta oficial con escalas en La Laguna y Centro de Coahuila hacia Durango';
    } else {
      busName = `Ruta a ${cityName} (2 unidades disponibles)`;
      busRouteNote =
        cityStops?.busRouteNote ||
        `Ruta oficial con 2 unidades disponibles hacia ${cityName}`;
    }
  } else {
    busName = `Ruta a ${cityName} (${candidateBusIds.length} unidades disponibles)`;
    busRouteNote =
      cityStops?.busRouteNote ||
      `Ruta oficial con múltiples corridas disponibles hacia ${cityName}`;
  }

  return {
    busId: candidateBusIds[0],
    busName,
    busRouteNote,
    cityName,
    candidateBusIds
  };
};

/**
 * Determina si una solicitud de pase de salida debe mostrarse en la lista de asignación
 * de un camión específico de Campamento (soporta paradas intermedias).
 * 
 * Por ejemplo: Si el camión seleccionado es "1er Camión a Durango",
 * aceptará pasajeros que van a Durango, Torreón, Gómez Palacio, Monclova, San Buena o Cuatro Ciénegas.
 */
export const isPassMatchingBusRoute = (
  pass: {
    destination?: string | null;
    dropoff_location?: string | null;
    departure_bus?: string | null;
    departure_seat?: number | string | null;
    return_bus?: string | null;
    return_seat?: number | string | null;
  },
  selectedBusId: string,
  selectedBusDestination: string,
  selectedBusName: string,
  tripDirection: 'salida' | 'regreso' = 'salida',
  customRoutes: BusRouteInfo[] = []
): boolean => {
  const hasSeat = tripDirection === 'salida' ? !!pass.departure_seat : !!pass.return_seat;
  const assignedBus = tripDirection === 'salida' ? pass.departure_bus : pass.return_bus;

  // Si ya tiene un asiento asignado por Campamento en una unidad específica:
  if (hasSeat && assignedBus) {
    return assignedBus === selectedBusId;
  }

  // Si aún no tiene asiento asignado, detectamos qué camión le corresponde según su destino o punto de bajada:
  const detected = detectBusForDestination(
    pass.destination || '',
    pass.dropoff_location || '',
    customRoutes
  );

  if (detected) {
    // Si este camión es uno de los candidatos para esa ciudad o escala:
    if (detected.candidateBusIds.includes(selectedBusId)) {
      return true;
    }
    // Si no está en los candidatos, no corresponde a este camión
    return false;
  }

  // Fallback por texto si es una ciudad libre o nueva:
  const busDestNorm = normalizeCityText(selectedBusDestination);
  const busNameNorm = normalizeCityText(selectedBusName);
  const passDestNorm = normalizeCityText(pass.destination || '');
  const passDropNorm = normalizeCityText(pass.dropoff_location || '');

  return (
    passDestNorm.includes(busDestNorm) ||
    busDestNorm.includes(passDestNorm) ||
    passDropNorm.includes(busDestNorm) ||
    busNameNorm.includes(passDestNorm)
  );
};

/**
 * Ciudades oficiales recomendadas para selección rápida en el formulario de Pase de Salida.
 */
export interface QuickCityDestination {
  city: string;
  label: string;
  busCoverage: string;
}

export const OFFICIAL_CITIES_FOR_FORM: QuickCityDestination[] = [
  { city: 'Durango', label: 'Durango', busCoverage: 'Camión a Durango' },
  { city: 'Torreón', label: 'Torreón', busCoverage: 'Camión a Durango (escala La Laguna)' },
  { city: 'Gómez Palacio', label: 'Gómez Palacio', busCoverage: 'Camión a Durango (escala La Laguna)' },
  { city: 'Monclova', label: 'Monclova', busCoverage: 'Camión a Durango (escala Monclova)' },
  { city: 'San Buenaventura', label: 'San Buena', busCoverage: 'Camión a Durango (escala San Buena)' },
  { city: 'Cuatro Ciénegas', label: 'Cuatro Ciénegas', busCoverage: 'Camión a Durango (escala Ciénegas)' },
  { city: 'Chihuahua', label: 'Chihuahua', busCoverage: 'Camión Chihuahua' },
  { city: 'Delicias', label: 'Delicias / Camargo', busCoverage: 'Camión Chihuahua (escala)' },
  { city: 'Múzquiz', label: 'Múzquiz', busCoverage: 'Camión Múzquiz' },
  { city: 'Nueva Rosita', label: 'Nueva Rosita', busCoverage: 'Camión Rosita' },
  { city: 'Sabinas', label: 'Sabinas', busCoverage: 'Camión Rosita (escala)' },
  { city: 'Ocampo', label: 'Ocampo', busCoverage: 'Camión Ocampo' }
];

/**
 * Obtiene todas las paradas de descenso para el datalist general (oficiales + dinámicas).
 */
export const getAllOfficialDropoffStops = (): StopOption[] => {
  const catalog = getActiveCatalogStops();
  const map = new Map<string, StopOption>();
  catalog.forEach(city => {
    city.dropoffStops.forEach(stop => {
      if (!map.has(stop.fullAddress)) {
        map.set(stop.fullAddress, stop);
      }
    });
  });
  return Array.from(map.values());
};

/**
 * Obtiene todas las paradas de abordaje para el datalist general (oficiales + dinámicas).
 */
export const getAllOfficialPickupStops = (): StopOption[] => {
  const catalog = getActiveCatalogStops();
  const map = new Map<string, StopOption>();
  catalog.forEach(city => {
    city.returnPickupStops.forEach(stop => {
      if (!map.has(stop.fullAddress)) {
        map.set(stop.fullAddress, stop);
      }
    });
  });
  return Array.from(map.values());
};
