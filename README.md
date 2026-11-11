# 🏔️ Portal Minero La Encantada — First Majestic Silver Corp

> **Sistema Integral de Gestión de Pases de Salida, Logística de Transporte de Personal y Control de Censo 14×7.**  
> Desarrollado para la operación minera **La Encantada**, First Majestic Silver Corp.

---

## 📌 Descripción General

El **Portal Minero La Encantada** es una Progressive Web App (PWA) de alta disponibilidad diseñada para digitalizar, agilizar y asegurar el ciclo completo de salida, transporte foráneo y reincorporación del personal operativo, técnico y administrativo que labora bajo el esquema de jornadas mineras (14×7 / roles A, B y C).

El sistema sustituye los formatos físicos en papel por un flujo digital en tiempo real respaldado por códigos QR dinámicos, validación en garita mediante escáner biométrico/QR, asignación inteligente de transporte y trazabilidad estricta de presencia en mina.

---

## 🚀 Módulos del Sistema

```
                       ┌───────────────────────────────┐
                       │   Portal Minero La Encantada  │
                       └──────────────┬────────────────┘
                                      │
       ┌────────────────┬─────────────┼───────────────┬────────────────┐
       ▼                ▼             ▼               ▼                ▼
┌──────────────┐ ┌─────────────┐ ┌────────────┐ ┌───────────┐ ┌────────────────┐
│ Colaborador  │ │ Aprobadores │ │ Campamento │ │  SEPMISA  │ │    Recursos    │
│  (Pase y QR) │ │ (Jefaturas) │ │(Logística) │ │(Vigilancia)││ Humanos & Dir. │
└──────────────┘ └─────────────┘ └────────────┘ └───────────┘ └────────────────┘
```

### 1. 👷‍♂️ Módulo de Colaborador (Mineros y Empleados)
* Generación guiada de solicitudes de Pase de Salida con motivo (Descanso de rol, comisión de trabajo, permiso especial, cita médica).
* Selección de destino y punto de descenso intermedio en ruta.
* Generación de **Código QR Cifrado y Portacredencial Digital** con soporte offline.
* Visualización en tiempo real del estatus de autorización y camión asignado.

### 2. 📋 Flujo de Autorizaciones Jerárquicas
* Bandeja ejecutiva para Supervisores de Área y Superintendentes.
* Aprobación / rechazo inmediato con registro en bitácora de auditoría.
* Sistema de suplencias para garantizar continuidad operativa ante ausencias de jefaturas.

### 3. 🚌 Campamento y Logística de Autobuses
* Programación de corridas oficiales de camiones de salida hacia Torreón, Durango, Saltillo, Monclova, etc.
* Asignación visual e interactiva de pasajeros a unidades vehiculares.
* Control de capacidad máxima de autobuses y listas de espera.
* Modal ejecutivo para inclusión de pasajeros de **Última Hora** con gafete digital y alerta para garita.
* Control estricto de roles: la asignación de rol contractual se mantiene como facultad exclusiva de Recursos Humanos.

### 4. 🛡️ Caseta de Vigilancia SEPMISA (Seguridad Patrimonial)
* Escáner QR de alta velocidad optimizado para dispositivos móviles y terminales en garita.
* Verificación instantánea de autorización válida, identidad del colaborador y autobús asignado.
* Registro de abordaje en un solo clic con estampa de tiempo automática.
* Manejo transparente de pasajeros de última hora autorizados en bitácora.

### 5. 👥 Recursos Humanos y Control de Descansos
* Panel de control con métricas en tiempo real: personal en mina, colaboradores fuera en descanso, retornos programados para el día y alertas de retornos vencidos.
* Filtros analíticos por departamento, turno y rango de fechas (mensual, quincenal, semestral, anual).
* Exportación de bitácoras oficiales de salida y retorno en formato Excel / CSV para nóminas y auditorías.
* Directorio administrativo de personal con asignación de roles y control de acceso.

---

## 🛠️ Arquitectura Tecnológica

* **Frontend:** React 18, TypeScript, Vite.
* **Interfaz y Experiencia de Usuario:** CSS3 corporativo First Majestic (Navy `#0f1e36`, Silver `#cbd5e1`, Gold `#d97706`), Google Fonts (*Plus Jakarta Sans* e *Inter*), iconos minimalistas vía Lucide React.
* **PWA & Offline:** Soporte Progressive Web App vía `@vite-pwa` con Service Workers para operación continua en áreas remotas de la sierra con conectividad intermitente.
* **Backend y Base de Datos:** Supabase (PostgreSQL 15), Row Level Security (RLS), Realtime subscriptions.
* **Seguridad:** Aislamiento de credenciales mediante variables de entorno Vite (`.env`), protección contra CSRF y tokens de acceso controlados por RLS.

---

## 📦 Instalación y Puesta en Marcha Local

### Prerrequisitos
* Node.js 18.0 o superior
* Gestor de paquetes `npm`

### Pasos de Configuración

1. **Clonar el repositorio:**
   ```bash
   git clone https://github.com/tu-usuario/portal-minera-la-encantada.git
   cd portal-minera-la-encantada
   ```

2. **Instalar dependencias:**
   ```bash
   npm install
   ```

3. **Configurar las Variables de Entorno:**
   Copia el archivo `.env.example` y renómbralo a `.env`:
   ```bash
   cp .env.example .env
   ```
   Ingresa las credenciales de tu proyecto de Supabase en `.env`:
   ```env
   VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
   VITE_SUPABASE_ANON_KEY=tu-anon-key-de-supabase
   ```

4. **Iniciar en modo desarrollo:**
   ```bash
   npm run dev
   ```
   La aplicación estará disponible en `http://localhost:5173`.

5. **Compilar para producción:**
   ```bash
   npm run build
   ```
   Los archivos optimizados para despliegue se generarán en la carpeta `dist/`.

---

## 🗄️ Estructura de la Base de Datos

El repositorio incluye los esquemas SQL listos para ser desplegados en PostgreSQL/Supabase:
* `supabase-schema.sql`: Tablas principales (`colaboradores`, `solicitudes_salida`, `autobuses`, `bitacora_seguridad`, `campamento_habitaciones`).
* `migration_autorizaciones_seguridad_completa.sql`: Esquema de políticas RLS y privilegios de roles.
* `migration_seguridad_and_mantenimiento.sql`: Funciones almacenadas para escaneo en caseta y mantenimiento.
* `migration_suplencia_jerarquica.sql`: Jerarquía de autorizaciones y reemplazo temporal de jefaturas.

---

## 🔒 Confidencialidad y Propiedad Intelectual

Este software y su documentación asociada han sido desarrollados como herramienta de control operativo y logístico para **Minera La Encantada, S.A. de C.V. / First Majestic Silver Corp.**  
Queda prohibida su reproducción o distribución sin autorización previa de la Gerencia General o del área de Tecnologías de Información.
