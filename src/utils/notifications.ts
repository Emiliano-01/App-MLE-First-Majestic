// Utilidad de Notificaciones Nativas Web Push para Minera La Encantada

export const isNotificationSupported = (): boolean => {
  return typeof window !== 'undefined' && 'Notification' in window;
};

export const getNotificationPermission = (): NotificationPermission => {
  if (!isNotificationSupported()) return 'denied';
  return Notification.permission;
};

export const requestNotificationPermission = async (): Promise<NotificationPermission> => {
  if (!isNotificationSupported()) return 'denied';
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      sendLocalNotification(
        'Minera La Encantada',
        '¡Notificaciones activadas con éxito! Recibirás avisos de pases, autobuses y autorizaciones.',
        'welcome'
      );
    }
    return permission;
  } catch (err) {
    console.error('Error solicitando permisos de notificación:', err);
    return 'denied';
  }
};

export const sendLocalNotification = (
  title: string,
  body: string,
  tag?: string,
  onClickUrl?: string
) => {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return;
  }

  try {
    const options: any = {
      body,
      icon: '/logo-fm.png',
      badge: '/logo-fm.png',
      tag: tag || 'mle-notification',
      silent: false
    };

    const notif = new Notification(title, options);

    notif.onclick = () => {
      window.focus();
      if (onClickUrl) {
        window.location.href = onClickUrl;
      }
      notif.close();
    };
  } catch (err) {
    // En navegadores móviles algunos requieren service worker registration
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then((reg) => {
        reg.showNotification(title, {
          body,
          icon: '/logo-fm.png',
          badge: '/logo-fm.png',
          tag: tag || 'mle-notification'
        });
      });
    }
  }
};

// ==============================================================================
// SISTEMA DE AGRUPACIÓN INTELIGENTE (ANTI-SPAM) PARA SUPERVISORES Y JEFES
// ==============================================================================
// Regla:
// 1. Al llegar la primera solicitud: Alerta INMEDIATA.
// 2. Durante los siguientes N minutos (30 a 40 min por defecto): Modo silencioso
//    (las solicitudes se acumulan sin saturar con sonidos ni vibraciones).
// 3. Al cumplirse el intervalo (30-40 min), si aún quedan pendientes: Alerta consolidada.
// ==============================================================================

const STORAGE_KEY_COOLDOWN = 'mle_notif_cooldown_min';
const STORAGE_KEY_LAST_TS = 'mle_last_approver_alert_ts';
const STORAGE_KEY_LAST_COUNT = 'mle_last_approver_alert_count';

export const getNotificationCooldown = (): number => {
  if (typeof window === 'undefined') return 30;
  const saved = localStorage.getItem(STORAGE_KEY_COOLDOWN);
  return saved ? parseInt(saved, 10) : 30; // 30 minutos por defecto
};

export const setNotificationCooldown = (minutes: number) => {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY_COOLDOWN, minutes.toString());
};

export const checkAndNotifyApprover = (
  pendingCount: number,
  department: string,
  forceTest = false
) => {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return;
  }

  // Si no hay solicitudes pendientes, resetear estado
  if (pendingCount <= 0) {
    localStorage.removeItem(STORAGE_KEY_LAST_TS);
    localStorage.removeItem(STORAGE_KEY_LAST_COUNT);
    return;
  }

  const cooldownMinutes = getNotificationCooldown();
  const lastTs = parseInt(localStorage.getItem(STORAGE_KEY_LAST_TS) || '0', 10);
  const now = Date.now();
  const elapsedMinutes = (now - lastTs) / (1000 * 60);

  // Caso 1: Primera vez que llega una solicitud (o reseteado)
  const isFirstAlert = lastTs === 0;

  // Caso 2: Ya pasó el tiempo de gracia (cooldown de 30 o 40 min)
  const isCooldownElapsed = elapsedMinutes >= cooldownMinutes;

  if (forceTest || isFirstAlert || isCooldownElapsed) {
    const isReminder = !isFirstAlert && !forceTest;
    const title = isReminder
      ? `Resumen: ${pendingCount} ${pendingCount === 1 ? 'pase pendiente' : 'pases pendientes'}`
      : `Nueva Solicitud por Autorizar (${pendingCount})`;

    const body = isReminder
      ? `Han pasado ${cooldownMinutes} min. Aún tienes ${pendingCount} solicitudes pendientes de autorizar en ${department}.`
      : `Tienes ${pendingCount === 1 ? '1 nueva solicitud' : `${pendingCount} solicitudes`} por revisar en tu departamento (${department}).`;

    sendLocalNotification(title, body, 'approver-summary');
    localStorage.setItem(STORAGE_KEY_LAST_TS, now.toString());
    localStorage.setItem(STORAGE_KEY_LAST_COUNT, pendingCount.toString());
  }
};
