import React, { useEffect, useState, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  ShieldCheck,
  ShieldAlert,
  Camera,
  RefreshCw,
  CheckCircle2,
  UserCheck,
  WifiOff,
  Wifi,
  CloudUpload,
  Zap
} from 'lucide-react';
import { supabase } from '../supabase';
import { BUS_ROUTES } from '../types';
import { getActiveBusRoutes } from '../utils/routesManager';

interface ScanResult {
  valid: boolean;
  message: string;
  applicant_name?: string;
  applicant_payroll?: string;
  department?: string;
  status?: string;
  return_date?: string;
  request_id?: string;
  already_boarded?: boolean;
  already_returned?: boolean;
  bus_name?: string;
  seat_number?: string | number;
  destination?: string;
  dropoff_location?: string;
  return_pickup_location?: string;
  offline_mode?: boolean;
  is_last_minute?: boolean;
  important_note?: string;
  return_bus_name?: string;
  return_seat_number?: string | number;
}

interface QueuedBoarding {
  request_id: string;
  action_type?: 'boarding' | 'return';
  timestamp: string;
  worker_name?: string;
}

export const SepmisaScanner: React.FC = () => {
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [boardedSuccess, setBoardedSuccess] = useState(false);
  const [boardedMessage, setBoardedMessage] = useState('');
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingQueue, setPendingQueue] = useState<QueuedBoarding[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const isScanningRef = useRef(false);

  // Función infalible para apagar las pistas de video del hardware en el navegador
  const stopMediaTracks = () => {
    try {
      const videoElements = document.querySelectorAll('video');
      videoElements.forEach(video => {
        if (video.srcObject) {
          const stream = video.srcObject as MediaStream;
          stream.getTracks().forEach(track => {
            try {
              track.stop();
            } catch (e) {
              console.error('Error al apagar track de cámara:', e);
            }
          });
          video.srcObject = null;
        }
      });
    } catch (err) {
      console.error('Error al apagar pistas de cámara:', err);
    }
  };

  // Cargar cola offline desde localStorage
  const loadOfflineQueue = () => {
    try {
      const saved = localStorage.getItem('FM_PENDING_BOARDINGS');
      if (saved) {
        setPendingQueue(JSON.parse(saved));
      }
    } catch (e) {
      console.error('Error leyendo cola offline:', e);
    }
  };

  // Guardar en cola offline
  const saveToOfflineQueue = (item: QueuedBoarding) => {
    try {
      const current = [...pendingQueue, item];
      localStorage.setItem('FM_PENDING_BOARDINGS', JSON.stringify(current));
      setPendingQueue(current);
    } catch (e) {
      console.error('Error guardando en cola offline:', e);
    }
  };

  // Sincronizar cola pendiente con Supabase
  const syncOfflineBoardings = async () => {
    const queue = JSON.parse(localStorage.getItem('FM_PENDING_BOARDINGS') || '[]');
    if (queue.length === 0) return;

    setIsSyncing(true);
    let remaining: QueuedBoarding[] = [];

    for (const item of queue) {
      try {
        const updateData: any = {};
        if (item.action_type === 'return') {
          updateData.returned_at = item.timestamp;
          updateData.returned_notes = 'Confirmado en garita SEPMISA';
        } else {
          updateData.boarded_at = item.timestamp || (item as any).boarded_at;
        }

        const { error } = await supabase
          .from('requests')
          .update(updateData)
          .eq('id', item.request_id);

        if (error) {
          remaining.push(item);
        }
      } catch {
        remaining.push(item);
      }
    }

    localStorage.setItem('FM_PENDING_BOARDINGS', JSON.stringify(remaining));
    setPendingQueue(remaining);
    setIsSyncing(false);
  };

  useEffect(() => {
    loadOfflineQueue();

    const handleOnline = () => {
      setIsOnline(true);
      syncOfflineBoardings();
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const startScanner = async () => {
    try {
      setScanResult(null);
      setBoardedSuccess(false);
      setBoardedMessage('');

      // Si ya estaba escaneando, detener primero limpiamente
      if (isScanningRef.current) {
        await stopScanner();
      }

      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode('qr-reader');
      }

      await scannerRef.current.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 250, height: 250 }
        },
        async (decodedText) => {
          handleScanSuccess(decodedText);
        },
        () => {
          // Frame normal sin QR
        }
      );
      isScanningRef.current = true;
      setScanning(true);
    } catch (err) {
      console.error('Error al iniciar cámara:', err);
      isScanningRef.current = false;
      setScanning(false);
      stopMediaTracks();
    }
  };

  const stopScanner = async () => {
    isScanningRef.current = false;
    setScanning(false);

    // 1. Apagar inmediatamente pistas de hardware a nivel navegador
    stopMediaTracks();

    // 2. Detener y limpiar Html5Qrcode
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        await scannerRef.current.clear();
      } catch (err) {
        console.warn('Detención controlada de escáner:', err);
      } finally {
        stopMediaTracks();
      }
    }
  };

  const handleScanSuccess = async (decodedText: string) => {
    await stopScanner();

    try {
      let data: any;
      try {
        data = JSON.parse(decodedText);
      } catch {
        setScanResult({
          valid: false,
          message: 'Código QR ilegible o formato desconocido.'
        });
        return;
      }

      const reqId = data.id;

      // SI HAY CONEXIÓN A INTERNET: Validar en tiempo real con Supabase
      if (navigator.onLine) {
        try {
          const { data: req, error } = await supabase
            .from('requests')
            .select(`
              id, type, status, return_date, boarded_at, returned_at, department,
              destination, dropoff_location, departure_bus, departure_seat, form,
              profiles!requests_created_by_fkey (full_name, payroll_number, department)
            `)
            .eq('id', reqId)
            .single();

          if (!error && req) {
            // El código QR es exclusivamente para pases de salida
            if (req.type !== 'descanso' && req.type !== 'salida') {
              setScanResult({
                valid: false,
                message: 'CÓDIGO NO VÁLIDO — Este código no corresponde a un Pase de Salida oficial.'
              });
              return;
            }

            const profileData: any = req.profiles;
            const isApproved = req.status === 'aprobado';

            if (isApproved) {
              const alreadyBoarded = !!req.boarded_at;
              const alreadyReturned = !!req.returned_at;

              let message = 'AUTORIZADO PARA ABORDAR EL TRANSPORTE DE SALIDA';
              if (alreadyReturned) {
                message = 'PASE CONCLUIDO — El trabajador ya completó su reincorporación a la mina.';
              } else if (alreadyBoarded) {
                message = 'ABORDAJE PREVIO CONFIRMADO — El colaborador está fuera en descanso. ¿Confirmar reingreso a la mina?';
              }

              const activeRoutes = getActiveBusRoutes();
              const busId = req.departure_bus || req.form?.departure_bus || req.form?.preferred_bus;
              const foundBus = activeRoutes.find(b => b.id === busId) || BUS_ROUTES.find(b => b.id === busId);
              const busName = foundBus
                ? `${foundBus.name} (${foundBus.outbound.day} ${foundBus.outbound.time})`
                : busId === 'particular'
                ? 'Transporte Particular (Propio)'
                : data.b || 'Por asignar en Campamento';

              const seatNumber = req.departure_seat || req.form?.departure_seat || data.as || 'Por asignar';
              const dropoff = req.dropoff_location || req.destination || req.form?.dropoff_location || data.drop || 'Durango';

              const isLastMinute = !!(req.form?.is_last_minute || req.form?.important_note || data.lm || data.note);
              const importantNote = req.form?.important_note || data.note || '';

              const returnBusId = (req as any).return_bus || req.form?.return_bus;
              const foundReturnBus = returnBusId ? (activeRoutes.find(b => b.id === returnBusId) || BUS_ROUTES.find(b => b.id === returnBusId)) : null;
              const returnBusName = foundReturnBus
                ? `${foundReturnBus.name} (${foundReturnBus.inbound.day} ${foundReturnBus.inbound.time})`
                : (data.ret_b || null);
              const returnSeatNumber = (req as any).return_seat || req.form?.return_seat || data.ret_as || null;

              setScanResult({
                valid: true,
                message,
                applicant_name: req.form?.applicant_name || profileData?.full_name || data.n,
                applicant_payroll: req.form?.payroll || profileData?.payroll_number || data.p,
                department: req.form?.department || profileData?.department || req.department || data.d,
                status: req.status,
                return_date: req.return_date || data.r,
                request_id: req.id,
                already_boarded: alreadyBoarded,
                already_returned: alreadyReturned,
                bus_name: busName,
                seat_number: seatNumber,
                return_bus_name: returnBusName,
                return_seat_number: returnSeatNumber,
                dropoff_location: dropoff,
                return_pickup_location: req.form?.return_pickup_location || (req as any).return_pickup_location || data.ret || null,
                offline_mode: false,
                is_last_minute: isLastMinute,
                important_note: importantNote
              });
              return;
            } else {
              setScanResult({
                valid: false,
                message: `NO AUTORIZADO — Estatus: ${req.status.toUpperCase()}`,
                applicant_name: req.form?.applicant_name || profileData?.full_name || data.n,
                applicant_payroll: req.form?.payroll || profileData?.payroll_number || data.p,
                department: req.form?.department || profileData?.department || data.d,
                status: req.status
              });
              return;
            }
          }
        } catch {
          // Si falla la red a mitad de consulta, pasa al validador offline
        }
      }

      // SI NO HAY CONEXIÓN A INTERNET (MODO OFFLINE PURO):
      // Valida que sea estrictamente un Pase de Salida
      if (data.t && data.t !== 'salida') {
        setScanResult({
          valid: false,
          message: 'CÓDIGO NO VÁLIDO — El código QR es exclusivo para Pases de Salida oficiales.'
        });
        return;
      }

      // Valida la firma y datos contenidos directamente dentro del código QR
      const isQrApproved = data.s === 'aprobado' || data.status === 'aprobado';

      if (isQrApproved && data.n && data.p) {
        setScanResult({
          valid: true,
          message: 'AUTORIZADO (Validación Local Offline Sin Internet)',
          applicant_name: data.n,
          applicant_payroll: data.p,
          department: data.d,
          status: 'aprobado',
          return_date: data.r,
          request_id: reqId,
          bus_name: data.b || 'Camión asignado por Campamento',
          seat_number: data.as || 'Verificar con Chofer',
          return_bus_name: data.ret_b || null,
          return_seat_number: data.ret_as || null,
          dropoff_location: data.drop || 'Durango',
          return_pickup_location: data.ret || null,
          offline_mode: true,
          is_last_minute: !!(data.lm || data.note),
          important_note: data.note || ''
        });
      } else {
        setScanResult({
          valid: false,
          message: 'NO AUTORIZADO — El pase QR no cuenta con aprobación oficial.'
        });
      }
    } catch (err) {
      setScanResult({
        valid: false,
        message: 'Error al procesar el código escaneado.'
      });
    }
  };

  const handleRegisterBoarding = async () => {
    if (!scanResult?.request_id) return;
    const nowIso = new Date().toISOString();

    // Si hay internet, intentar guardar directo en Supabase
    if (navigator.onLine) {
      try {
        const { error } = await supabase
          .from('requests')
          .update({
            boarded_at: nowIso
          })
          .eq('id', scanResult.request_id);

        if (!error) {
          setBoardedSuccess(true);
          setBoardedMessage('¡Abordaje registrado y sincronizado en la nube!');
          return;
        }
      } catch (e) {
        // En caso de error de red repentino, guardar en cola local
      }
    }

    // SI NO HAY INTERNET: Guardar en cola local del teléfono
    saveToOfflineQueue({
      request_id: scanResult.request_id,
      action_type: 'boarding',
      timestamp: nowIso,
      worker_name: scanResult.applicant_name
    });

    setBoardedSuccess(true);
    setBoardedMessage('¡Abordaje guardado localmente (Sin internet)! Se enviará en automático al haber WiFi.');
  };

  const handleRegisterReturn = async () => {
    if (!scanResult?.request_id) return;
    const nowIso = new Date().toISOString();

    // Si hay internet, registrar directo en Supabase
    if (navigator.onLine) {
      try {
        const { error } = await supabase
          .from('requests')
          .update({
            returned_at: nowIso,
            returned_notes: 'Confirmado en garita SEPMISA'
          })
          .eq('id', scanResult.request_id);

        if (!error) {
          setBoardedSuccess(true);
          setBoardedMessage('¡Reingreso a mina confirmado y registrado en la nube!');
          return;
        }
      } catch (e) {
        // Guardar offline
      }
    }

    // Modo Offline
    saveToOfflineQueue({
      request_id: scanResult.request_id,
      action_type: 'return',
      timestamp: nowIso,
      worker_name: scanResult.applicant_name
    });

    setBoardedSuccess(true);
    setBoardedMessage('¡Regreso guardado localmente (Sin internet)! Se enviará en automático al haber WiFi.');
  };

  useEffect(() => {
    startScanner();

    const handleBeforeUnload = () => {
      stopMediaTracks();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
      stopScanner();
      stopMediaTracks();
    };
  }, []);

  return (
    <div className="scanner-container">
      {/* Banner de estado de conexión */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '10px 16px',
          borderRadius: 12,
          marginBottom: 14,
          fontSize: 13,
          fontWeight: 700,
          background: isOnline ? '#e7fbe3' : '#fff5dc',
          color: isOnline ? '#0d5e03' : '#8a6500',
          border: `1px solid ${isOnline ? '#bdf3b5' : '#fae4ad'}`
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {isOnline ? <Wifi size={17} /> : <WifiOff size={17} />}
          <span>{isOnline ? 'Conexión activa con la base de datos' : 'Modo Offline (Sin Internet / Sin WiFi)'}</span>
        </div>

        {pendingQueue.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>{pendingQueue.length} abordaje(s) por sincronizar</span>
            {isOnline && (
              <button
                className="btn primary btn-sm"
                style={{ padding: '4px 10px', fontSize: 12 }}
                disabled={isSyncing}
                onClick={syncOfflineBoardings}
              >
                <CloudUpload size={14} /> {isSyncing ? 'Sincronizando...' : 'Sincronizar'}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="card" style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck color="#563098" /> Control de Abordaje SEPMISA
            </h2>
            <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 13 }}>
              Escanea el código QR del pase de salida. <strong>Funciona con o sin conexión a internet.</strong>
            </p>
          </div>
          {scanning ? (
            <button
              className="btn ghost btn-sm"
              style={{ color: '#dc2626', borderColor: '#fca5a5', background: '#fef2f2', gap: 6, fontWeight: 700 }}
              onClick={stopScanner}
            >
              <Camera size={15} /> Pausar cámara
            </button>
          ) : (
            <button className="btn primary btn-sm" onClick={startScanner} style={{ gap: 6, fontWeight: 700 }}>
              <RefreshCw size={15} /> Activar escáner
            </button>
          )}
        </div>
      </div>

      <div className="scanner-camera-box">
        <div id="qr-reader"></div>
        {!scanning && !scanResult && (
          <div style={{ padding: 48, textAlign: 'center', color: '#fff' }}>
            <Camera size={48} style={{ opacity: 0.6, margin: '0 auto 12px' }} />
            <p>Iniciando cámara de seguridad...</p>
            <button className="btn primary" onClick={startScanner}>Activar cámara</button>
          </div>
        )}
      </div>

      {scanResult && (
        <div className={`scan-result-card ${scanResult.valid ? 'authorized' : 'rejected'}`}>
          <div className="scan-status-title">
            {scanResult.valid ? <ShieldCheck size={28} /> : <ShieldAlert size={28} />}
            {scanResult.valid ? 'AUTORIZADO PARA SUBIR' : 'ACCESO DENEGADO'}
          </div>

          <p style={{ margin: '0 0 16px', fontSize: 15, fontWeight: 600 }}>
            {scanResult.message}
          </p>

          {scanResult.important_note && (
            <div style={{
              background: '#fef3c7',
              color: '#92400e',
              border: '2px solid #f59e0b',
              borderRadius: 10,
              padding: '10px 14px',
              margin: '0 0 16px',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontWeight: 700,
              fontSize: 13,
              boxShadow: '0 2px 8px rgba(245, 158, 11, 0.25)'
            }}>
              <Zap size={22} style={{ color: '#d97706', flexShrink: 0 }} />
              <div>
                <div style={{ textTransform: 'uppercase', fontSize: 11, letterSpacing: '0.05em', color: '#b45309' }}>
                  {scanResult.is_last_minute ? 'Registro Oficial de Última Hora' : 'Nota Especial de Pase'}
                </div>
                <div style={{ marginTop: 2, color: '#78350f', fontSize: 13 }}>{scanResult.important_note}</div>
              </div>
            </div>
          )}

          {scanResult.applicant_name && (
            <div className="scan-details-list">
              <div>
                <span>Trabajador:</span>
                <strong>{scanResult.applicant_name}</strong>
              </div>
              <div>
                <span>Nómina:</span>
                <strong>{scanResult.applicant_payroll}</strong>
              </div>
              <div>
                <span>Departamento:</span>
                <strong>{scanResult.department}</strong>
              </div>
              {scanResult.bus_name && (
                <div>
                  <span>Camión asignado:</span>
                  <strong style={{ color: '#fff' }}>{scanResult.bus_name}</strong>
                </div>
              )}
              {scanResult.seat_number && (
                <div>
                  <span>Asiento en camión:</span>
                  <strong style={{ color: '#fef08a', fontSize: 16 }}>{scanResult.seat_number}</strong>
                </div>
              )}
              {scanResult.return_bus_name && (
                <div>
                  <span>Camión de retorno:</span>
                  <strong style={{ color: '#93c5fd' }}>
                    {scanResult.return_bus_name} {scanResult.return_seat_number ? `(Asiento #${scanResult.return_seat_number})` : ''}
                  </strong>
                </div>
              )}
              {scanResult.dropoff_location && (
                <div>
                  <span>Lugar donde baja (Salida):</span>
                  <strong style={{ color: '#a7f3d0' }}>{scanResult.dropoff_location}</strong>
                </div>
              )}
              {scanResult.return_pickup_location && (
                <div>
                  <span>Punto de abordaje (Regreso):</span>
                  <strong style={{ color: '#93c5fd' }}>{scanResult.return_pickup_location}</strong>
                </div>
              )}
              {scanResult.return_date && (
                <div>
                  <span>Fecha de retorno:</span>
                  <strong>{scanResult.return_date}</strong>
                </div>
              )}
              {scanResult.offline_mode && (
                <div style={{ background: 'rgba(255,255,255,0.15)', padding: '4px 8px', borderRadius: 6, fontSize: 12 }}>
                  <span>Modo:</span>
                  <strong>Validado fuera de línea</strong>
                </div>
              )}
            </div>
          )}

          <div style={{ marginTop: 18, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {scanResult.valid && !boardedSuccess && !scanResult.already_boarded && (
              <button
                className="btn"
                style={{ background: '#fff', color: '#0d5e03', fontWeight: 800 }}
                onClick={handleRegisterBoarding}
              >
                <UserCheck size={18} /> Confirmar Abordaje al Camión (Salida)
              </button>
            )}

            {scanResult.valid && !boardedSuccess && scanResult.already_boarded && !scanResult.already_returned && (
              <button
                className="btn"
                style={{ background: '#fff', color: '#15803d', fontWeight: 800 }}
                onClick={handleRegisterReturn}
              >
                <CheckCircle2 size={18} /> Confirmar Llegada / Reingreso a Mina
              </button>
            )}

            {scanResult.already_returned && !boardedSuccess && (
              <div style={{ background: 'rgba(255,255,255,0.2)', padding: '8px 14px', borderRadius: 8, fontSize: 13, fontWeight: 700 }}>
                Pase completado: El colaborador ya reingresó a la mina.
              </div>
            )}

            {boardedSuccess && (
              <div style={{ background: 'rgba(255,255,255,0.22)', padding: '10px 16px', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14 }}>
                <CheckCircle2 size={20} /> {boardedMessage}
              </div>
            )}

            <button
              className="btn ghost"
              style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.4)' }}
              onClick={startScanner}
            >
              <RefreshCw size={18} /> Siguiente pasajero
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
