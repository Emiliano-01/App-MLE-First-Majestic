import React, { useState, useEffect, useMemo } from 'react';
import {
  UserPlus,
  UserCheck,
  UserX,
  Shield,
  Users,
  Search,
  Filter,
  Edit3,
  X,
  Briefcase,
  Building2,
  CheckCircle2,
  AlertCircle,
  Lock,
  Clock,
  Sparkles,
  Check,
  Calendar,
  Key,
  RotateCw,
  Info
} from 'lucide-react';
import { EmployeeDirectoryItem, DEPARTMENTS, AppRole } from '../types';
import { supabase } from '../supabase';

// Roles operativos mineros oficiales (Ciclo 14x7 de La Encantada)
const MINING_ROLES = [
  {
    id: 'A',
    label: 'Rol A',
    subtitle: 'Ciclo 14×7 (Turno A)',
    color: '#1d4ed8',
    bg: '#eff6ff',
    border: '#93c5fd',
    badgeBg: '#dbeafe',
    badgeColor: '#1d4ed8'
  },
  {
    id: 'B',
    label: 'Rol B',
    subtitle: 'Ciclo 14×7 (Turno B)',
    color: '#6d28d9',
    bg: '#faf5ff',
    border: '#c4b5fd',
    badgeBg: '#ede9fe',
    badgeColor: '#6d28d9'
  },
  {
    id: 'C',
    label: 'Rol C',
    subtitle: 'Ciclo 14×7 (Turno C)',
    color: '#15803d',
    bg: '#f0fdf4',
    border: '#86efac',
    badgeBg: '#dcfce7',
    badgeColor: '#15803d'
  },
  {
    id: 'FIJO',
    label: 'Fijo / Admin',
    subtitle: 'Lunes a Viernes (Sin 14×7)',
    color: '#334155',
    bg: '#f8fafc',
    border: '#cbd5e1',
    badgeBg: '#f1f5f9',
    badgeColor: '#334155'
  }
];

// Niveles de permisos de acceso en la plataforma
const SYSTEM_PERMISSIONS: { value: AppRole; label: string; desc: string }[] = [
  {
    value: 'colaborador',
    label: 'Colaborador / Operativo',
    desc: 'Solo solicita pases de salida personales y consulta su estatus y asignación de autobús.'
  },
  {
    value: 'supervisor',
    label: 'Supervisor de Área',
    desc: 'Autoriza pases de salida de su cuadrilla o departamento (Firma Nivel 1 en Buzón).'
  },
  {
    value: 'jefe_area',
    label: 'Jefe de Departamento',
    desc: 'Aprobación superior de solicitudes (Nivel 2) y monitoreo de cuadrillas del área.'
  },
  {
    value: 'superintendente',
    label: 'Superintendente General',
    desc: 'Aprobación ejecutiva y supervisión operativa general.'
  },
  {
    value: 'gerente',
    label: 'Gerente General',
    desc: 'Máxima autoridad operativa. Aprobación de superintendentes y auditoría integral.'
  },
  {
    value: 'rh',
    label: 'Recursos Humanos (RH)',
    desc: 'Control del Directorio Oficial de personal, altas, bajas y asignación de roles 14×7.'
  },
  {
    value: 'sepmisa',
    label: 'Seguridad Patrimonial (SEPMISA)',
    desc: 'Control de garita, escaneo QR de salidas/entradas y pase de lista de choferes.'
  }
];

interface AdminDirectorioProps {
  showToast: (msg: string) => void;
}

export const AdminDirectorio: React.FC<AdminDirectorioProps> = ({ showToast }) => {
  const [employees, setEmployees] = useState<EmployeeDirectoryItem[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);

  // Filtros de búsqueda
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('TODOS');

  // Estado para el modal de edición de puesto / departamento
  const [editingEmployee, setEditingEmployee] = useState<EmployeeDirectoryItem | null>(null);
  const [editForm, setEditForm] = useState({
    position: '',
    department: '',
    role: 'colaborador' as AppRole,
    area: '',
    rotation: 'A',
    bossName: ''
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Formulario de alta nueva
  const [form, setForm] = useState({
    name: '',
    email: '',
    payroll: '',
    role: 'colaborador' as AppRole,
    rotation: 'A',
    department: 'Mina',
    area: '',
    position: '',
    bossName: ''
  });

  const loadEmployees = async () => {
    try {
      const { data, error } = await supabase
        .from('employee_directory')
        .select('*')
        .order('full_name');

      if (!error && data) {
        setEmployees(data as EmployeeDirectoryItem[]);
      }
    } catch (err) {
      console.error('Error cargando directorio:', err);
    }
  };

  useEffect(() => {
    loadEmployees();
  }, []);

  // Filtrado de empleados en tiempo real
  const filteredEmployees = useMemo(() => {
    return employees.filter(emp => {
      // Filtro por departamento
      if (selectedDepartment !== 'TODOS' && emp.department !== selectedDepartment) {
        return false;
      }

      // Filtro por texto de búsqueda (nombre, nómina, correo, puesto)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = emp.full_name?.toLowerCase().includes(q);
        const matchesPayroll = emp.payroll_number?.toLowerCase().includes(q);
        const matchesEmail = emp.email?.toLowerCase().includes(q);
        const matchesPosition = emp.position?.toLowerCase().includes(q);
        const matchesDept = emp.department?.toLowerCase().includes(q);

        return matchesName || matchesPayroll || matchesEmail || matchesPosition || matchesDept;
      }

      return true;
    });
  }, [employees, selectedDepartment, searchQuery]);

  // Contadores por departamento
  const departmentCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    employees.forEach(emp => {
      counts[emp.department] = (counts[emp.department] || 0) + 1;
    });
    return counts;
  }, [employees]);

  // Alta de nuevo empleado
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.payroll) {
      showToast('Nombre, correo y nómina son obligatorios');
      return;
    }

    setLoading(true);
    try {
      // Resolver ID del jefe inmediato si existe en el directorio
      const matchedBoss = employees.find(
        emp => emp.full_name.trim().toLowerCase() === form.bossName.trim().toLowerCase()
      );

      const { error } = await supabase.from('employee_directory').insert({
        full_name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        payroll_number: form.payroll.trim(),
        role: form.role,
        rotation: form.rotation.trim().toUpperCase(),
        department: form.department,
        area: form.area.trim(),
        position: form.position.trim(),
        boss_name: form.bossName.trim(),
        boss_id: matchedBoss ? matchedBoss.id : null,
        is_active: true
      });

      if (error) {
        showToast('Error: ' + error.message);
      } else {
        showToast('✅ Empleado agregado al directorio oficial');
        setShowForm(false);
        setForm({
          name: '',
          email: '',
          payroll: '',
          role: 'colaborador',
          rotation: 'A',
          department: 'Mina',
          area: '',
          position: '',
          bossName: ''
        });
        loadEmployees();
      }
    } catch (err) {
      showToast('Error de conexión');
    } finally {
      setLoading(false);
    }
  };

  // Abrir modal de edición
  const openEditModal = (emp: EmployeeDirectoryItem) => {
    setEditingEmployee(emp);
    setEditForm({
      position: emp.position || '',
      department: emp.department || 'Mina',
      role: emp.role || 'colaborador',
      area: emp.area || '',
      rotation: emp.rotation || 'A',
      bossName: emp.boss_name || ''
    });
  };

  // Guardar cambios de puesto, departamento y rol (actualiza en employee_directory y en profiles)
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmployee) return;

    if (!editForm.position.trim()) {
      showToast('El puesto o cargo es obligatorio');
      return;
    }

    setSavingEdit(true);
    try {
      // Resolver ID del jefe inmediato si existe en el directorio
      const matchedBoss = employees.find(
        emp => emp.full_name.trim().toLowerCase() === editForm.bossName.trim().toLowerCase()
      );

      // 1. Actualizar en el Directorio Maestro (employee_directory)
      const { error: dirErr } = await supabase
        .from('employee_directory')
        .update({
          position: editForm.position.trim(),
          department: editForm.department,
          role: editForm.role,
          area: editForm.area.trim(),
          rotation: editForm.rotation.trim().toUpperCase(),
          boss_name: editForm.bossName.trim(),
          boss_id: matchedBoss ? matchedBoss.id : null
        })
        .eq('id', editingEmployee.id);

      if (dirErr) {
        showToast('Error al actualizar directorio: ' + dirErr.message);
        setSavingEdit(false);
        return;
      }

      // Buscar ID de perfil del jefe si ya tiene cuenta de usuario
      let bossProfileId: string | null = null;
      if (matchedBoss) {
        const { data: bProf } = await supabase
          .from('profiles')
          .select('id')
          .eq('email', matchedBoss.email.toLowerCase())
          .maybeSingle();
        if (bProf) bossProfileId = bProf.id;
      }

      // 2. Actualizar en la tabla de perfiles de usuario (profiles) para que el cambio aplique en el portal inmediatamente
      const { error: profErr } = await supabase
        .from('profiles')
        .update({
          position: editForm.position.trim(),
          department: editForm.department,
          role: editForm.role,
          area: editForm.area.trim(),
          rotation: editForm.rotation.trim().toUpperCase(),
          boss_name: editForm.bossName.trim(),
          ...(bossProfileId ? { boss_id: bossProfileId } : {})
        })
        .eq('email', editingEmployee.email);

      if (profErr) {
        console.warn('Nota: Perfil no vinculado en profiles aún o error leve:', profErr.message);
      }

      showToast(`✅ Puesto, rol operativo (14×7) y permisos actualizados para ${editingEmployee.full_name}`);
      setEditingEmployee(null);
      await loadEmployees();
    } catch (err: any) {
      showToast('Error de conexión al guardar cambios');
    } finally {
      setSavingEdit(false);
    }
  };

  // Activar o desactivar empleado
  const toggleStatus = async (emp: EmployeeDirectoryItem) => {
    try {
      const newStatus = !emp.is_active;
      await supabase
        .from('employee_directory')
        .update({ is_active: newStatus })
        .eq('id', emp.id);

      // También reflejar en profiles
      await supabase
        .from('profiles')
        .update({ is_active: newStatus })
        .eq('email', emp.email);

      showToast(newStatus ? 'Empleado activado' : 'Empleado desactivado');
      loadEmployees();
    } catch {
      showToast('Error al actualizar estado');
    }
  };

  return (
    <div>
      {/* Encabezado */}
      <div className="section-head" style={{ marginBottom: 18 }}>
        <div>
          <h2>Directorio Maestro de Personal</h2>
          <p>
            Gestión oficial de colaboradores, asignación de puestos, departamentos y permisos de acceso para Recursos Humanos.
          </p>
        </div>
        <button className="btn primary" onClick={() => setShowForm(!showForm)}>
          <UserPlus size={16} /> {showForm ? 'Cerrar formulario' : 'Registrar nuevo colaborador'}
        </button>
      </div>

      {/* Formulario de Alta de Nuevo Empleado */}
      {showForm && (
        <div className="card form-card" style={{ marginBottom: 24, border: '1px solid #bfdbfe', background: '#ffffff', borderRadius: 16, boxShadow: '0 4px 20px rgba(0,0,0,0.06)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, borderBottom: '1px solid #f1f5f9', paddingBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ background: '#eff6ff', padding: 8, borderRadius: 10, color: '#1d4ed8' }}>
                <UserPlus size={22} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
                  Alta de Nuevo Colaborador Oficial
                </h3>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  Registra al trabajador en el Directorio Maestro, define su rol operativo minero (14×7) y su nivel de acceso al portal.
                </div>
              </div>
            </div>
            <button className="btn ghost btn-sm" onClick={() => setShowForm(false)} style={{ padding: 6 }}>
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSave}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

              {/* BLOQUE 1: IDENTIFICACIÓN PERSONAL */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, borderBottom: '1px solid #e2e8f0', paddingBottom: 8 }}>
                  <Users size={16} color="#0284c7" />
                  <strong style={{ fontSize: 13.5, color: '#0f172a' }}>1. Datos Personales y de Identificación</strong>
                </div>
                <div className="form-grid">
                  <div className="field span-6">
                    <label style={{ fontWeight: 700 }}>Nombre completo *</label>
                    <input
                      className="input"
                      required
                      placeholder="Nombre(s) y Apellidos completos"
                      value={form.name}
                      onChange={e => setForm({ ...form, name: e.target.value })}
                    />
                  </div>

                  <div className="field span-6">
                    <label style={{ fontWeight: 700 }}>Correo corporativo *</label>
                    <input
                      className="input"
                      type="email"
                      required
                      placeholder="ejemplo@firstmajestic.com"
                      value={form.email}
                      onChange={e => setForm({ ...form, email: e.target.value })}
                    />
                  </div>

                  <div className="field span-6">
                    <label style={{ fontWeight: 700 }}>Número de nómina *</label>
                    <input
                      className="input"
                      required
                      placeholder="Ej: 10540 o EMP015"
                      value={form.payroll}
                      onChange={e => setForm({ ...form, payroll: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* BLOQUE 2: ESTRUCTURA ORGANIZACIONAL */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, borderBottom: '1px solid #e2e8f0', paddingBottom: 8 }}>
                  <Building2 size={16} color="#0369a1" />
                  <strong style={{ fontSize: 13.5, color: '#0f172a' }}>2. Puesto y Estructura Organizacional</strong>
                </div>
                <div className="form-grid">
                  <div className="field span-6">
                    <label style={{ fontWeight: 700 }}>Puesto / Cargo Oficial *</label>
                    <input
                      className="input"
                      required
                      placeholder="Ej: Operador Scoop, Perforista jumbo, Analista..."
                      value={form.position}
                      onChange={e => setForm({ ...form, position: e.target.value })}
                    />
                  </div>

                  <div className="field span-6">
                    <label style={{ fontWeight: 700 }}>Departamento *</label>
                    <select
                      className="select"
                      value={form.department}
                      onChange={e => setForm({ ...form, department: e.target.value })}
                      style={{ fontWeight: 600 }}
                    >
                      {DEPARTMENTS.map(d => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>

                  <div className="field span-6">
                    <label style={{ fontWeight: 700 }}>Área específica de trabajo</label>
                    <input
                      className="input"
                      placeholder="Ej: Interior mina Nivel 1800, Taller diésel, Almacén..."
                      value={form.area}
                      onChange={e => setForm({ ...form, area: e.target.value })}
                    />
                  </div>

                  <div className="field span-6">
                    <label style={{ fontWeight: 700 }}>Jefe Inmediato Directo</label>
                    <input
                      className="input"
                      placeholder="Nombre de su supervisor o superior que autoriza pases"
                      value={form.bossName}
                      onChange={e => setForm({ ...form, bossName: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* BLOQUE 3: ROL OPERATIVO MINERO (CICLO 14x7) */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, borderBottom: '1px solid #e2e8f0', paddingBottom: 8 }}>
                  <Clock size={16} color="#7c3aed" />
                  <div>
                    <strong style={{ fontSize: 13.5, color: '#0f172a' }}>3. Rol Operativo Minero (Ciclo 14×7)</strong>
                    <span style={{ fontSize: 11.5, color: '#64748b', marginLeft: 8 }}>
                      Establece el turno laboral de 2 semanas de trabajo y 1 semana de descanso.
                    </span>
                  </div>
                </div>

                {/* Botones de selección de Rol Minero */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, marginBottom: 10 }}>
                  {MINING_ROLES.map(r => {
                    const isSelected = (form.rotation || 'A').toUpperCase() === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setForm({ ...form, rotation: r.id })}
                        style={{
                          border: isSelected ? `2px solid ${r.color}` : '1px solid #cbd5e1',
                          background: isSelected ? r.bg : '#ffffff',
                          borderRadius: 10,
                          padding: '10px 12px',
                          cursor: 'pointer',
                          textAlign: 'left',
                          transition: 'all 0.15s ease',
                          boxShadow: isSelected ? `0 2px 8px ${r.color}25` : 'none',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 3
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontWeight: 800, fontSize: 14, color: isSelected ? r.color : '#1e293b' }}>
                            {r.label}
                          </span>
                          {isSelected && (
                            <span style={{ background: r.color, color: '#fff', borderRadius: '50%', width: 16, height: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 900 }}>
                              ✓
                            </span>
                          )}
                        </div>
                        <span style={{ fontSize: 11, color: isSelected ? r.color : '#64748b', fontWeight: 600 }}>
                          {r.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div style={{ background: '#f0f9ff', border: '1px dashed #7dd3fc', borderRadius: 8, padding: '8px 12px', fontSize: 11.5, color: '#0369a1', lineHeight: 1.4 }}>
                  🔒 <strong>Regla de RH:</strong> Este rol queda fijado oficialmente y el trabajador <strong>no podrá modificarlo</strong> en su pase de salida. Si toma vacaciones (+1 semana extra), su rol contractual sigue siendo el mismo y Campamento lo asignará al autobús del convoy que regrese en su fecha real.
                </div>
              </div>

              {/* BLOQUE 4: NIVEL DE PERMISOS EN EL PORTAL */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, borderBottom: '1px solid #e2e8f0', paddingBottom: 8 }}>
                  <Shield size={16} color="#059669" />
                  <strong style={{ fontSize: 13.5, color: '#0f172a' }}>4. Nivel de Permisos en el Portal Web</strong>
                </div>

                <div className="field">
                  <label style={{ fontWeight: 700 }}>Nivel de Acceso y Funciones *</label>
                  <select
                    className="select"
                    value={form.role}
                    onChange={e => setForm({ ...form, role: e.target.value as AppRole })}
                    style={{ fontWeight: 600, fontSize: 13.5 }}
                  >
                    {SYSTEM_PERMISSIONS.map(p => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ marginTop: 8, fontSize: 12, color: '#475569', background: '#ffffff', border: '1px solid #e2e8f0', padding: '8px 12px', borderRadius: 8 }}>
                  <strong>Alcance: </strong> {SYSTEM_PERMISSIONS.find(p => p.value === form.role)?.desc}
                </div>
              </div>

            </div>

            <div className="form-actions" style={{ marginTop: 22, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button className="btn ghost" type="button" onClick={() => setShowForm(false)}>Cancelar</button>
              <button className="btn primary" type="submit" disabled={loading} style={{ gap: 6, fontWeight: 700 }}>
                <UserCheck size={16} />
                {loading ? 'Guardando colaborador...' : 'Guardar y Dar de Alta'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Barra de Búsqueda y Filtro de Departamento */}
      <div className="card pad" style={{ marginBottom: 18, background: '#fff' }}>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Campo de búsqueda de texto */}
          <div style={{ flex: 1, minWidth: 260, position: 'relative' }}>
            <Search size={18} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
            <input
              className="input"
              style={{ paddingLeft: 38 }}
              placeholder="Buscar por nómina, nombre, puesto o correo..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'none', cursor: 'pointer', color: 'var(--muted)' }}
              >
                <X size={16} />
              </button>
            )}
          </div>

          {/* Filtro por Departamento */}
          <div style={{ minWidth: 240, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Building2 size={18} style={{ color: 'var(--muted)' }} />
            <select
              className="select"
              value={selectedDepartment}
              onChange={e => setSelectedDepartment(e.target.value)}
              style={{ fontWeight: 600 }}
            >
              <option value="TODOS">Todos los departamentos ({employees.length})</option>
              {DEPARTMENTS.map(d => (
                <option key={d} value={d}>
                  {d} {departmentCounts[d] ? `(${departmentCounts[d]})` : '(0)'}
                </option>
              ))}
            </select>
          </div>

          {/* Contador de resultados */}
          <div style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 600 }}>
            Mostrando {filteredEmployees.length} de {employees.length} colaboradores
          </div>
        </div>
      </div>

      {/* Tabla de Empleados */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {filteredEmployees.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
            <Users size={40} style={{ opacity: 0.5, margin: '0 auto 12px' }} />
            <p style={{ margin: 0, fontWeight: 600 }}>No se encontraron colaboradores con los filtros seleccionados.</p>
            <p style={{ fontSize: 13, marginTop: 4 }}>Intenta cambiar el término de búsqueda o seleccionar otro departamento.</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table">
              <thead>
                <tr>
                  <th>Nombre y Correo</th>
                  <th>Nómina</th>
                  <th>Departamento y Puesto</th>
                  <th>Rol Minero (14×7)</th>
                  <th>Permisos Portal</th>
                  <th>Jefe Inmediato</th>
                  <th>Estado</th>
                  <th style={{ textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map(emp => {
                  const rot = (emp.rotation || 'A').toUpperCase();
                  const roleCfg = MINING_ROLES.find(r => r.id === rot) || MINING_ROLES[0];
                  return (
                    <tr key={emp.id}>
                      <td>
                        <strong>{emp.full_name}</strong>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{emp.email}</div>
                      </td>
                      <td>
                        <span style={{ fontFamily: 'monospace', fontWeight: 800, background: '#f1f5f9', padding: '3px 8px', borderRadius: 6 }}>
                          {emp.payroll_number}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--navy-950)' }}>{emp.department}</div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{emp.position || 'Sin puesto asignado'}</div>
                      </td>
                      <td>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '3px 8px',
                            borderRadius: 6,
                            fontSize: 11.5,
                            fontWeight: 800,
                            background: roleCfg.badgeBg,
                            color: roleCfg.badgeColor,
                            border: `1px solid ${roleCfg.border}`
                          }}
                        >
                          {rot === 'FIJO' ? '🏢 Fijo / Admin' : `Rol ${rot}`}
                        </span>
                      </td>
                      <td>
                        <span className="badge" style={{ textTransform: 'capitalize', fontWeight: 700 }}>
                          {emp.role.replace('_', ' ')}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: 13 }}>{emp.boss_name || '—'}</span>
                      </td>
                      <td>
                        <span className={`status ${emp.is_active ? 'aprobado' : 'rechazado'}`}>
                          {emp.is_active ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button
                            className="btn primary btn-sm"
                            style={{ gap: 6, fontSize: 12, padding: '6px 12px' }}
                            onClick={() => openEditModal(emp)}
                            title="Cambiar puesto, departamento, rol de mina o permisos de este colaborador"
                          >
                            <Edit3 size={14} /> Modificar rol / puesto
                          </button>
                          <button
                            className="btn ghost btn-sm"
                            style={{ fontSize: 12, padding: '6px 10px' }}
                            onClick={() => toggleStatus(emp)}
                            title={emp.is_active ? 'Desactivar acceso al portal' : 'Activar acceso'}
                          >
                            {emp.is_active ? 'Desactivar' : 'Activar'}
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

      {/* MODAL DE CAMBIO DE PUESTO / DEPARTAMENTO / ROL OPERATIVO / PERMISOS */}
      {editingEmployee && (
        <div className="modal-backdrop" onClick={() => setEditingEmployee(null)}>
          <div
            className="modal-card"
            style={{ maxWidth: 740, width: '100%', margin: '20px auto', maxHeight: '92vh', overflowY: 'auto' }}
            onClick={e => e.stopPropagation()}
          >
            {/* Header del Modal */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, borderBottom: '1px solid #e2e8f0', paddingBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ background: '#e0f2fe', padding: 10, borderRadius: 12, color: '#0369a1', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Briefcase size={24} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 19, color: 'var(--navy-950)', fontWeight: 800 }}>
                    Modificar Puesto, Rol Operativo y Permisos
                  </h3>
                  <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong style={{ color: '#0f172a' }}>{editingEmployee.full_name}</strong>
                    <span>·</span>
                    <span>Nómina: <strong style={{ color: '#0f172a' }}>{editingEmployee.payroll_number}</strong></span>
                    <span>·</span>
                    <span>{editingEmployee.email}</span>
                  </div>
                </div>
              </div>
              <button
                className="btn ghost btn-sm"
                onClick={() => setEditingEmployee(null)}
                style={{ padding: 6, borderRadius: 8 }}
                title="Cerrar modal"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit}>
              {/* Alerta de sincronización en tiempo real */}
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '12px 14px', marginBottom: 20, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <CheckCircle2 size={18} color="#15803d" style={{ flexShrink: 0, marginTop: 2 }} />
                <div style={{ fontSize: 12.5, color: '#166534', lineHeight: 1.45 }}>
                  <strong>Actualización oficial en tiempo real:</strong> Los cambios se guardan de inmediato en la base de datos y en el perfil del colaborador. Las nuevas vistas, permisos y rol asignado se reflejarán automáticamente en su portal.
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

                {/* SECCIÓN 1: PUESTO Y ESTRUCTURA ORGANIZACIONAL */}
                <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, borderBottom: '1px solid #f1f5f9', paddingBottom: 8 }}>
                    <Building2 size={18} color="#0369a1" />
                    <div>
                      <h4 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: '#0f172a' }}>
                        1. Puesto y Estructura Organizacional
                      </h4>
                      <p style={{ margin: 0, fontSize: 11.5, color: '#64748b' }}>
                        Cargo oficial en mina y línea de reporte para autorizaciones.
                      </p>
                    </div>
                  </div>

                  <div className="form-grid">
                    <div className="field span-6">
                      <label style={{ fontWeight: 700 }}>Puesto / Cargo Oficial *</label>
                      <input
                        className="input"
                        required
                        placeholder="Ej: Operador Scoop, Perforista jumbo, Analista..."
                        value={editForm.position}
                        onChange={e => setEditForm({ ...editForm, position: e.target.value })}
                      />
                    </div>

                    <div className="field span-6">
                      <label style={{ fontWeight: 700 }}>Departamento *</label>
                      <select
                        className="select"
                        value={editForm.department}
                        onChange={e => setEditForm({ ...editForm, department: e.target.value })}
                        style={{ fontWeight: 600 }}
                      >
                        {DEPARTMENTS.map(d => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>

                    <div className="field span-6">
                      <label style={{ fontWeight: 700 }}>Área Específica de Trabajo</label>
                      <input
                        className="input"
                        placeholder="Ej: Interior Mina Nivel 1800, Taller diésel, Caseta..."
                        value={editForm.area}
                        onChange={e => setEditForm({ ...editForm, area: e.target.value })}
                      />
                    </div>

                    <div className="field span-6">
                      <label style={{ fontWeight: 700 }}>Jefe Inmediato Directo</label>
                      <input
                        className="input"
                        placeholder="Nombre del superior que le autoriza pases de salida"
                        value={editForm.bossName}
                        onChange={e => setEditForm({ ...editForm, bossName: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                {/* SECCIÓN 2: ROL OPERATIVO MINERO (CICLO 14x7) */}
                <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, borderBottom: '1px solid #f1f5f9', paddingBottom: 8 }}>
                    <Clock size={18} color="#7c3aed" />
                    <div>
                      <h4 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: '#0f172a' }}>
                        2. Rol Operativo Minero (Ciclo de Turno 14×7)
                      </h4>
                      <p style={{ margin: 0, fontSize: 11.5, color: '#64748b' }}>
                        Selecciona el rol oficial del colaborador (determina 2 semanas de trabajo y 1 semana de descanso).
                      </p>
                    </div>
                  </div>

                  {/* Selector interactivo de Roles */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, marginBottom: 12 }}>
                    {MINING_ROLES.map(r => {
                      const isSelected = (editForm.rotation || 'A').toUpperCase() === r.id;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setEditForm({ ...editForm, rotation: r.id })}
                          style={{
                            border: isSelected ? `2px solid ${r.color}` : '1px solid #cbd5e1',
                            background: isSelected ? r.bg : '#ffffff',
                            borderRadius: 10,
                            padding: '12px 14px',
                            cursor: 'pointer',
                            textAlign: 'left',
                            transition: 'all 0.15s ease',
                            boxShadow: isSelected ? `0 2px 10px ${r.color}30` : 'none',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 4
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontWeight: 800, fontSize: 15, color: isSelected ? r.color : '#1e293b' }}>
                              {r.label}
                            </span>
                            {isSelected && (
                              <span style={{ background: r.color, color: '#fff', borderRadius: '50%', width: 18, height: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 900 }}>
                                ✓
                              </span>
                            )}
                          </div>
                          <span style={{ fontSize: 11, color: isSelected ? r.color : '#64748b', fontWeight: 600 }}>
                            {r.subtitle}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Tarjeta explicativa sobre el Rol y las Vacaciones */}
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '12px 14px', fontSize: 12, color: '#475569', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, color: '#0f172a' }}>
                      <Lock size={14} color="#2563eb" />
                      Rol oficial blindado en el Pase de Salida
                    </div>
                    <div>
                      Al quedar asignado este rol por RH, el trabajador <strong>no podrá modificarlo</strong> al solicitar su pase de salida en el portal.
                    </div>
                    <div style={{ marginTop: 2, color: '#475569', fontSize: 11.5, lineHeight: 1.4, display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                      <RotateCw size={13} style={{ color: '#0c2474', flexShrink: 0, marginTop: 2 }} />
                      <span><strong>Cambios futuros de cuadrilla por RH:</strong> Recursos Humanos puede reasignar libremente el rol de cualquier trabajador en cualquier momento desde este mismo modal (por ejemplo, transferirlo permanentemente de <strong>Rol A</strong> a <strong>Rol B</strong> o <strong>C</strong>). El cambio surtirá efecto inmediato en su perfil.</span>
                    </div>
                    <div style={{ marginTop: 4, background: '#f0f9ff', border: '1px dashed #7dd3fc', padding: '8px 10px', borderRadius: 6, color: '#0369a1', lineHeight: 1.45, display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                      <Calendar size={13} style={{ color: '#0284c7', flexShrink: 0, marginTop: 2 }} />
                      <span><strong>Escenario de Vacaciones (+7 o +14 días):</strong> Si el colaborador es <strong>Rol A</strong> y solicita 1 semana extra de vacaciones, su rol oficial <strong>se mantiene como Rol A</strong>. En el sistema de camiones de Campamento, automáticamente aparecerá programado en el autobús del rol que reingrese en su fecha real de regreso (con Rol B o C). No es necesario alterar su rol contractual para cubrir periodos vacacionales.</span>
                    </div>
                  </div>
                </div>

                {/* SECCIÓN 3: NIVEL DE PERMISOS EN EL PORTAL */}
                <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, borderBottom: '1px solid #f1f5f9', paddingBottom: 8 }}>
                    <Shield size={18} color="#059669" />
                    <div>
                      <h4 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: '#0f172a' }}>
                        3. Nivel de Permisos en el Portal Web
                      </h4>
                      <p style={{ margin: 0, fontSize: 11.5, color: '#64748b' }}>
                        Acceso a módulos, buzón de autorizaciones y herramientas de la aplicación.
                      </p>
                    </div>
                  </div>

                  <div className="field">
                    <label style={{ fontWeight: 700 }}>Nivel de Acceso y Funciones *</label>
                    <select
                      className="select"
                      value={editForm.role}
                      onChange={e => setEditForm({ ...editForm, role: e.target.value as AppRole })}
                      style={{ fontWeight: 600, fontSize: 13.5, padding: '10px 12px' }}
                    >
                      {SYSTEM_PERMISSIONS.map(p => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Feedback dinámico según rol seleccionado y departamento */}
                  <div style={{ marginTop: 10, background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 8, padding: '10px 14px', fontSize: 12, color: '#334155', lineHeight: 1.4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 3 }}>
                      <Key size={14} color="#64748b" /> Alcance de este permiso:
                    </div>
                    <div>
                      {SYSTEM_PERMISSIONS.find(p => p.value === editForm.role)?.desc}
                    </div>

                    {editForm.department === 'Campamento' && ['supervisor', 'jefe_area', 'superintendente', 'gerente'].includes(editForm.role) && (
                      <div style={{ marginTop: 6, color: '#15803d', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6, background: '#dcfce7', padding: '6px 10px', borderRadius: 6 }}>
                        <CheckCircle2 size={13} style={{ flexShrink: 0 }} /> Habilitado: Tendrá acceso completo a la Logística de Autobuses MLE y Despacho de Campamento.
                      </div>
                    )}
                    {editForm.role === 'supervisor' && (
                      <div style={{ marginTop: 6, color: '#0369a1', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, background: '#e0f2fe', padding: '6px 10px', borderRadius: 6 }}>
                        <CheckCircle2 size={13} style={{ flexShrink: 0 }} /> Habilitado: Autorizará en 1er nivel los pases de salida de colaboradores de su área.
                      </div>
                    )}
                    {editForm.role === 'rh' && (
                      <div style={{ marginTop: 6, color: '#563098', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, background: '#efe7ff', padding: '6px 10px', borderRadius: 6 }}>
                        <CheckCircle2 size={13} style={{ flexShrink: 0 }} /> Habilitado: Control total del Directorio de Personal, registro de empleados y asignación de roles.
                      </div>
                    )}
                    {editForm.role === 'sepmisa' && (
                      <div style={{ marginTop: 6, color: '#b45309', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, background: '#fef3c7', padding: '6px 10px', borderRadius: 6 }}>
                        <CheckCircle2 size={13} style={{ flexShrink: 0 }} /> Habilitado: Escáner QR de garita para registrar abordajes y salidas de camiones oficiales.
                      </div>
                    )}
                  </div>
                </div>

              </div>

              {/* Botones de Acción */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 22, borderTop: '1px solid #e2e8f0', paddingTop: 16 }}>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setEditingEmployee(null)}
                  disabled={savingEdit}
                  style={{ fontWeight: 600 }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn primary"
                  disabled={savingEdit}
                  style={{ gap: 8, fontWeight: 700, padding: '10px 20px' }}
                >
                  <CheckCircle2 size={16} />
                  {savingEdit ? 'Guardando cambios...' : 'Guardar y Actualizar Permisos'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
