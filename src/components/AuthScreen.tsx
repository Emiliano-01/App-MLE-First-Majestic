import React, { useState } from 'react';
import {
  LogIn,
  UserPlus,
  Lock,
  Mail,
  Hash,
  User,
  Eye,
  EyeOff,
  KeyRound,
  Sparkles,
  ShieldCheck,
  UserCheck,
  Briefcase,
  Building2,
  Bus,
  Wrench,
  Search,
  LucideIcon
} from 'lucide-react';
import { supabase } from '../supabase';
import { UserProfile } from '../types';
import { PrivacyNoticeModal } from './PrivacyNoticeModal';

interface AuthScreenProps {
  onLoginSuccess: (profile: UserProfile) => void;
  showToast: (msg: string) => void;
}

type AuthMode = 'login' | 'register' | 'recovery';

interface DemoRole {
  title: string;
  shortTitle: string;
  roleHint: string;
  email: string;
  icon: LucideIcon;
}

const DEMO_ROLES: DemoRole[] = [
  {
    title: 'Colaborador (Mina)',
    shortTitle: 'Colaborador',
    roleHint: 'Mina · Solicitudes',
    email: 'colaborador.mina@firstmajestic.com',
    icon: User
  },
  {
    title: 'Jefe Inmediato',
    shortTitle: 'Jefe Inmediato',
    roleHint: 'Supervisor Mina · Paso 1',
    email: 'sup.mina@firstmajestic.com',
    icon: UserCheck
  },
  {
    title: 'Supervisor Seguridad Ind.',
    shortTitle: 'Sup. Seguridad',
    roleHint: 'Seguridad · Autoriza Colaboradores & Vo.Bo. Paso 2',
    email: 'sup.seguridad@firstmajestic.com',
    icon: ShieldCheck
  },
  {
    title: 'Jefe Seguridad Industrial',
    shortTitle: 'Jefe Seguridad',
    roleHint: 'Seguridad · Autoriza Supervisores & Vo.Bo. Paso 2',
    email: 'jefe.seguridad@firstmajestic.com',
    icon: Briefcase
  },
  {
    title: 'Inspector Seguridad (Colab.)',
    shortTitle: 'Inspector Seg.',
    roleHint: 'Seguridad · Solicita Pase a su Supervisor',
    email: 'colaborador.seguridad@firstmajestic.com',
    icon: Search
  },
  {
    title: 'Recursos Humanos',
    shortTitle: 'RH',
    roleHint: 'Paso 3 · Validación y Directorio',
    email: 'jefe.rh@firstmajestic.com',
    icon: Building2
  },
  {
    title: 'Campamento',
    shortTitle: 'Campamento',
    roleHint: 'Logística de Camiones y Cuadrillas',
    email: 'sup.campamento@firstmajestic.com',
    icon: Bus
  },
  {
    title: 'Técnico Mantenimiento',
    shortTitle: 'Mantenimiento',
    roleHint: 'Cuadrilla Campamento',
    email: 'tecnico.campamento@firstmajestic.com',
    icon: Wrench
  },
  {
    title: 'Garita SEPMISA',
    shortTitle: 'SEPMISA',
    roleHint: 'Escáner QR de Abordaje',
    email: 'sepmisa@firstmajestic.com',
    icon: ShieldCheck
  }
];

export const AuthScreen: React.FC<AuthScreenProps> = ({ onLoginSuccess, showToast }) => {
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [loading, setLoading] = useState(false);

  // Login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Register extra form state
  const [payroll, setPayroll] = useState('');
  const [fullName, setFullName] = useState('');

  // Password Recovery state
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryPayroll, setRecoveryPayroll] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Modal de Aviso de Privacidad y consentimiento
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);

  const selectDemoRole = (roleEmail: string) => {
    setEmail(roleEmail);
    setPassword('Mina1234!');
    showToast(`Credenciales cargadas para ${roleEmail.split('@')[0]}`);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      showToast('Ingresa tu correo y contraseña');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: password
      });

      if (error) {
        showToast('Error: ' + error.message);
        return;
      }

      if (data?.user) {
        const { data: prof, error: profErr } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single();

        if (profErr || !prof) {
          showToast('Sesión iniciada, pero no se encontró perfil asociado');
          return;
        }

        if (!prof.is_active) {
          showToast('Cuenta inactiva o datos no coincidentes con RRHH. Contacta a Recursos Humanos.');
          await supabase.auth.signOut();
          return;
        }

        showToast(`Bienvenido, ${prof.full_name}`);
        onLoginSuccess(prof as UserProfile);
      }
    } catch (err: any) {
      showToast('Error de conexión');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !payroll || !fullName || !password) {
      showToast('Completa todos los campos obligatorios');
      return;
    }

    if (!privacyAccepted) {
      showToast('⚠️ Debes aceptar el Aviso de Privacidad para crear tu cuenta institucional.');
      return;
    }

    if (password.length < 6) {
      showToast('La contraseña debe tener al menos 6 caracteres');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password: password,
        options: {
          data: {
            full_name: fullName.trim(),
            payroll_number: payroll.trim()
          }
        }
      });

      if (error) {
        showToast('Error al registrar: ' + error.message);
        return;
      }

      showToast('✅ Cuenta creada exitosamente. Ya puedes iniciar sesión.');
      setAuthMode('login');
      setPassword('');
    } catch (err: any) {
      showToast('Error de conexión');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryEmail || !recoveryPayroll || !newPassword || !confirmPassword) {
      showToast('Completa todos los campos para restablecer tu contraseña');
      return;
    }

    if (newPassword.length < 6) {
      showToast('La nueva contraseña debe tener al menos 6 caracteres');
      return;
    }

    if (newPassword !== confirmPassword) {
      showToast('Las contraseñas no coinciden. Verifica de nuevo.');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('reset_user_password', {
        p_email: recoveryEmail.trim(),
        p_payroll: recoveryPayroll.trim(),
        p_new_password: newPassword
      });

      if (!error && data) {
        if (data.success) {
          showToast('✅ ¡Contraseña cambiada exitosamente! Ya puedes entrar.');
          setEmail(recoveryEmail);
          setAuthMode('login');
          setNewPassword('');
          setConfirmPassword('');
          return;
        } else {
          showToast(data.message || 'Error al validar datos');
          return;
        }
      }

      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(recoveryEmail.trim(), {
        redirectTo: window.location.origin
      });

      if (resetErr) {
        showToast('Error: ' + resetErr.message);
      } else {
        showToast('📩 Se envió un enlace de restablecimiento a tu correo.');
        setAuthMode('login');
      }
    } catch (err: any) {
      showToast('Error al procesar la solicitud');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="auth">
      {/* Panel Visual Izquierdo - Oficial First Majestic */}
      <div
        className="auth-visual"
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(3, 10, 42, 0.45) 0%, rgba(3, 10, 42, 0.08) 35%, rgba(3, 10, 42, 0.6) 100%), url('${import.meta.env.BASE_URL}auth-bg.png')`,
        }}
      >
        <div className="brand">
          <img className="brand-logo" src={`${import.meta.env.BASE_URL}logo-official.png`} alt="First Majestic" />
          <div className="brand-name">
            <strong>MINERA LA ENCANTADA</strong>
            <span>SISTEMA INTEGRAL DE OPERACIONES</span>
          </div>
        </div>

        {/* El centro se mantiene libre para que el arte y logotipo oficial de First Majestic luzcan nítidos */}
        <div style={{ flex: 1 }} />

        <div className="auth-visual-footer">
          <div className="auth-confidential-tag">SISTEMA INTERNO CORPORATIVO</div>
          <p>© First Majestic Silver Corp. · Unidad Minera La Encantada</p>
          <span>Acceso exclusivo para colaboradores y personal autorizado</span>
        </div>
      </div>

      {/* Panel Formulario Derecho */}
      <div className="auth-form-wrap">
        <div className="auth-card">
          {/* MODO INICIAR SESIÓN */}
          {authMode === 'login' && (
            <>
              <div className="auth-card-header">
                <img className="auth-logo" src={`${import.meta.env.BASE_URL}logo-official.png`} alt="First Majestic Silver Corp" />
                <h2>Iniciar Sesión</h2>
                <p>Ingresa tus credenciales institucionales para acceder al portal.</p>
              </div>

              <form className="form" onSubmit={handleLogin}>
                <div className="field">
                  <label>Correo corporativo</label>
                  <div className="input-with-icon">
                    <Mail className="input-icon" size={17} />
                    <input
                      className="input has-icon"
                      type="email"
                      required
                      placeholder="nombre@firstmajestic.com"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                    />
                  </div>
                </div>

                <div className="field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label>Contraseña</label>
                    <button
                      type="button"
                      className="btn-link"
                      style={{ fontSize: 12, fontWeight: 600 }}
                      onClick={() => {
                        setRecoveryEmail(email);
                        setAuthMode('recovery');
                      }}
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                  <div className="input-with-icon">
                    <Lock className="input-icon" size={17} />
                    <input
                      className="input has-icon has-toggle"
                      type={showPassword ? 'text' : 'password'}
                      required
                      placeholder="••••••••"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="password-toggle-btn"
                      onClick={() => setShowPassword(!showPassword)}
                      title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    >
                      {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>

                <button className="btn auth-submit-btn" type="submit" disabled={loading}>
                  <LogIn size={17} /> {loading ? 'Accediendo...' : 'Iniciar Sesión'}
                </button>
              </form>

              <div className="auth-toggle">
                <span>¿No tienes cuenta?</span>
                <button className="btn-link" type="button" onClick={() => setAuthMode('register')}>
                  Regístrate aquí
                </button>
              </div>

              {/* Selector de Acceso Rápido para Demostración */}
              <div className="auth-demo-section">
                <div className="auth-demo-top">
                  <div className="auth-demo-title">
                    <Sparkles size={13} style={{ color: '#0b2559' }} />
                    <span>Acceso rápido de evaluación</span>
                  </div>
                  <span className="auth-demo-badge">1-Clic</span>
                </div>

                <select
                  className="auth-demo-select"
                  value={DEMO_ROLES.find(r => r.email === email)?.email || ''}
                  onChange={(e) => {
                    if (e.target.value) selectDemoRole(e.target.value);
                  }}
                >
                  <option value="">Selecciona un rol para autocompletar...</option>
                  {DEMO_ROLES.map(r => (
                    <option key={r.email} value={r.email}>
                      {r.title} — {r.roleHint}
                    </option>
                  ))}
                </select>

                <div className="auth-demo-chips">
                  {DEMO_ROLES.map(r => {
                    const isSelected = email === r.email;
                    const Icon = r.icon;
                    return (
                      <button
                        key={r.email}
                        type="button"
                        className={`auth-demo-chip ${isSelected ? 'active' : ''}`}
                        onClick={() => selectDemoRole(r.email)}
                        title={`${r.title} (${r.roleHint})`}
                      >
                        <Icon size={13} style={{ flexShrink: 0 }} />
                        <span>{r.shortTitle}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pie con Aviso de Privacidad LFPDPPP */}
              <div
                style={{
                  textAlign: 'center',
                  marginTop: 22,
                  paddingTop: 14,
                  borderTop: '1px solid #e2e8f0',
                  fontSize: 11.5,
                  color: '#64748b'
                }}
              >
                <ShieldCheck size={14} style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: 4, color: '#0b2559' }} />
                <span>Datos protegidos conforme a la LFPDPPP. </span>
                <button
                  type="button"
                  className="btn-link"
                  style={{ fontSize: 11.5, fontWeight: 700, color: '#0b2559', textDecoration: 'underline' }}
                  onClick={() => setShowPrivacyModal(true)}
                >
                  Ver Aviso de Privacidad
                </button>
              </div>
            </>
          )}

          {/* MODO REGISTRO */}
          {authMode === 'register' && (
            <>
              <div className="auth-card-header">
                <img className="auth-logo" src={`${import.meta.env.BASE_URL}logo-official.png`} alt="First Majestic Silver Corp" />
                <h2>Crear Cuenta</h2>
                <p>Ingresa tu correo y número de nómina validados por Recursos Humanos.</p>
              </div>

              <form className="form" onSubmit={handleRegister}>
                <div className="field">
                  <label>Correo corporativo</label>
                  <div className="input-with-icon">
                    <Mail className="input-icon" size={17} />
                    <input
                      className="input has-icon"
                      type="email"
                      required
                      placeholder="nombre@firstmajestic.com"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                    />
                  </div>
                </div>

                <div className="field">
                  <label>Número de nómina</label>
                  <div className="input-with-icon">
                    <Hash className="input-icon" size={17} />
                    <input
                      className="input has-icon"
                      required
                      placeholder="Ej: 10540"
                      value={payroll}
                      onChange={e => setPayroll(e.target.value)}
                    />
                  </div>
                </div>

                <div className="field">
                  <label>Nombre completo</label>
                  <div className="input-with-icon">
                    <User className="input-icon" size={17} />
                    <input
                      className="input has-icon"
                      required
                      placeholder="Nombre y apellidos"
                      value={fullName}
                      onChange={e => setFullName(e.target.value)}
                    />
                  </div>
                </div>

                <div className="field">
                  <label>Contraseña</label>
                  <div className="input-with-icon">
                    <Lock className="input-icon" size={17} />
                    <input
                      className="input has-icon has-toggle"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      placeholder="Mínimo 6 caracteres"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="password-toggle-btn"
                      onClick={() => setShowPassword(!showPassword)}
                      title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    >
                      {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>

                {/* Checkbox obligatorio de Aviso de Privacidad */}
                <div
                  style={{
                    background: '#f8fafc',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    margin: '6px 0 14px 0'
                  }}
                >
                  <input
                    type="checkbox"
                    id="privacyConsent"
                    required
                    checked={privacyAccepted}
                    onChange={(e) => setPrivacyAccepted(e.target.checked)}
                    style={{ marginTop: 2, cursor: 'pointer', width: 16, height: 16 }}
                  />
                  <label htmlFor="privacyConsent" style={{ fontSize: 12, color: '#334155', cursor: 'pointer', lineHeight: 1.45, margin: 0 }}>
                    He leído y acepto el{' '}
                    <button
                      type="button"
                      className="btn-link"
                      style={{ fontSize: 12, fontWeight: 700, color: '#0b2559', textDecoration: 'underline', padding: 0 }}
                      onClick={() => setShowPrivacyModal(true)}
                    >
                      Aviso de Privacidad Integral
                    </button>{' '}
                    conforme a la LFPDPPP para el tratamiento de mis datos laborales y pases de salida.
                  </label>
                </div>

                <button className="btn auth-submit-btn" type="submit" disabled={loading}>
                  <UserPlus size={17} /> {loading ? 'Creando cuenta...' : 'Crear Cuenta'}
                </button>
              </form>

              <div className="auth-toggle">
                <span>¿Ya tienes cuenta?</span>
                <button className="btn-link" type="button" onClick={() => setAuthMode('login')}>
                  Inicia sesión
                </button>
              </div>

              {/* Pie de Privacidad en Registro */}
              <div
                style={{
                  textAlign: 'center',
                  marginTop: 18,
                  paddingTop: 12,
                  borderTop: '1px solid #e2e8f0',
                  fontSize: 11.5,
                  color: '#64748b'
                }}
              >
                <ShieldCheck size={14} style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: 4, color: '#0b2559' }} />
                <span>First Majestic Silver Corp · Minera La Encantada</span>
              </div>
            </>
          )}

          {/* MODO RECUPERAR CONTRASEÑA */}
          {authMode === 'recovery' && (
            <>
              <div className="auth-card-header">
                <img className="auth-logo" src={`${import.meta.env.BASE_URL}logo-official.png`} alt="First Majestic Silver Corp" />
                <h2>Restablecer Contraseña</h2>
                <p>Valida tus datos institucionales para cambiar tu clave de acceso.</p>
              </div>

              <form className="form" onSubmit={handlePasswordRecovery}>
                <div className="field">
                  <label>Correo corporativo</label>
                  <div className="input-with-icon">
                    <Mail className="input-icon" size={17} />
                    <input
                      className="input has-icon"
                      type="email"
                      required
                      placeholder="nombre@firstmajestic.com"
                      value={recoveryEmail}
                      onChange={e => setEmail(e.target.value)}
                    />
                  </div>
                </div>

                <div className="field">
                  <label>Número de nómina</label>
                  <div className="input-with-icon">
                    <Hash className="input-icon" size={17} />
                    <input
                      className="input has-icon"
                      required
                      placeholder="Ej: 10540"
                      value={recoveryPayroll}
                      onChange={e => setRecoveryPayroll(e.target.value)}
                    />
                  </div>
                </div>

                <div className="field">
                  <label>Contraseña nueva</label>
                  <div className="input-with-icon">
                    <Lock className="input-icon" size={17} />
                    <input
                      className="input has-icon has-toggle"
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      placeholder="Mínimo 6 caracteres"
                      value={newPassword}
                      onChange={e => setNewPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="password-toggle-btn"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      title={showNewPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    >
                      {showNewPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>

                <div className="field">
                  <label>Confirma la contraseña nueva</label>
                  <div className="input-with-icon">
                    <KeyRound className="input-icon" size={17} />
                    <input
                      className="input has-icon has-toggle"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      placeholder="Repite tu contraseña nueva"
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="password-toggle-btn"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      title={showConfirmPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    >
                      {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>

                <button className="btn auth-submit-btn" type="submit" disabled={loading}>
                  <KeyRound size={17} /> {loading ? 'Actualizando...' : 'Restablecer Contraseña'}
                </button>
              </form>

              <div className="auth-toggle">
                <span>¿Recordaste tu contraseña?</span>
                <button className="btn-link" type="button" onClick={() => setAuthMode('login')}>
                  Inicia sesión
                </button>
              </div>

              {/* Pie de Privacidad en Recuperación */}
              <div
                style={{
                  textAlign: 'center',
                  marginTop: 18,
                  paddingTop: 12,
                  borderTop: '1px solid #e2e8f0',
                  fontSize: 11.5,
                  color: '#64748b'
                }}
              >
                <ShieldCheck size={14} style={{ display: 'inline', verticalAlign: 'text-bottom', marginRight: 4, color: '#0b2559' }} />
                <button
                  type="button"
                  className="btn-link"
                  style={{ fontSize: 11.5, fontWeight: 700, color: '#0b2559', textDecoration: 'underline' }}
                  onClick={() => setShowPrivacyModal(true)}
                >
                  Consultar Aviso de Privacidad (LFPDPPP)
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Modal de Aviso de Privacidad Integral */}
      {showPrivacyModal && (
        <PrivacyNoticeModal onClose={() => setShowPrivacyModal(false)} />
      )}
    </section>
  );
};
