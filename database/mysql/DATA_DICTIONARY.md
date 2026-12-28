# Diccionario de Datos MySQL ↔ Frontend (`admin_appointments_db`)

> Referencia columna por columna de las **24 tablas** y **5 vistas derivadas** definidas en [admin_appointments_mysql.sql](./admin_appointments_mysql.sql) y cómo se mapean a las interfaces/types del frontend ([systemTypes.ts](../../src/types/systemTypes.ts), [headquarters.ts](../../src/types/headquarters.ts) y [constants.ts](../../src/utils/constants.ts)).

## Convenciones generales

- **MySQL usa `snake_case`** y **el Frontend usa `camelCase`**. La capa DTO del backend hace la conversión.
- **`organization_id` (`idOrganization`)** viaja firmado dentro del **JWT** en producción: el frontend no lo envía ni permite editarlo en formularios; el backend lo extrae del token en cada consulta/mutación.
- **Fechas y horas (`DATETIME`):** se guardan en **UTC** en MySQL y viajan en **ISO 8601** al frontend, donde se muestran según `headquarters.timezone` (IANA). Las fechas calendario (`DATE`: `birth_date`, `next_visit_recommendation`) viajan como `YYYY-MM-DD`.
- **Columnas técnicas internas de MySQL:** `deleted_at` (soft delete), `is_active_row`, `active_main_flag` y `system_code` (columnas `VIRTUAL` para unicidad condicional en MySQL 8) **no se exponen** en respuestas JSON al frontend.

---

## Tabla de Contenidos

1. [Tenant Raíz (`organizations`)](#1-tenant-raíz)
2. [RBAC — Roles y Permisos (`permissions`, `roles`, `role_permissions`)](#2-rbac--roles-y-permisos)
3. [Sedes y Horarios (`headquarters`, `headquarter_business_hours`, `headquarter_closures`)](#3-sedes-y-horarios)
4. [Personal, Turnos, Ausencias y Overrides (`staff`, `staff_headquarters`, `staff_working_hours`, `staff_time_off`, `staff_permissions`)](#4-personal-turnos-ausencias-y-overrides)
5. [Servicios y Categorías (`service_categories`, `services`, `service_headquarters`, `service_staff`)](#5-servicios-y-categorías)
6. [Clientes y Etiquetas CRM (`clients`, `tags`, `client_tags`)](#6-clientes-y-etiquetas-crm)
7. [Citas y Carrito Multi-Servicio (`appointments`, `appointment_services`)](#7-citas-y-carrito-multi-servicio)
8. [Expediente Digital y Adjuntos (`client_history`, `client_history_attachments`)](#8-expediente-digital-y-adjuntos)
9. [Finanzas (`payments`)](#9-finanzas)
10. [Las 5 Vistas Derivadas (`v_*`)](#10-las-5-vistas-derivadas)
11. [Resumen Rápido de Mapeos Especiales para el Backend (DTOs)](#11-resumen-rápido-de-mapeos-especiales-para-el-backend-dtos)

---

## 1. Tenant Raíz

### 1.1 `organizations`
**Interface Frontend:** `Organization` (`src/types/systemTypes.ts`) · **Store:** `useOrganizationStore` (`currentOrganization`).

| Columna MySQL | Tipo / Restricciones | Frontend (`Organization`) | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `id` | `CHAR(36) PK` | `id: string` | UUID del tenant (viaja en el JWT como `organizationId`). |
| `name` | `VARCHAR(120) NOT NULL` | `name: string` | Nombre comercial visible en sidebar/header (`>= 2` caracteres). |
| `slug` | `VARCHAR(120) NOT NULL UNIQUE` | `slug: string` | Identificador URL amigable (ej. `dental-sonrisas`). |
| `legal_name` | `VARCHAR(180) NULL` | `legalName?: string` | Razón social fiscal (opcional). |
| `tax_id` | `VARCHAR(50) NULL` | `taxId?: string` | RFC / NIT / Tax ID (opcional). |
| `email` | `VARCHAR(255) NULL` | `email?: string` | Correo de contacto de la empresa. |
| `phone` | `VARCHAR(30) NULL` | `phone?: string` | Teléfono principal de la empresa. |
| `logo_url` | `VARCHAR(500) NULL` | `logoUrl?: string` | URL del logotipo (storage externo). |
| `default_currency` | `CHAR(3) NOT NULL DEFAULT 'MXN'` | `defaultCurrency: string` | Moneda ISO-4217 heredada por servicios y citas (`Services` la muestra en solo lectura). |
| `default_timezone` | `VARCHAR(64) NOT NULL` | `defaultTimezone: string` | Zona horaria IANA por defecto (ej. `America/Mexico_City`). |
| `country_code` | `CHAR(2) NOT NULL DEFAULT 'MX'` | `countryCode: string` | País ISO-3166-1 alpha-2 (`COUNTRY_CODE_CATALOG`). |
| `status` | `ENUM('trial','active','suspended','cancelled')` | `status: OrganizationStatus` | Estatus de suscripción (`ORGANIZATION_STATUS`). |
| `created_at` | `TIMESTAMP NOT NULL` | `createdAt: string` | Fecha de alta ISO 8601. |
| `updated_at` | `TIMESTAMP NOT NULL` | `updatedAt: string` | Última modificación ISO 8601. |
| `deleted_at` | `TIMESTAMP NULL` | *(solo backend)* | Soft delete de la organización. |

---

## 2. RBAC — Roles y Permisos

### 2.1 `permissions`
**Constante / Type Frontend:** `SYSTEM_PERMISSIONS` y `SystemPermission` (`src/utils/constants.ts`, `src/types/systemTypes.ts`). Catálogo maestro global (21 permisos).

| Columna MySQL | Tipo / Restricciones | Frontend | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `id` | `SMALLINT UNSIGNED PK AUTO_INCREMENT` | *(interno BD)* | ID numérico compacto para tablas puente RBAC. |
| `module` | `VARCHAR(50) NOT NULL` | Parte izquierda de `SystemPermission` | Módulo: `dashboard`, `clients`, `appointments`, `staff`, `headquarters`, `services`. |
| `action` | `VARCHAR(50) NOT NULL` | Parte derecha de `SystemPermission` | Acción: `read`, `create`, `update`, `delete`. |
| `code` | `VARCHAR(101) GENERATED STORED UNIQUE` | `SystemPermission` | Código `modulo:accion` (ej. `appointments:create`), usado en `hasPermission()`. |
| `description` | `VARCHAR(255) NULL` | `translatePermissionsCatalog` | Descripción legible del permiso. |

### 2.2 `roles`
**Constante / Type Frontend:** `ROLE_SYSTEM` y `RoleSystem` (`'administrator' | 'employee' | 'receptionist'`). Soporta además roles personalizados por organización (`is_system = 0`).

| Columna MySQL | Tipo / Restricciones | Frontend | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `id` | `CHAR(36) PK` | *(resuelto a `Staff.role`)* | UUID del rol. Los 3 roles de sistema tienen UUIDs fijos en el seed. |
| `organization_id` | `CHAR(36) NULL FK -> organizations.id` | *(solo roles custom)* | `NULL` si es rol plantilla del sistema (`is_system = 1`); UUID de org si es custom. |
| `is_system` | `TINYINT(1) NOT NULL DEFAULT 0` | *(solo backend)* | `1` = rol plantilla global, `0` = rol propio del tenant. |
| `code` | `VARCHAR(50) NOT NULL` | `Staff.role` / `UserSystem.role` | Código técnico del rol (`administrator`, `employee`, `receptionist`, o custom). |
| `name` | `VARCHAR(80) NOT NULL` | `translateRoleCatalog` | Nombre legible para UI. |
| `description` | `VARCHAR(255) NULL` | *(opcional UI roles)* | Descripción del alcance del rol. |
| `system_code` | `VARCHAR(50) VIRTUAL UNIQUE` | *(interno BD)* | Garantiza que los roles de sistema no repitan `code`. |
| `created_at` / `updated_at` | `TIMESTAMP NOT NULL` | *(interno / auditoría)* | Tiempos de creación y actualización. |

### 2.3 `role_permissions`
**Constantes Frontend:** `PERMISSIONS_ADMIN`, `PERMISSIONS_EMPLOYEE`, `PERMISSIONS_RECEPTIONIST` (`src/utils/constants.ts`). Relación N:M de permisos por defecto de cada rol.

| Columna MySQL | Tipo / Restricciones | Frontend | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `role_id` | `CHAR(36) PK, FK -> roles.id` | Rol plantilla | Al cambiar de rol en el form de `Staff`, el front precarga estos permisos. |
| `permission_id` | `SMALLINT UNSIGNED PK, FK -> permissions.id` | Elemento de `SystemPermission[]` | Permiso heredado por todos los colaboradores con ese `role_id`. |

---

## 3. Sedes y Horarios

### 3.1 `headquarters`
**Interface Frontend:** `Headquarters` (`src/types/headquarters.ts`) · **Store:** `useHeadquarterStore` (`currentHeadquarter`) · **Schema:** `AddUpdateHeadquartersSchema`.

| Columna MySQL | Tipo / Restricciones | Frontend (`Headquarters`) | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `id` | `CHAR(36) PK` | `id: string` | UUID de la sede. |
| `organization_id` | `CHAR(36) NOT NULL FK` | `idOrganization: string` | Tenant dueño de la sede (extraído del JWT). |
| `name` | `VARCHAR(120) NOT NULL` | `name: string` | Nombre de la sucursal. |
| `slug` | `VARCHAR(120) NOT NULL` | `slug?: string` | Único activo por org. **Si el front lo omite en POST, el backend debe autogenerarlo desde `name`.** |
| `is_main` | `TINYINT(1) NOT NULL DEFAULT 0` | `isMain?: boolean` | Solo puede existir **1 sede matriz activa** por organización (`uq_headquarters_one_main`). |
| `status` | `ENUM('active','inactive','maintenance')` | `status: StatusHeadquarter` | Estatus operativo (`STATUS_HEADQUARTER`). |
| `timezone` | `VARCHAR(64) NOT NULL` | `timezone: string` | Zona horaria IANA (`getTimezonesCatalog`). Usada para mostrar citas e ingresos diarios. |
| `email` | `VARCHAR(255) NULL` | `email: string` | Correo de la sede (requerido en Zod en el alta). |
| `phone` | `VARCHAR(30) NULL` | `phone: string` | Teléfono de la sede (min 10 dígitos en Zod). |
| `whatsapp` | `VARCHAR(30) NULL` | `whatsapp?: string` | Número de WhatsApp (opcional en TS, Zod y BD). |
| `image_url` | `VARCHAR(500) NULL` | **`image?: string`** | **Renombre DTO:** `image_url ↔ image`. |
| `street` | `VARCHAR(150) NOT NULL` | `street: string` | Calle / Avenida. |
| `ext_number` | `VARCHAR(20) NULL` | `extNumber: string` | Número exterior (requerido en formulario). |
| `int_number` | `VARCHAR(20) NULL` | `intNumber?: string` | Número interior / piso / local (opcional). |
| `neighborhood` | `VARCHAR(120) NULL` | `neighborhood?: string` | Colonia / Barrio (opcional). |
| `city` | `VARCHAR(100) NOT NULL` | `city: string` | Ciudad. |
| `state` | `VARCHAR(100) NOT NULL` | `state: string` | Estado / Provincia. |
| `zip_code` | `VARCHAR(20) NOT NULL` | `zipCode: string` | Código postal. |
| `country_code` | `CHAR(2) NOT NULL DEFAULT 'MX'` | `countryCode: string` | País ISO-2 (`COUNTRY_CODE_CATALOG`). |
| `latitude` / `longitude` | `DECIMAL(9,6) NULL` | *(fase 2 — mapa)* | Coordenadas geográficas opcionales (portal público). |
| `created_at` / `updated_at` | `TIMESTAMP NOT NULL` | `createdAt` / `updatedAt` | Timestamps ISO 8601. |
| `deleted_at` / `is_active_row` / `active_main_flag` | `TIMESTAMP` / `VIRTUAL` | *(solo backend)* | Soft delete y unicidad condicional en MySQL. |

### 3.2 `headquarter_business_hours`
**Interface Frontend:** `Headquarters.schedules: DaySchedule[]` (`src/types/systemTypes.ts`) · **Componente:** `ScheduleEditor` y `CalendarView` (`businessHours`).

| Columna MySQL | Tipo / Restricciones | Frontend (`DaySchedule`) | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `id` | `CHAR(36) PK` | *(interno BD)* | UUID del bloque horario. |
| `organization_id` | `CHAR(36) NOT NULL FK` | *(JWT)* | FK compuesta con `headquarter_id`. |
| `headquarter_id` | `CHAR(36) NOT NULL FK` | `Headquarters.id` | Sede dueña del horario. |
| `day_of_week` | `TINYINT UNSIGNED CHECK (1..7)` | **`dayOfWeek: Days`** | **Mapeo:** `1=monday`, `2=tuesday`, ..., `7=sunday`. Días sin filas = `isActive: false`. |
| `start_time` | `TIME NOT NULL` | `startTime` / `breakEndTime` | Inicio del bloque (`HH:mm:ss ↔ HH:mm`). |
| `end_time` | `TIME NOT NULL` (`> start_time`) | `endTime` / `breakStartTime` | Fin del bloque. Un día con receso (`breakStartTime`/`breakEndTime`) se guarda en **2 filas** sin traslape. |

### 3.3 `headquarter_closures`
**Estado en Frontend:** Lista en BD para **fase 2** (cierres por festivos o mantenimiento puntual).

| Columna MySQL | Tipo / Restricciones | Frontend | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `id` | `CHAR(36) PK` | *(fase 2)* | UUID del cierre excepcional. |
| `organization_id` / `headquarter_id` | `CHAR(36) NOT NULL FK` | `Headquarters.id` | Sede afectada. |
| `starts_at` / `ends_at` | `DATETIME NOT NULL` (`ends > starts`) | *(fase 2)* | Rango UTC en que la sede no acepta citas. |
| `reason` | `VARCHAR(255) NULL` | *(fase 2)* | Motivo del cierre (festivo, mantenimiento, inventario). |
| `created_at` / `updated_at` | `TIMESTAMP NOT NULL` | *(fase 2)* | Auditoría. |

---

## 4. Personal, Turnos, Ausencias y Overrides

### 4.1 `staff`
**Interfaces Frontend:** `Staff` y `UserSystem` (`src/types/systemTypes.ts`) · **Store:** `useUserStore` (`userInfo`) · **Schema:** `AddUpdateStaffSchema`.  
Es la **fuente única de autenticación (login) y perfil laboral** del panel.

| Columna MySQL | Tipo / Restricciones | Frontend (`Staff` / `UserSystem`) | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `id` | `CHAR(36) PK` | `Staff.id` / `UserSystem.id` | UUID del colaborador (`sub` / `staffId` en el JWT). |
| `organization_id` | `CHAR(36) NOT NULL FK` | `idOrganization: string` | Tenant del colaborador (viaja en el JWT). |
| `role_id` | `CHAR(36) NOT NULL FK -> roles.id` | **`role: RoleSystem`** | **Mapeo DTO:** `roles.code ↔ role_id`. |
| `first_name` | `VARCHAR(100) NOT NULL` | **`name: string`** | **Renombre DTO:** `first_name ↔ name`. |
| `last_name` | `VARCHAR(100) NOT NULL` | `lastName: string` | Apellidos. |
| `email` | `VARCHAR(255) NOT NULL` | `email: string` | Único global activo (`uq_staff_email`). Llave de acceso en `POST /auth/login`. |
| `password_hash` | `VARCHAR(255) NULL` | `password?: string` *(solo escritura)* | Hash `bcrypt`/`argon2`. `NULL` = colaborador en agenda sin acceso al panel. **Nunca se retorna en GET.** |
| `email_verified_at` | `DATETIME NULL` | **`emailVerified: boolean`** | **Mapeo DTO:** `email_verified_at !== null`. |
| `last_sign_in_at` | `DATETIME NULL` | *(auditoría / perfil)* | Último inicio de sesión UTC (actualizado en login). |
| `phone` | `VARCHAR(30) NULL` | `phone: string` | Teléfono del colaborador (min 10 dígitos en Zod). |
| `job_position` | `VARCHAR(120) NULL` | `jobPosition: string` | Puesto o especialidad (ej. `Odontóloga General`). |
| `image_url` | `VARCHAR(500) NULL` | **`image?: string`** | **Renombre DTO:** `image_url ↔ image`. |
| `status` | `ENUM('pending','active','inactive','suspended','terminated')` | `status: StatusStaff` | Estado **contractual** (`STATUS_STAFF`). Las ausencias viven en `staff_time_off`. |
| `emergency_contact_name` | `VARCHAR(120) NULL` | `emergencyContactName?: string` | Nombre del contacto de emergencia (1FN). |
| `emergency_contact_phone` | `VARCHAR(30) NULL` | `emergencyContactPhone?: string` | Teléfono del contacto de emergencia (1FN). |
| `street`, `city`, `state`, `zip_code` | `VARCHAR(...) NULL` | `street`, `city`, `state`, `zipCode` | Domicilio del colaborador. |
| `country_code` | `CHAR(2) NULL` | `countryCode: string` | País ISO-2 (`MX`, `CO`, `US`, etc.). |
| `hired_at` / `terminated_at` | `DATE NULL` | *(fase 2 — RRHH)* | Fechas de ingreso y baja (`terminated_at >= hired_at`). |
| `created_at` / `updated_at` | `TIMESTAMP NOT NULL` | `createdAt` / `updatedAt` | Timestamps ISO 8601. |
| `deleted_at` / `is_active_row` | `TIMESTAMP` / `VIRTUAL` | *(solo backend)* | Soft delete y unicidad de correo activo. |

### 4.2 `staff_headquarters`
**Propiedad Frontend:** `Staff.idHeadquarters: string[]` y `UserSystem.idHeadquarters: string[]` (`useHeadquarterStore.allHeadquarters`).

| Columna MySQL | Tipo / Restricciones | Frontend | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `organization_id` | `CHAR(36) NOT NULL` | *(JWT)* | Garantiza que staff y sede pertenezcan al mismo tenant. |
| `staff_id` | `CHAR(36) PK, FK -> staff` | `Staff.id` | Colaborador asignado. |
| `headquarter_id` | `CHAR(36) PK, FK -> headquarters` | Elemento de `idHeadquarters[]` | Sedes donde puede atender y que ve en `/admin/overlay` y `SelectHeadquarters`. |
| `created_at` | `TIMESTAMP NOT NULL` | *(auditoría)* | Fecha de asignación. |

### 4.3 `staff_working_hours`
**Propiedad Frontend:** `Staff.schedules: DaySchedule[]` (`ScheduleEditor`, `StaffScheduleCell`).

| Columna MySQL | Tipo / Restricciones | Frontend (`DaySchedule`) | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `id` | `CHAR(36) PK` | *(interno BD)* | UUID del bloque laboral. |
| `organization_id` / `staff_id` / `headquarter_id` | `CHAR(36) NOT NULL FK -> staff_headquarters` | `Staff.id` + sede | La FK compuesta asegura que el colaborador esté asignado a esa sede. |
| `day_of_week` | `TINYINT UNSIGNED CHECK (1..7)` | **`dayOfWeek: Days`** | `1=monday` ... `7=sunday`. |
| `start_time` / `end_time` | `TIME NOT NULL` (`end > start`) | `startTime`/`endTime` (+ break = 2 filas) | Trigger impide traslapes del mismo colaborador el mismo día incluso entre distintas sedes. |

### 4.4 `staff_time_off`
**Interface Frontend:** `StaffTimeOff` (`src/types/systemTypes.ts`) · **UI:** Gestor de ausencias en `AddOrEditStaff.tsx`.

| Columna MySQL | Tipo / Restricciones | Frontend (`StaffTimeOff`) | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `id` | `CHAR(36) PK` | `id: string` | UUID de la ausencia. |
| `organization_id` | `CHAR(36) NOT NULL FK` | `idOrganization: string` | Tenant. |
| `staff_id` | `CHAR(36) NOT NULL FK` | `idStaff: string` | Colaborador ausente. |
| `type` | `ENUM('vacation','sick','leave','day_off','training','other')` | `type: TimeOffType` | Tipo de ausencia (`TIME_OFF_TYPE`). |
| `starts_at` / `ends_at` | `DATETIME NOT NULL` (`ends > starts`) | `startsAt` / `endsAt` | Rango UTC de vigencia (trigger impide traslapes para el mismo staff). |
| `reason` | `VARCHAR(255) NULL` | `reason?: string` | Motivo o nota opcional. |
| `approved_by_staff_id` | `CHAR(36) NULL FK -> staff.id` | `approvedByStaffId?: string \| null` | Colaborador/admin que registró o aprobó la ausencia. |
| `created_at` / `updated_at` | `TIMESTAMP NOT NULL` | `createdAt` / `updatedAt` | Timestamps ISO 8601. |

### 4.5 `staff_permissions`
**Propiedad Frontend:** Alimenta (junto con `role_permissions`) `Staff.permissions: SystemPermission[]` y `UserSystem.permissions: SystemPermission[]` mediante `v_staff_effective_permissions`.

| Columna MySQL | Tipo / Restricciones | Frontend | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `organization_id` | `CHAR(36) NOT NULL` | *(JWT)* | Aislamiento multi-tenant. |
| `staff_id` | `CHAR(36) PK, FK -> staff` | `Staff.id` | Colaborador con excepción de permiso. |
| `permission_id` | `SMALLINT UNSIGNED PK, FK -> permissions` | `SystemPermission` | Permiso específico concedido o revocado. |
| `is_granted` | `TINYINT(1) NOT NULL` | *(calculado al guardar diff vs rol)* | `1` = concede permiso extra fuera del rol; `0` = revoca permiso heredado del rol. |

---

## 5. Servicios y Categorías

### 5.1 `service_categories`
**Interface Frontend:** `ServiceCategory` (`src/types/systemTypes.ts`) · **UI:** Select de categoría en `AddOrEditServices.tsx`.

| Columna MySQL | Tipo / Restricciones | Frontend (`ServiceCategory`) | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `id` | `CHAR(36) PK` | `id: string` | UUID de la categoría. |
| `organization_id` | `CHAR(36) NOT NULL FK` | `idOrganization: string` | Catálogo aislado por tenant. |
| `name` | `VARCHAR(100) NOT NULL` | `name: string` | Nombre único por organización (`uq_service_categories_org_name`). |
| `sort_order` | `INT NOT NULL DEFAULT 0` | `sortOrder: number` | Orden de despliegue en selects/catálogos. |
| `created_at` / `updated_at` | `TIMESTAMP NOT NULL` | *(auditoría)* | Timestamps. |

### 5.2 `services`
**Interface Frontend:** `Service` (`src/types/systemTypes.ts`) · **Schema:** `AddUpdateServicesSchema`.

| Columna MySQL | Tipo / Restricciones | Frontend (`Service`) | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `id` | `CHAR(36) PK` | `id: string` | UUID del servicio. |
| `organization_id` | `CHAR(36) NOT NULL FK` | `idOrganization: string` | Tenant. |
| `category_id` | `CHAR(36) NULL FK -> service_categories.id` | `categoryId?: string \| null` | Categoría normalizada (el DTO también puede devolver `category?: string` con el nombre resuelto). |
| `name` | `VARCHAR(150) NOT NULL` | `name: string` | Nombre único activo por organización. |
| `description` | `TEXT NULL` | `description?: string` | Descripción del servicio. |
| `price` | `DECIMAL(12,2) NOT NULL CHECK (>= 0)` | `price: number` | Precio base (la moneda `currency` se hereda de `organizations.default_currency`). |
| `discount_percent` | `DECIMAL(5,2) NOT NULL DEFAULT 0.00 CHECK (0..100)` | `discountPercent: number` | Porcentaje de descuento (`0` = sin descuento). |
| `duration_minutes` | `SMALLINT UNSIGNED NOT NULL CHECK (1..1440)` | `durationMinutes: number` | Duración estimada en minutos (Zod valida `5..1440`). |
| `image_url` | `VARCHAR(500) NULL` | **`image?: string`** | **Renombre DTO:** `image_url ↔ image`. |
| `is_available` | `TINYINT(1) NOT NULL DEFAULT 1` | **`available: boolean`** | **Renombre DTO:** `is_available ↔ available`. |
| `created_at` / `updated_at` | `TIMESTAMP NOT NULL` | `createdAt` / `updatedAt` | Timestamps ISO 8601. |
| `deleted_at` / `is_active_row` | `TIMESTAMP` / `VIRTUAL` | *(solo backend)* | Soft delete. |

### 5.3 `service_headquarters`
**Propiedad Frontend:** `Service.idHeadquarters: string[]`.

| Columna MySQL | Tipo / Restricciones | Frontend | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `organization_id` | `CHAR(36) NOT NULL` | *(JWT)* | Consistencia multi-tenant. |
| `service_id` | `CHAR(36) PK, FK -> services` | `Service.id` | Servicio. |
| `headquarter_id` | `CHAR(36) PK, FK -> headquarters` | Elemento de `idHeadquarters[]` | Sedes donde el servicio está disponible. |
| `price_override` | `DECIMAL(12,2) NULL CHECK (>= 0)` | *(fase 2 — precio por sede)* | `NULL` = hereda `services.price`; si tiene valor, sobreescribe el precio en esa sucursal. |
| `is_available` | `TINYINT(1) NOT NULL DEFAULT 1` | *(fase 2 — pausa por sede)* | Permite pausar un servicio solo en una sede. |

### 5.4 `service_staff`
**Propiedad Frontend:** `Service.idStaff?: string[]`.

| Columna MySQL | Tipo / Restricciones | Frontend | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `organization_id` | `CHAR(36) NOT NULL` | *(JWT)* | Consistencia multi-tenant. |
| `service_id` | `CHAR(36) PK, FK -> services` | `Service.id` | Servicio. |
| `staff_id` | `CHAR(36) PK, FK -> staff` | Elemento de `idStaff[]` | Especialistas capacitados para realizar ese servicio (separado de `service_headquarters` por 4FN). |

---

## 6. Clientes y Etiquetas CRM

### 6.1 `clients`
**Interface Frontend:** `Client` (`src/types/systemTypes.ts`) · **Schema:** `AddUpdateClientSchema`.  
Los clientes pertenecen a la **organización** (cartera compartida entre sus sedes). Los campos `noShowCount`, `lastVisitAt`, `completedCount` y `nextAppointmentAt` **no son columnas**: vienen de la vista `v_client_stats`.

| Columna MySQL | Tipo / Restricciones | Frontend (`Client`) | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `id` | `CHAR(36) PK` | `id: string` | UUID del cliente. |
| `organization_id` | `CHAR(36) NOT NULL FK` | `idOrganization: string` | Tenant dueño de la cartera. |
| `preferred_headquarter_id` | `CHAR(36) NULL FK -> headquarters.id` | `preferredHeadquarterId?: string` | Sede preferida o donde se registró inicialmente (opcional). |
| `first_name` | `VARCHAR(100) NOT NULL` | **`name: string`** | **Renombre DTO:** `first_name ↔ name`. |
| `last_name` | `VARCHAR(100) NOT NULL` | `lastName: string` | Apellidos. |
| `email` | `VARCHAR(255) NULL` | `email?: string` | Opcional; único activo por organización si se captura. |
| `phone` | `VARCHAR(30) NOT NULL` | `phone: string` | Teléfono principal (obligatorio, min 8 dígitos en Zod). |
| `whatsapp` | `VARCHAR(30) NULL` | `whatsapp?: string` | Opcional (en modal se puede copiar del teléfono). |
| `birth_date` | `DATE NULL CHECK (> '1900-01-01')` | `birthDate?: string` | Formato `YYYY-MM-DD` (validado también en Zod). |
| `notes` | `TEXT NULL` | `notes?: string` | Notas u observaciones generales. |
| `status` | `ENUM('active','inactive','blocked')` | `status: StatusClient` | Estatus CRM (`STATUS_CLIENT`). |
| `created_at` / `updated_at` | `TIMESTAMP NOT NULL` | `createdAt` / `updatedAt` | Timestamps ISO 8601. |
| `deleted_at` / `is_active_row` | `TIMESTAMP` / `VIRTUAL` | *(solo backend)* | Soft delete. |

### 6.2 `tags` y 6.3 `client_tags`
**Propiedad Frontend:** `Client.tags?: string[]` (el backend hace *find-or-create* en `tags` al guardar un cliente y devuelve el arreglo de nombres de etiquetas).

| Tabla / Columna | Tipo / Restricciones | Frontend | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `tags.id` | `CHAR(36) PK` | *(interno BD)* | UUID de la etiqueta. |
| `tags.organization_id` | `CHAR(36) NOT NULL FK` | *(JWT)* | **Aislamiento:** cada organización solo ve y edita sus propias etiquetas. |
| `tags.name` | `VARCHAR(60) NOT NULL` | Elemento de `Client.tags[]` | Único por organización (`uq_tags_org_name`). |
| `tags.color` | `CHAR(7) NULL` | *(opcional UI chips)* | Color HEX (ej. `#F59E0B`). |
| `tags.created_at` | `TIMESTAMP NOT NULL` | *(auditoría)* | Fecha de creación. |
| `client_tags` (`organization_id`, `client_id`, `tag_id`) | `PK (client_id, tag_id)` | Relación N:M de `Client.tags[]` | Asigna etiquetas existentes al cliente. |

---

## 7. Citas y Carrito Multi-Servicio

### 7.1 `appointments`
**Interface Frontend:** `Appointments` (`src/types/systemTypes.ts`) · **Schema:** `AddUpdateAppointmentSchema`.  
Los totales (`durationMinutes`, `price`, `finalPrice`, `amountPaid`, `paymentStatus`) **no se guardan en esta tabla** (3FN): se obtienen desde la vista `v_appointment_summaries`.

| Columna MySQL | Tipo / Restricciones | Frontend (`Appointments`) | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `id` | `CHAR(36) PK` | `id: string` | UUID de la cita. |
| `organization_id` | `CHAR(36) NOT NULL` | `idOrganization: string` | Tenant. |
| `headquarter_id` | `CHAR(36) NOT NULL FK` | `idHeadquarter: string` | Sede donde ocurre la cita. |
| `client_id` | `CHAR(36) NOT NULL FK` | `idClient: string` | Cliente agendado. |
| `staff_id` | `CHAR(36) NOT NULL FK` | `idStaff: string` | Colaborador asignado (trigger valida que pertenezca a la sede y sin empalmes). |
| `status` | `ENUM('pending','confirmed','in_progress','completed','cancelled','no_show','rescheduled')` | `status: StatusAppointment` | Estatus de la cita (`STATUS_APPOINTMENT`). |
| `source` | `ENUM('admin','web','whatsapp','phone','walk_in')` | `source?: AppointmentSource` | Canal de reserva (`APPOINTMENT_SOURCE`). |
| `start_at` | `DATETIME NOT NULL` | `startAt: string` | Inicio UTC en ISO 8601. |
| `end_at` | `DATETIME NULL CHECK (> start_at)` | `endAt?: string` | Fin UTC opcional (`NULL` = hora abierta: *"10:00 - xx:xx (No especificada)"*). |
| `currency` | `CHAR(3) NOT NULL DEFAULT 'MXN'` | `currency?: string` | Snapshot de la moneda al momento de agendar. |
| `discount_percent` | `DECIMAL(5,2) NOT NULL DEFAULT 0.00 CHECK (0..100)` | `discountPercent?: number` | Descuento global adicional sobre la cita (en v1 el front envía `0` porque el descuento se aplica por servicio). |
| `notes` | `TEXT NULL` | `notes?: string` | Notas operativas de la cita. |
| `cancellation_reason` | `VARCHAR(500) NULL` | `cancellationReason?: string` | Motivo (CHECK obliga que sea `NULL` si `status <> 'cancelled'`). |
| `cancelled_at` | `DATETIME NULL` | `cancelledAt?: string \| null` | Timestamp UTC de cancelación (gestionado automáticamente por trigger). |
| `rescheduled_from_id` | `CHAR(36) NULL FK -> appointments.id` | `rescheduledFromId?: string \| null` | Referencia a la cita original si proviene de una reprogramación. |
| `reminder_sent_at` | `DATETIME NULL` | `reminderSentAt?: string \| null` | Cuándo se envió el último recordatorio. |
| `created_by_staff_id` | `CHAR(36) NULL FK -> staff.id` | `createdByStaffId?: string \| null` | Colaborador que agendó la cita (del JWT). |
| `created_at` / `updated_at` | `TIMESTAMP NOT NULL` | `createdAt` / `updatedAt` | Timestamps ISO 8601. |

### 7.2 `appointment_services`
**Interface Frontend:** `Appointments.services: AppointmentServiceItem[]` (`src/types/systemTypes.ts`) · **Schema:** `AppointmentServiceItemSchema`.  
Carrito interno multi-servicio con **snapshots inmutables** para proteger el histórico financiero.

| Columna MySQL | Tipo / Restricciones | Frontend (`AppointmentServiceItem`) | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `id` | `CHAR(36) PK` | *(interno BD)* | UUID del renglón. |
| `organization_id` / `appointment_id` | `CHAR(36) NOT NULL FK` | `Appointments.id` | Cita padre (`ON DELETE CASCADE`). |
| `service_id` | `CHAR(36) NOT NULL FK -> services` | `idService: string` | Único por cita (`uq_appointment_services_apt_srv`): repetir servicio incrementa `quantity`. |
| `service_name` | `VARCHAR(150) NOT NULL` | **`name: string`** | **Snapshot histórico** del nombre al agendar. |
| `quantity` | `SMALLINT UNSIGNED NOT NULL CHECK (1..100)` | `quantity: number` | Cantidad solicitada (validada `1..100` en Zod y MySQL). |
| `unit_price` | `DECIMAL(12,2) NOT NULL CHECK (>= 0)` | **`price: number`** | **Snapshot histórico** del precio unitario resuelto en servidor. |
| `unit_duration_minutes` | `SMALLINT UNSIGNED NOT NULL CHECK (> 0)` | **`durationMinutes: number`** | **Snapshot histórico** de duración unitaria. |
| `discount_percent` | `DECIMAL(5,2) NOT NULL CHECK (0..100)` | `discountPercent: number` | **Snapshot histórico** del descuento del servicio. |
| `line_duration_minutes` | `INT UNSIGNED GENERATED STORED` | *(usado en suma total)* | Calculado automáticamente por MySQL: `unit_duration_minutes * quantity`. |
| `line_total` | `DECIMAL(12,2) GENERATED STORED` | **`finalPrice: number`** | Calculado automáticamente por MySQL: `ROUND(unit_price * quantity * (1 - discount_percent / 100), 2)`. |
| `created_at` | `TIMESTAMP NOT NULL` | *(auditoría)* | Fecha de inserción en el carrito. |

---

## 8. Expediente Digital y Adjuntos

### 8.1 `client_history`
**Interface Frontend:** `ClientHistory` (`src/types/systemTypes.ts`) · **Schema:** `AddClientHistorySchema` · **UI:** `ClientProfile.tsx`.

| Columna MySQL | Tipo / Restricciones | Frontend (`ClientHistory`) | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `id` | `CHAR(36) PK` | `id: string` | UUID del registro en expediente. |
| `organization_id` | `CHAR(36) NOT NULL` | `idOrganization: string` | Tenant. |
| `headquarter_id` | `CHAR(36) NOT NULL FK` | `idHeadquarter: string` | Sede donde se realizó la atención. |
| `client_id` | `CHAR(36) NOT NULL FK` | `idClient: string` | Cliente dueño del expediente. |
| `staff_id` | `CHAR(36) NOT NULL FK` | `idStaff: string` | Colaborador que atendió / registró. |
| `appointment_id` | `CHAR(36) NULL FK -> appointments.id` | `idAppointment?: string` | Cita vinculada (opcional; al darle clic en el perfil carga el detalle). |
| `service_id` | `CHAR(36) NULL FK -> services.id` | `idService?: string` | Servicio principal realizado (opcional si es nota manual). |
| `title` | `VARCHAR(180) NOT NULL` | `title: string` | Título o resumen corto. |
| `description` | `TEXT NOT NULL` | `description: string` | Descripción detallada de lo realizado. |
| `notes` | `TEXT NULL` | `notes?: string` | Notas adicionales opcionales. |
| `next_visit_recommendation` | `DATE NULL` | `nextVisitRecommendation?: string` | Fecha `YYYY-MM-DD` (alimenta `PendingFollowupsCard` del Dashboard). |
| `performed_at` | `DATETIME NOT NULL` | `performedAt: string` | Fecha/hora real de la atención (UTC). |
| `created_at` / `updated_at` | `TIMESTAMP NOT NULL` | `createdAt` / `updatedAt` | Timestamps ISO 8601. |

### 8.2 `client_history_attachments`
**Interface Frontend:** `ClientHistoryAttachment` (`ClientHistory.attachments?: ClientHistoryAttachment[]` y `ClientHistory.images?: string[]`).

| Columna MySQL | Tipo / Restricciones | Frontend (`ClientHistoryAttachment`) | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `id` | `CHAR(36) PK` | `id: string` | UUID del archivo adjunto. |
| `organization_id` / `client_history_id` | `CHAR(36) NOT NULL FK` | `ClientHistory.id` | Registro padre (`ON DELETE CASCADE`). |
| `file_url` | `VARCHAR(500) NOT NULL` | `fileUrl: string` (y `images[]`) | URL en storage externo (S3 / R2 / Cloudinary). |
| `mime_type` | `VARCHAR(100) NULL` | `mimeType?: string` | Ej. `image/jpeg`, `image/webp`, `application/pdf`. |
| `caption` | `VARCHAR(255) NULL` | `caption?: string` | Pie de foto o etiqueta opcional. |
| `sort_order` | `SMALLINT UNSIGNED NOT NULL DEFAULT 0` | `sortOrder: number` | Orden en galería. |
| `created_at` | `TIMESTAMP NOT NULL` | *(auditoría)* | Fecha de subida. |

---

## 9. Finanzas

### 9.1 `payments`
**Interface Frontend:** `Payment` (`src/types/systemTypes.ts`) · **UI:** Panel de cobros/reembolsos en `AppointmentsDetailModal.tsx` y anticipo inicial en `AddOrEditAppointmentsModal.tsx`.

| Columna MySQL | Tipo / Restricciones | Frontend (`Payment`) | Descripción / Nota |
| :--- | :--- | :--- | :--- |
| `id` | `CHAR(36) PK` | `id: string` | UUID del movimiento. |
| `organization_id` | `CHAR(36) NOT NULL` | `idOrganization: string` | Tenant. |
| `appointment_id` | `CHAR(36) NOT NULL FK -> appointments` | `idAppointment: string` | Cita asociada (`ON DELETE RESTRICT`). |
| `kind` | `ENUM('payment','refund')` | `kind: PaymentKind` | `'payment'` suma ingresos; `'refund'` resta (`PAYMENT_KIND`). |
| `method` | `ENUM('cash','card','transfer','other')` | `method: PaymentMethod` | Método de pago (`PAYMENT_METHOD`). |
| `amount` | `DECIMAL(12,2) NOT NULL CHECK (> 0)` | `amount: number` | Siempre positivo; `kind` define el signo contable. |
| `currency` | `CHAR(3) NOT NULL DEFAULT 'MXN'` | `currency: string` | Moneda ISO-4217. |
| `reference` | `VARCHAR(120) NULL` | `reference?: string` | Folio de terminal o transferencia bancaria. |
| `notes` | `VARCHAR(500) NULL` | `notes?: string` | Observación (ej. *"Anticipo de reserva"*). |
| `paid_at` | `DATETIME NOT NULL` | `paidAt: string` | Fecha/hora real de cobro/reembolso (UTC). |
| `received_by_staff_id` | `CHAR(36) NULL FK -> staff.id` | `receivedByStaffId?: string \| null` | Colaborador que recibió el pago. |
| `created_at` | `TIMESTAMP NOT NULL` | `createdAt: string` | Timestamp de registro. |

---

## 10. Las 5 Vistas Derivadas

Estas vistas evitan duplicar datos calculados (3FN) y alimentan directamente los campos derivados del frontend:

| Vista MySQL | Columnas clave | Qué alimenta en el Frontend |
| :--- | :--- | :--- |
| **`v_staff_effective_permissions`** | `organization_id`, `staff_id`, `code` | `UserSystem.permissions[]` y `Staff.permissions[]` (rol base − revocados + concedidos). |
| **`v_staff_current_status`** | `staff_id`, `employment_status`, `current_time_off`, `effective_status` | `Staff.effectiveStatus`, badges en `StaffTable`, métricas de personal y KPI `staffWorkingToday` del Dashboard. |
| **`v_client_stats`** | `client_id`, `completed_count`, `no_show_count`, `last_visit_at`, `next_appointment_at` | Campos solo lectura de `Client` (`completedCount`, `noShowCount`, `lastVisitAt`, `nextAppointmentAt`) y métricas de clientes. |
| **`v_appointment_summaries`** | `appointment_id`, `duration_minutes`, `subtotal`, `discount_percent`, `final_price`, `amount_paid`, `payment_status` | Totales y estatus financiero de `Appointments` (`durationMinutes`, `price`, `finalPrice`, `amountPaid`, `paymentStatus`). |
| **`v_revenue_by_day`** | `organization_id`, `headquarter_id`, `revenue_day`, `currency`, `net_amount`, `payments_count`, `refunds_count` | KPI `paidRevenue`, `IncomeSummaryTable` (`Hoy / Semana / Mes / Año`) y `MultiHeadquartersSummary` del Dashboard. |

---

## 11. Resumen Rápido de Mapeos Especiales para el Backend (DTOs)

Lista de los únicos puntos donde el DTO no es un simple `snake_case → camelCase`:

1. **Renombres de columna:**
   - `staff.first_name`, `clients.first_name` ↔ `name`
   - `headquarters.image_url`, `staff.image_url`, `services.image_url` ↔ `image`
   - `services.is_available` ↔ `available`
   - `appointment_services.service_name` ↔ `name`, `unit_price` ↔ `price`, `unit_duration_minutes` ↔ `durationMinutes`, `line_total` ↔ `finalPrice`
2. **Conversiones de valor:**
   - `staff.role_id` (UUID) ↔ `role` (`roles.code`: `'administrator' | 'employee' | 'receptionist'`)
   - `staff.email_verified_at` (`DATETIME | NULL`) → `emailVerified: boolean`
   - `DaySchedule[]` (`monday..sunday` + `breakStartTime`/`breakEndTime`) ↔ filas en `headquarter_business_hours` / `staff_working_hours` (`day_of_week 1..7`, dividiendo receso en 2 bloques)
   - `headquarters.slug`: si llega vacío en `POST /headquarters`, autogenerarlo desde `name` garantizando unicidad en la organización.
3. **Reglas de seguridad / servidor:**
   - `staff.password_hash`: **nunca** devolverlo en respuestas; en `PATCH /staff/:id` no sobreescribir contraseña (usar endpoint dedicado de cambio de contraseña).
   - `appointment_services`: al crear/editar cita, el servidor debe tomar `unit_price`, `unit_duration_minutes`, `discount_percent` y `service_name` desde la tabla `services` (o `service_headquarters.price_override`), **sin confiar en precios enviados por el cliente**.
