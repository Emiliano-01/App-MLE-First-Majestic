export type AppRole =
  | 'colaborador'
  | 'supervisor'
  | 'jefe_area'
  | 'superintendente'
  | 'gerente'
  | 'rh'
  | 'sepmisa';

export type RequestType = 'descanso' | 'salida' | 'mantenimiento';

export type ApprovalStatus =
  | 'pendiente'
  | 'aprobado_jefe'
  | 'aprobado_seguridad'
  | 'aprobado_rh'
  | 'aprobado'
  | 'rechazado_jefe'
  | 'rechazado_seguridad'
  | 'rechazado_rh'
  | 'rechazado'
  | 'en_proceso'
  | 'terminado';

export interface UserProfile {
  id: string;
  email: string;
  payroll_number: string;
  full_name: string;
  role: AppRole;
  unit: string;
  department: string;
  area: string;
  position: string;
  boss_id?: string;
  boss_name?: string;
  rotation: string;
  is_active: boolean;
}

export interface Approval {
  id: string;
  request_id: string;
  approver_id: string;
  approver_role: AppRole;
  approval_type: 'jefe_inmediato' | 'seguridad_industrial' | 'recursos_humanos';
  status: 'pendiente' | 'aprobado' | 'rechazado';
  note?: string;
  decided_at?: string;
  approver_name?: string;
}

export interface RequestRecord {
  id: string;
  created_by: string;
  type: RequestType;
  status: ApprovalStatus;
  unit?: string;
  department?: string;
  area?: string;
  start_date?: string;
  return_date?: string;
  days?: number;
  priority?: 'normal' | 'urgente';
  location?: string;
  description?: string;
  form?: Record<string, any>;
  created_at: string;
  applicant_name?: string;
  applicant_payroll?: string;
  applicant_position?: string;
  applicant_department?: string;
  applicant_role?: string;
  role?: string;
  rotation?: string;
  approvals?: Approval[];
  destination?: string;
  dropoff_location?: string;
  return_pickup_location?: string;
  departure_bus?: string;
  departure_seat?: number;
  return_bus?: string;
  return_seat?: number;
  boarded_at?: string;
  boarded_by?: string;
  returned_at?: string;
  returned_by?: string;
  returned_notes?: string;
  assigned_worker_id?: string;
  assigned_worker_name?: string;
  assigned_worker_email?: string;
  task_status?: 'pendiente' | 'en_proceso' | 'terminado';
  completed_at?: string;
  completed_notes?: string;
  pending_approval_id?: string;
  pending_approval_type?: 'jefe_inmediato' | 'seguridad_industrial' | 'recursos_humanos';
  is_substitute_approval?: boolean;
}

export interface BusRouteInfo {
  id: string;
  name: string;
  destination: string;
  outbound: {
    origin: string;
    destination: string;
    day: string;
    time: string;
    fullSchedule: string;
  };
  inbound: {
    origin: string;
    destination: string;
    day: string;
    time: string;
    fullSchedule: string;
  };
  totalSeats: number;
}

export const BUS_ROUTES: BusRouteInfo[] = [
  {
    id: 'camion_1_dgo',
    name: '1er Camión a Durango',
    destination: 'Durango',
    outbound: {
      origin: 'MLE (La Encantada)',
      destination: 'Durango',
      day: 'Miércoles',
      time: '7:30 PM',
      fullSchedule: 'Sale - Miércoles 7:30 PM'
    },
    inbound: {
      origin: 'Durango',
      destination: 'MLE (La Encantada)',
      day: 'Miércoles',
      time: '5:00 AM',
      fullSchedule: 'Sale - Miércoles 5:00 AM'
    },
    totalSeats: 50
  },
  {
    id: 'camion_2_dgo',
    name: '2do Camión a Durango',
    destination: 'Durango',
    outbound: {
      origin: 'MLE (La Encantada)',
      destination: 'Durango',
      day: 'Jueves',
      time: '7:30 AM',
      fullSchedule: 'Sale - Jueves 7:30 AM'
    },
    inbound: {
      origin: 'Durango',
      destination: 'MLE (La Encantada)',
      day: 'Miércoles',
      time: '6:30 AM',
      fullSchedule: 'Sale - Miércoles 6:30 AM'
    },
    totalSeats: 50
  },
  {
    id: 'camion_3_cuu',
    name: 'Camión Chihuahua',
    destination: 'Chihuahua',
    outbound: {
      origin: 'MLE (La Encantada)',
      destination: 'Chihuahua / Durango',
      day: 'Miércoles',
      time: '7:00 PM',
      fullSchedule: 'Sale - Miércoles 7:00 PM'
    },
    inbound: {
      origin: 'Chihuahua / Durango',
      destination: 'MLE (La Encantada)',
      day: 'Miércoles',
      time: '3:00 AM',
      fullSchedule: 'Sale - Miércoles 3:00 AM'
    },
    totalSeats: 50
  },
  {
    id: 'camion_4_muz',
    name: 'Camión Múzquiz',
    destination: 'Múzquiz',
    outbound: {
      origin: 'MLE (La Encantada)',
      destination: 'Múzquiz',
      day: 'Jueves',
      time: '8:00 AM',
      fullSchedule: 'Sale - Jueves 8:00 AM'
    },
    inbound: {
      origin: 'Múzquiz',
      destination: 'MLE (La Encantada)',
      day: 'Miércoles',
      time: '2:00 PM',
      fullSchedule: 'Sale - Miércoles 2:00 PM'
    },
    totalSeats: 50
  },
  {
    id: 'camion_5_oca',
    name: 'Camión Ocampo',
    destination: 'Ocampo',
    outbound: {
      origin: 'MLE (La Encantada)',
      destination: 'Ocampo',
      day: 'Jueves',
      time: '7:00 AM',
      fullSchedule: 'Sale - Jueves 7:00 AM'
    },
    inbound: {
      origin: 'Ocampo',
      destination: 'MLE (La Encantada)',
      day: 'Miércoles',
      time: '11:00 AM',
      fullSchedule: 'Sale - Miércoles 11:00 AM'
    },
    totalSeats: 50
  },
  {
    id: 'camion_6_ros',
    name: 'Camión Rosita',
    destination: 'Nueva Rosita',
    outbound: {
      origin: 'MLE (La Encantada)',
      destination: 'Nueva Rosita',
      day: 'Jueves',
      time: '8:00 AM',
      fullSchedule: 'Sale - Jueves 8:00 AM'
    },
    inbound: {
      origin: 'Nueva Rosita',
      destination: 'MLE (La Encantada)',
      day: 'Miércoles',
      time: '1:00 PM',
      fullSchedule: 'Sale - Miércoles 1:00 PM'
    },
    totalSeats: 50
  }
];

export interface EmployeeDirectoryItem {
  id: string;
  email: string;
  payroll_number: string;
  full_name: string;
  role: AppRole;
  unit: string;
  department: string;
  area: string;
  position: string;
  boss_id?: string;
  boss_name?: string;
  rotation: string;
  is_active: boolean;
}

export const DEPARTMENTS = [
  'Campamento',
  'Recursos Humanos',
  'Ingeniería y Planeación',
  'Mina',
  'Planta 1 y 2',
  'Finanzas',
  'Medioambiente',
  'Seguridad Industrial',
  'Excelencia Operativa',
  'Cadena de Suministros',
  'Relaciones Comunitarias',
  'Laboratorio',
  'Mantenimiento',
  'Proyectos',
  'Servicios Médicos',
  'Gerencia',
  'Seguridad Patrimonial (SEPMISA)'
];
