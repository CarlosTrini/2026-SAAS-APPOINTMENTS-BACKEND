# MASTER PROMPT — Construcción del Backend (`admin-appointments-api`)

> **Instrucción inicial para `🟣 orchestrator`:**
> Lee primero `AGENTS.md`, `.agents/rules/backend-standards.md` y los perfiles en `.agents/agents/`.
> Ejecuta este plan **estrictamente un paso a la vez**, comenzando por el **Paso 0**.
> En CADA paso debes ejecutar el ciclo completo:
> 1. `🟣 [ORCHESTRATOR]` define el alcance del paso y delega a `🔵 [IMPLEMENTER]`.
> 2. `🔵 [IMPLEMENTER]` implementa en `src/` (y config) y valida `npx tsc --noEmit`.
> 3. `🟢 [TESTER]` crea únicamente los tests necesarios en `test/` y ejecuta Jest hasta obtener 100% PASS.
> 4. `🟡 [REVIEWER]` audita en modo solo lectura y emite `APPROVED` o `CHANGES_REQUESTED`.
> 5. Si hay hallazgos, regresas a `🔵 [IMPLEMENTER]` → `🟢 [TESTER]` → `🟡 [REVIEWER]` hasta aprobar.
> 6. **DETENTE al terminar el paso**, muestra tu reporte estructurado y **PREGUNTA explícitamente al usuario**:
>    *"¿Aprobamos el Paso N y continuamos con el Paso N+1?"*
>    **NUNCA avances al siguiente paso sin la confirmación del usuario.**

---

## Arquitectura Global del Repositorio NestJS

```text
src/
├── main.ts
├── app.module.ts
├── config/
│   ├── env.schema.ts                 # Validación Zod de variables de entorno
│   ├── database.config.ts            # Configuración TypeORM + MySQL 8.0+
│   └── swagger.config.ts             # OpenAPI Bearer Auth en /api/docs
├── common/
│   ├── constants/
│   │   ├── permissions.constant.ts   # Los 21 SystemPermission + roles de sistema
│   │   └── pagination.constant.ts
│   ├── decorators/
│   │   ├── current-user.decorator.ts # @CurrentUser() extrae JwtPayload
│   │   ├── public.decorator.ts       # @Public() omite JwtAuthGuard
│   │   └── require-permissions.decorator.ts # @RequirePermissions(...)
│   ├── dtos/
│   │   ├── pagination-query.dto.ts   # page, limit, search
│   │   └── paginated-response.dto.ts # ResponseDataPaginated<T>
│   ├── filters/
│   │   └── http-exception.filter.ts  # Formato homogéneo de errores HTTP
│   ├── guards/
│   │   ├── jwt-auth.guard.ts         # Valida Bearer JWT (respeta @Public)
│   │   └── permissions.guard.ts      # Valida permisos efectivos desde v_staff_effective_permissions
│   ├── types/
│   │   └── jwt-payload.ts            # { sub, organizationId, role, email }
│   └── utils/
│       ├── pagination.util.ts        # Construye ResponseDataPaginated<T>
│       └── schedule-mapper.util.ts   # Convierte DaySchedule[] ↔ filas slot_index 0/1
└── modules/
    ├── auth/
    ├── organizations/
    ├── headquarters/
    ├── staff/
    ├── profile/
    ├── services/
    ├── clients/
    ├── appointments/
    └── dashboard/
```

Cada módulo en `src/modules/<nombre>/` sigue la estructura estándar:
`controllers/`, `services/`, `repositories/`, `entities/`, `dtos/`, `types/`, `utils/`.
**Regla:** un módulo solo exporta `services` (nunca `repositories` ni `entities`), sin barrel files `index.ts`.

---

## PASO 0 — Bootstrap del Proyecto, Infraestructura Core y Conexión MySQL

### Alcance (`🔵 Implementer`)
1. Configurar `tsconfig.json` con path aliases: `@config/*`, `@common/*`, `@modules/*` y `strict: true`.
2. Crear `src/config/env.schema.ts` con **Zod** validando:
   - `NODE_ENV`, `PORT`, `FRONTEND_URL`
   - `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
   - `JWT_SECRET`, `JWT_EXPIRES_IN`, `JWT_ACTION_EXPIRES_IN` (15m–30m para reset/verify)
   - `THROTTLE_TTL`, `THROTTLE_LIMIT`
3. Crear `.env.example` documentado con todas las variables anteriores.
4. Configurar `TypeOrmModule.forRootAsync` en `src/config/database.config.ts` (`type: 'mysql'`, `charset: 'utf8mb4'`, `timezone: 'Z'`, `synchronize: false`, `autoLoadEntities: true`).
5. Implementar en `src/common/`:
   - `HttpExceptionFilter` global (`{ statusCode, error, message, timestamp, path }`).
   - `ValidationPipe` global (`whitelist: true, forbidNonWhitelisted: true, transform: true`).
   - Decoradores `@Public()`, `@CurrentUser()`, `@RequirePermissions(...)`.
   - `PaginationQueryDto` + `buildPaginatedResponse<T>()` (formato exacto `ResponseDataPaginated<T>`).
   - `schedule-mapper.util.ts` (bidireccional: `DaySchedule[]` ↔ filas MySQL con `day_of_week` + `slot_index` 0/1 para turnos partidos con `breakStartTime`/`breakEndTime`).
   - Constantes de los 21 `SYSTEM_PERMISSIONS` y 4 roles (`owner`, `administrator`, `employee`, `receptionist`).
6. Configurar `src/main.ts`:
   - Prefijo global `/api/v1`.
   - `helmet()`, CORS con `origin: FRONTEND_URL` y `credentials: true`.
   - Swagger en `/api/docs` con `addBearerAuth()`.
   - `GET /api/v1/health` (`@Public()`) que verifique conexión a MySQL (`SELECT 1`).

### Tests Requeridos (`🟢 Tester` en `test/`)
- `test/unit/common/schedule-mapper.util.spec.ts`: turnos continuos, turnos partidos con break y días inactivos.
- `test/unit/common/pagination.util.spec.ts`: cálculo de `totalPages`, `hasNextPage`, `hasPrevPage`, `prevPage`, `nextPage`.
- `test/integration/health.controller.spec.ts`: respuesta `200` en `/api/v1/health`.

### Gate de Cierre
- `tsc --noEmit` en verde, tests 100% PASS, `🟡 Reviewer` = `APPROVED`.
- **Detenerse y preguntar al usuario si continuamos al Paso 1.**

---

## PASO 1 — Autenticación, Registro SaaS (Owner) y Recuperación de Contraseña (`auth`)

### Tablas Involucradas
`organizations`, `headquarters`, `headquarter_business_hours`, `staff`, `staff_headquarters`, `staff_working_hours`, `roles`, `v_staff_effective_permissions`.

### Alcance (`🔵 Implementer`)
1. **Guards y Estrategia:**
   - `JwtStrategy` (`passport-jwt`, extrae Bearer token o cookie `auth_token`).
   - `JwtAuthGuard` (respeta `@Public()`).
   - `PermissionsGuard` (consulta permisos efectivos del colaborador desde `v_staff_effective_permissions` y valida `@RequirePermissions(...)`).
2. **Endpoints en `AuthController` (`/api/v1/auth`):**
   - `POST /auth/login` (`@Public()`, rate-limited):
     - DTO: `{ email, password }`.
     - Busca en `staff` (`email`, `deleted_at IS NULL`), valida `password_hash` con `argon2`/`bcrypt`, valida `status === 'active'` (si no, `401`).
     - Actualiza `last_sign_in_at = NOW()`.
     - Resuelve `idHeadquarters` (si `owner`/`administrator`, todas las sedes activas de la org o sus asignadas; si no, `staff_headquarters`), permisos efectivos (`v_staff_effective_permissions`) y la `Organization`.
     - Retorna `AuthLoginResponse`: `{ user: UserSystem, organization: Organization }`.
   - `POST /auth/register` (`@Public()`, rate-limited):
     - DTO `AuthRegisterPayload`: `name, lastName, email, phone, password, organizationName, countryCode, defaultCurrency, defaultTimezone, headquarterName, headquarterAddress, headquarterCity, headquarterState`.
     - **Transacción atómica (`dataSource.transaction`)**:
       1. Verifica unicidad de `email` en `staff` (`deleted_at IS NULL`) → si existe, `409 Conflict`.
       2. Crea `organizations` (`status: 'trial'`, `slug` único).
       3. Crea `headquarters` (`is_main: true`, `status: 'active'`, `timezone: defaultTimezone`) + `headquarter_business_hours` (L-S 09:00-18:00 con break 14:00-15:00).
       4. Obtiene el `role_id` del rol de sistema `owner`.
       5. Crea `staff` con `role_id = owner`, `password_hash`, `status: 'active'`, `email_verified_at: null`, `job_position: 'Propietario'` + `staff_headquarters` + `staff_working_hours`.
     - Retorna `AuthRegisterResponse`: `{ user: UserSystem, organization, headquarter }` (con JWT listo para entrar al panel).
   - `POST /auth/forgot-password` (`@Public()`, rate-limited):
     - DTO: `{ email }`.
     - Genera JWT stateless de corta duración (`purpose: 'password_reset'`, firmado con `JWT_SECRET + staff.passwordHash`).
     - Responde siempre mensaje genérico (no revela si el correo existe). En `NODE_ENV !== 'production'` puede loguear el token/link en Logger para pruebas locales.
   - `POST /auth/reset-password` (`@Public()`, rate-limited):
     - DTO: `{ token, password }`.
     - Decodifica `sub` del token, busca `staff`, verifica la firma con `JWT_SECRET + staff.passwordHash` y `purpose === 'password_reset'`.
     - Actualiza `password_hash` (lo que invalida automáticamente ese token).
     - Retorna `{ message }`.
   - `POST /auth/verify-email` (`@Public()` o autenticado según token):
     - Valida JWT `purpose: 'verify_email'` y actualiza `staff.email_verified_at = NOW()`.

### Tests Requeridos (`🟢 Tester` en `test/`)
- Unit: `LoginService` (credenciales válidas, password incorrecto, staff inactivo), `RegisterOrganizationService` (transacción completa crea org + sede matriz + owner, email duplicado `409`), `ResetPasswordService` (token válido, token ya usado tras cambio de password, token expirado).
- Integration: `AuthController` (validación DTO `400`, login `200` sin `passwordHash`, `401` en ruta protegida sin token, `403` sin permiso).

### Gate de Cierre
- `tsc --noEmit` OK, tests 100% PASS, `🟡 Reviewer` = `APPROVED`.
- **Detenerse y preguntar al usuario si continuamos al Paso 2.**

---

## PASO 2 — Organizaciones y Sedes (`organizations` + `headquarters`)

### Tablas Involucradas
`organizations`, `headquarters`, `headquarter_business_hours`, `headquarter_closures`, `staff_headquarters`.

### Alcance (`🔵 Implementer`)
1. **Módulo `organizations`:**
   - `GET /api/v1/organizations/current`: retorna la organización del `user.organizationId`.
   - `PATCH /api/v1/organizations/current` (`@RequirePermissions('headquarters:update')` o rol `owner`/`administrator`): actualiza `name`, `legalName`, `taxId`, `email`, `phone`, `logoUrl`, `defaultCurrency`, `defaultTimezone`, `countryCode`.
2. **Módulo `headquarters`:**
   - `GET /api/v1/headquarters` (`@RequirePermissions('headquarters:read')`): soporta filtro por `ids` (para el Overlay) o lista paginada/completa de las sedes de la organización (si no es `owner`/`administrator`, restringido a `staff_headquarters`). Incluye `schedules: DaySchedule[]`.
   - `GET /api/v1/headquarters/:id` (`@RequirePermissions('headquarters:read')`): detalle de sede con `schedules: DaySchedule[]`.
   - `POST /api/v1/headquarters` (`@RequirePermissions('headquarters:create')`): crea sede + `headquarter_business_hours` en transacción; vincula automáticamente al creador en `staff_headquarters`.
   - `PATCH /api/v1/headquarters/:id` (`@RequirePermissions('headquarters:update')`): actualiza sede y reemplaza `headquarter_business_hours` en transacción.
   - `DELETE /api/v1/headquarters/:id` (`@RequirePermissions('headquarters:delete')`): soft delete (`deleted_at = NOW()`). Impedir borrar si es la única sede activa de la organización (`400 BadRequest`).
   - **Cierres excepcionales (`headquarter_closures`):**
     - `GET /api/v1/headquarters/:id/closures` (`@RequirePermissions('headquarters:read')`)
     - `POST /api/v1/headquarters/:id/closures` (`@RequirePermissions('headquarters:update')`): valida `endsAt > startsAt`.
     - `DELETE /api/v1/headquarters/:id/closures/:closureId` (`@RequirePermissions('headquarters:update')`)

### Tests Requeridos (`🟢 Tester` en `test/`)
- Unit: creación/edición de sede con mapeo de `schedules`, bloqueo al eliminar última sede activa, validación de rango en `closures` (`endsAt > startsAt`), aislamiento cross-tenant (`404`).
- Integration: `HeadquartersController` (`401`, `403`, `200`/`201`).

### Gate de Cierre
- `tsc --noEmit` OK, tests 100% PASS, `🟡 Reviewer` = `APPROVED`.
- **Detenerse y preguntar al usuario si continuamos al Paso 3.**

---

## PASO 3 — Personal, Roles, Permisos y Ausencias (`staff`)

### Tablas Involucradas
`staff`, `roles`, `permissions`, `role_permissions`, `staff_headquarters`, `staff_working_hours`, `staff_time_off`, `staff_permissions`, `v_staff_effective_permissions`, `v_staff_current_status`.

### Alcance (`🔵 Implementer`)
1. **Endpoints en `StaffController` (`/api/v1/staff`):**
   - `GET /api/v1/staff` (`@RequirePermissions('staff:read')`): paginado (`page`, `limit`, `search`, `idHeadquarter`, `role`, `status`). Enriquecido con `effectiveStatus` y `currentTimeOff` (desde `v_staff_current_status`), `idHeadquarters[]`, `permissions[]` y `schedules: DaySchedule[]`.
   - `GET /api/v1/staff/metrics` (`@RequirePermissions('staff:read')`): métricas (`total`, `active`, `inactive`, `onLeave`, `byRole`).
   - `GET /api/v1/staff/:id` (`@RequirePermissions('staff:read')`): detalle completo (sin `passwordHash`).
   - `POST /api/v1/staff` (`@RequirePermissions('staff:create')`): en transacción crea `staff` (si viene `password`, hashea; si no, `password_hash = null`), `staff_headquarters` (valida que todas las sedes pertenezcan a `user.organizationId`), `staff_working_hours` y overrides en `staff_permissions` (diferencia contra los permisos base del rol).
   - `PATCH /api/v1/staff/:id` (`@RequirePermissions('staff:update')`): actualiza datos, sedes, horarios y diff de `staff_permissions` en transacción. Si `password` viene vacío/undefined, NO sobreescribe `password_hash`.
   - `DELETE /api/v1/staff/:id` (`@RequirePermissions('staff:delete')`): soft delete; impedir que un usuario se elimine a sí mismo (`400`).
   - **Ausencias (`staff_time_off`):**
     - `GET /api/v1/staff/:id/time-off` (`@RequirePermissions('staff:read')`)
     - `POST /api/v1/staff/:id/time-off` (`@RequirePermissions('staff:update')`): valida `endsAt > startsAt` y tipo en `TIME_OFF_TYPE`.
     - `DELETE /api/v1/staff/:id/time-off/:timeOffId` (`@RequirePermissions('staff:update')`)

### Tests Requeridos (`🟢 Tester` en `test/`)
- Unit: creación de staff con cálculo de diff en `staff_permissions` (`grant`/`revoke`), protección contra auto-eliminación, preservación de `passwordHash` cuando `password` viene vacío, validación de sedes cross-tenant.
- Integration: `StaffController` verificando que nunca se retorne `passwordHash` y que RBAC bloquee sin permiso.

### Gate de Cierre
- `tsc --noEmit` OK, tests 100% PASS, `🟡 Reviewer` = `APPROVED`.
- **Detenerse y preguntar al usuario si continuamos al Paso 4.**

---

## PASO 4 — Perfil del Colaborador Autenticado (`profile`)

### Tablas Involucradas
`staff`, `organizations`, `headquarters`, `v_staff_current_status`.

### Alcance (`🔵 Implementer`)
1. **Endpoints en `ProfileController` (`/api/v1/profile`) — requiere solo `JwtAuthGuard` (todo usuario autenticado accede a su propio perfil):**
   - `GET /api/v1/profile/me`: retorna `ProfileResponse` (datos del `staff` sin `passwordHash` + `effectiveStatus`, `currentTimeOff`, `organizationName`, `headquartersNames`).
   - `PATCH /api/v1/profile/me`:
     - Recibe payload completo del formulario de perfil, pero **por seguridad ignora/bloquea cualquier intento de modificar `role`, `permissions`, `status`, `idHeadquarters`, `idOrganization`, `jobPosition` o `emailVerified`**.
     - Actualiza únicamente campos editables propios (`name`, `lastName`, `email`, `phone`, `emergencyContactName`, `emergencyContactPhone`, `street`, `city`, `state`, `zipCode`, `countryCode`, y opcionalmente `password` si viene con mínimo 8 caracteres).
     - Si cambia el `email`, valida unicidad y marca `email_verified_at = null`.
   - `POST /api/v1/profile/me/verify-email`: genera JWT stateless `purpose: 'verify_email'` (y/o confirma según flujo configurado) para verificar el correo del usuario autenticado.
   - `POST /api/v1/profile/me/avatar`: actualiza `staff.image_url` (acepta upload multipart validando MIME `image/jpeg|png|webp` y límite 2 MB, o URL validada) y retorna `ProfileResponse`.

### Tests Requeridos (`🟢 Tester` en `test/`)
- Unit: intento de escalación de privilegios en `PATCH /profile/me` (mandar `role: 'owner'` o `permissions: [...]` NO modifica el rol ni los permisos), cambio de email reinicia `emailVerified = false`, cambio opcional de password actualiza `passwordHash`.
- Integration: `ProfileController` (`401` sin JWT, `200` con JWT).

### Gate de Cierre
- `tsc --noEmit` OK, tests 100% PASS, `🟡 Reviewer` = `APPROVED`.
- **Detenerse y preguntar al usuario si continuamos al Paso 5.**

---

## PASO 5 — Servicios, Categorías y Precios por Sede (`services`)

### Tablas Involucradas
`service_categories`, `services`, `service_headquarters`, `service_staff`.

### Alcance (`🔵 Implementer`)
1. **Categorías (`/api/v1/services/categories`):**
   - `GET /api/v1/services/categories` (`@RequirePermissions('services:read')`): categorías activas de la organización.
   - `POST /api/v1/services/categories` (`@RequirePermissions('services:create')`): crea categoría (`slug` único por organización, `409` si duplica nombre).
2. **Servicios (`/api/v1/services`):**
   - `GET /api/v1/services` (`@RequirePermissions('services:read')`): paginado con filtros `idHeadquarter`, `categoryId`, `isAvailable`, `search`. Incluye `idHeadquarters[]`, `idStaff[]`, `priceOverrides: Record<string, number>` y `categoryName`.
   - `GET /api/v1/services/metrics` (`@RequirePermissions('services:read')`): retorna `ServiceMetrics`.
   - `GET /api/v1/services/:id` (`@RequirePermissions('services:read')`)
   - `POST /api/v1/services` (`@RequirePermissions('services:create')`): valida `durationMinutes` (`5..1440`), `price >= 0`, `discountPercent` (`0..100`). En transacción inserta `services`, `service_headquarters` (con `price_override` opcional por sede) y `service_staff`.
   - `PATCH /api/v1/services/:id` (`@RequirePermissions('services:update')`): actualiza servicio + relaciones `service_headquarters` y `service_staff` en transacción.
   - `DELETE /api/v1/services/:id` (`@RequirePermissions('services:delete')`): soft delete.

### Tests Requeridos (`🟢 Tester` en `test/`)
- Unit: validaciones de `durationMinutes` (5..1440) y `discountPercent` (0..100), persistencia de `priceOverrides` por sede, unicidad de categoría por organización.
- Integration: `ServicesController` (RBAC + paginación + filtros por sede).

### Gate de Cierre
- `tsc --noEmit` OK, tests 100% PASS, `🟡 Reviewer` = `APPROVED`.
- **Detenerse y preguntar al usuario si continuamos al Paso 6.**

---

## PASO 6 — Clientes, Etiquetas (Tags) y Expediente Clínico/Operativo (`clients`)

### Tablas Involucradas
`clients`, `tags`, `client_tags`, `client_history`, `client_history_attachments`, `v_client_stats`.

### Alcance (`🔵 Implementer`)
1. **Tags (`/api/v1/clients/tags`):**
   - `GET /api/v1/clients/tags` (`@RequirePermissions('clients:read')`): lista de tags existentes de la organización (para autocompletado en el front).
2. **Clientes (`/api/v1/clients`):**
   - `GET /api/v1/clients` (`@RequirePermissions('clients:read')`): paginado con `search`, `status`, `tag`, `idHeadquarter`. Enriquecido con `tags: string[]` y estadísticas desde `v_client_stats` (`completedCount`, `noShowCount`, `lastVisitAt`, `nextAppointmentAt`).
   - `GET /api/v1/clients/:id` (`@RequirePermissions('clients:read')`): detalle del cliente con `tags` y `v_client_stats`.
   - `POST /api/v1/clients` (`@RequirePermissions('clients:create')`): valida `birthDate > '1900-01-01'` (si viene). En transacción crea `clients` y hace upsert de `tags` (normalizados por organización) + `client_tags`.
   - `PATCH /api/v1/clients/:id` (`@RequirePermissions('clients:update')`): actualiza cliente y sincroniza `client_tags` en transacción.
   - `DELETE /api/v1/clients/:id` (`@RequirePermissions('clients:delete')`): soft delete.
3. **Expediente / Historial (`/api/v1/clients/:id/history`):**
   - `GET /api/v1/clients/:id/history` (`@RequirePermissions('clients:read')`): listado cronológico descendente con `attachments[]` y nombre del `staff` que atendió.
   - `POST /api/v1/clients/:id/history` (`@RequirePermissions('clients:update')`): crea `client_history` + `client_history_attachments[]` en transacción (soporta `idAppointment` opcional vinculado a una cita completada).
   - `DELETE /api/v1/clients/:id/history/:historyId` (`@RequirePermissions('clients:update')`): soft delete del registro de expediente.

### Tests Requeridos (`🟢 Tester` en `test/`)
- Unit: upsert idempotente de `tags` sin duplicados dentro de la misma organización, aislamiento de tags entre organizaciones, creación de registro en expediente con `attachments`, validación de `birthDate`.
- Integration: `ClientsController` (CRUD + historial + RBAC).

### Gate de Cierre
- `tsc --noEmit` OK, tests 100% PASS, `🟡 Reviewer` = `APPROVED`.
- **Detenerse y preguntar al usuario si continuamos al Paso 7.**

---

## PASO 7 — Citas (Multi-Servicio), Disponibilidad y Pagos (`appointments`)

### Tablas Involucradas
`appointments`, `appointment_services`, `payments`, `v_appointment_summaries`, `headquarter_business_hours`, `headquarter_closures`, `staff_working_hours`, `staff_time_off`.

### Alcance (`🔵 Implementer`)
1. **Reglas de Negocio Críticas:**
   - **Snapshot de servicios:** al crear o actualizar servicios de una cita (`items: [{ idService, quantity (1..100), discountPercent? }]`), el backend resuelve el `unitPrice` (respetando `service_headquarters.price_override` si existe, si no `services.price`) y `unitDurationMinutes`, y guarda el snapshot en `appointment_services`.
   - **Hora de fin opcional:** `endAt` puede ser `null` (el front soporta *"No especificada"*). Si viene `endAt`, validar `endAt > startAt`.
   - **Cálculo financiero:** `durationMinutes`, `subtotal`, `finalPrice`, `amountPaid` y `paymentStatus` siempre se derivan de `v_appointment_summaries` (nunca se confía en totales enviados por el cliente).
   - **Validación de disponibilidad (al crear/reagendar):** verificar que la sede no tenga cierre en `headquarter_closures`, que el staff no tenga ausencia en `staff_time_off` y que no exista traslape con otra cita activa (`pending`, `confirmed`, `in_progress`) del mismo staff (si `endAt` existe).
2. **Endpoints en `AppointmentsController` (`/api/v1/appointments`):**
   - `GET /api/v1/appointments` (`@RequirePermissions('appointments:read')`): paginado y para calendario (`idHeadquarter`, `idStaff`, `idClient`, `status`, `startDate`, `endDate`, `search`). Retorna `AppointmentEnriched` (con `clientName`, `clientPhone`, `staffName`, `serviceName`, `headquarterName`, `items[]`, `payments[]`, `amountPaid`, `paymentStatus`, `finalPrice`).
   - `GET /api/v1/appointments/metrics` (`@RequirePermissions('appointments:read')`): retorna `AppointmentMetrics`.
   - `GET /api/v1/appointments/:id` (`@RequirePermissions('appointments:read')`)
   - `POST /api/v1/appointments` (`@RequirePermissions('appointments:create')`): transacción crea `appointments` + `appointment_services`.
   - `PATCH /api/v1/appointments/:id` (`@RequirePermissions('appointments:update')`): actualiza fecha/hora, staff, servicios (reemplaza snapshot en transacción), notas o descuento global.
   - `PATCH /api/v1/appointments/:id/status` (`@RequirePermissions('appointments:update')`): cambia estatus (`pending | confirmed | in_progress | completed | cancelled | no_show | rescheduled`) con `cancellationReason` opcional.
   - `DELETE /api/v1/appointments/:id` (`@RequirePermissions('appointments:delete')`): soft delete.
3. **Pagos (`/api/v1/appointments/:id/payments`):**
   - `POST /api/v1/appointments/:id/payments` (`@RequirePermissions('appointments:update')`): registra `payment` o `refund` (`amount > 0`, `method`, `reference`, `notes`, `paidAt`), valida que un reembolso no exceda el monto pagado neto y retorna la cita enriquecida con `paymentStatus` recalculado.

### Tests Requeridos (`🟢 Tester` en `test/`)
- Unit: snapshot de precios con `priceOverride` por sede, cálculo de descuentos por línea y global, detección de solapamiento de citas / cierre de sede / ausencia de staff, soporte de `endAt = null`, validación de reembolso mayor a lo pagado.
- Integration: `AppointmentsController` (crear cita multi-servicio, cambiar estatus, registrar pago parcial y total, RBAC).

### Gate de Cierre
- `tsc --noEmit` OK, tests 100% PASS, `🟡 Reviewer` = `APPROVED`.
- **Detenerse y preguntar al usuario si continuamos al Paso 8.**

---

## PASO 8 — Dashboard, KPIs e Ingresos por Periodo (`dashboard`)

### Tablas y Vistas Involucradas
`v_revenue_by_day`, `v_appointment_summaries`, `v_staff_current_status`, `appointments`, `appointment_services`, `clients`, `headquarters`, `staff`.

### Alcance (`🔵 Implementer`)
1. **Endpoint principal (`GET /api/v1/dashboard/summary` — `@RequirePermissions('dashboard:read')`):**
   - Query DTO: `{ idHeadquarter?: string, preset?: 'today' | 'week' | 'month' | 'year' | 'custom', startDate?: string, endDate?: string }`.
   - Calcula siempre respetando `user.organizationId` y el `timezone` de la sede (o `organization.defaultTimezone`):
     - **KPIs del periodo:** ingresos netos del periodo + variación % contra periodo anterior, total de citas, tasa de completadas, tasa de no-show, clientes nuevos en el periodo, personal laborando hoy (`staffWorkingToday` cruzando `staff_working_hours` y `staff_time_off`).
     - **Tabla de ingresos (`incomeSummary`):** hoy, semana actual, mes actual, año actual (desde `v_revenue_by_day`).
     - **Series para gráficas:** citas por día y estatus, ingresos por día, top servicios más solicitados, comparativa por sede (cuando la organización tiene >1 sede y el usuario tiene acceso).
     - **Agenda del día / próximas citas** de la sede activa.

### Tests Requeridos (`🟢 Tester` en `test/`)
- Unit: cálculo de rangos de fecha (`today`, `week`, `month`, `year`, `custom`), variación porcentual (incluyendo periodo anterior en 0 sin `NaN`/`Infinity`), cruce de `staffWorkingToday` excluyendo personal en `staff_time_off`.
- Integration: `DashboardController` (`403` si el rol no tiene `dashboard:read`, `200` con payload completo).

### Gate de Cierre
- `tsc --noEmit` OK, tests 100% PASS, `🟡 Reviewer` = `APPROVED`.
- **Detenerse y preguntar al usuario si continuamos al Paso 9.**

---

## PASO 9 — Endurecimiento Final, Swagger Completo y Suite E2E

### Alcance (`🔵 Implementer`)
1. Verificar que **todos** los controllers y DTOs tengan decoradores Swagger completos (`@ApiTags`, `@ApiBearerAuth`, `@ApiOperation`, `@ApiResponse`, `@ApiProperty`).
2. Auditar que no existan fugas de `passwordHash`, barrel files `index.ts`, ni endpoints sin guard (excepto los `@Public()` explícitos).
3. Revisar logs estructurados (`Logger`), manejo de errores MySQL (`ER_DUP_ENTRY` → `409 Conflict`, `ER_NO_REFERENCED_ROW_2` → `400 BadRequest`) en `HttpExceptionFilter`.
4. Verificar `npm run build` sin warnings ni errores.

### Tests Requeridos (`🟢 Tester` en `test/`)
- `test/integration/e2e-smoke.spec.ts`: flujo completo end-to-end (Register Owner → Crear Sede → Crear Servicio → Crear Cliente → Crear Cita multi-servicio → Registrar Pago → Completar Cita → Agregar Expediente → Consultar Dashboard).
- Ejecutar suite completa (`npx jest --runInBand`) y reportar cobertura y totales.

### Gate de Cierre Final
- `npm run build` OK, toda la suite en `test/` 100% PASS, `🟡 Reviewer` = `APPROVED`.
- `🟣 Orchestrator` entrega el reporte final del backend listo para conectar con `NEXT_PUBLIC_API_URL` del frontend.


---

## Backend ejecutado-resultado

> Resumen comparativo de todo lo implementado realmente en `admin-appointments-api` contra el plan original (Pasos 0–9).
> **Estado final:** `npx tsc --noEmit` (0 errores), `npm run build` (0 errores), `oxlint --type-aware` (0 warnings/errors), **24 archivos de test / 150 tests PASS** (`vitest run`).

---

### utils-globals

Piezas globales y reutilizables compartidas entre todos los módulos del backend:

- `src/main.ts` — Punto de entrada: prefijo global `/api/v1`, `helmet()`, `cookieParser()`, CORS con `credentials: true`, `ValidationPipe` estricto (`whitelist`, `forbidNonWhitelisted`, `transform`), `HttpExceptionFilter` global y Swagger en `/api/docs`.
- `src/app.module.ts` — Módulo raíz que ensambla `ConfigModule` (Zod), `ThrottlerModule`, `TypeOrmModule` (MySQL) y los 10 módulos de dominio.
- `src/config/env.schema.ts` — Esquema Zod que valida variables de entorno al arrancar (falla rápido si falta alguna).
- `src/config/database.config.ts` — Fábrica de configuración TypeORM + MySQL 8.0+ (`utf8mb4`, `timezone: 'Z'`, `synchronize: false`, `autoLoadEntities: true`).
- `src/config/swagger.config.ts` — Configuración OpenAPI en `/api/docs` con autenticación Bearer JWT.
- `src/common/constants/permissions.constant.ts` — Catálogo oficial de los 21 `SYSTEM_PERMISSIONS` (`modulo:accion`) y los 4 `SYSTEM_ROLES` (`owner`, `administrator`, `employee`, `receptionist`).
- `src/common/constants/pagination.constant.ts` — Constantes por defecto de paginación (`DEFAULT_PAGE = 1`, `DEFAULT_LIMIT = 10`, `MAX_LIMIT = 100`).
- `src/common/types/jwt-payload.ts` — Tipo `JwtPayload` (`{ sub, organizationId, role, email }`) inyectado tras validar el token.
- `src/common/decorators/public.decorator.ts` — `@Public()`: marca endpoints accesibles sin JWT (ej. `/health`, `/auth/*`).
- `src/common/decorators/current-user.decorator.ts` — `@CurrentUser()`: extrae el usuario autenticado (`JwtPayload`) desde `request.user`.
- `src/common/decorators/require-permissions.decorator.ts` — `@RequirePermissions(...)`: declara los permisos RBAC requeridos por una ruta.
- `src/common/guards/jwt-auth.guard.ts` — Guard global de JWT (`AuthGuard('jwt')`) que respeta el metadato `@Public()`.
- `src/common/guards/permissions.guard.ts` — Guard RBAC que consulta `v_staff_effective_permissions` filtrando por `staff_id` y `organization_id` y lanza `403` si falta algún permiso.
- `src/common/filters/http-exception.filter.ts` — Filtro global de excepciones con formato homogéneo `{ statusCode, error, message, timestamp, path }` y mapeo seguro de errores MySQL (`ER_DUP_ENTRY` → `409`, `ER_NO_REFERENCED_ROW_2` → `400`, `ER_ROW_IS_REFERENCED_2` → `409`, `ER_CHECK_CONSTRAINT_VIOLATED` → `400`) sin exponer SQL ni stack traces.
- `src/common/dtos/pagination-query.dto.ts` — DTO reutilizable para query params `page`, `limit` y `search`.
- `src/common/dtos/paginated-response.dto.ts` — Contrato `ResponseDataPaginated<T>` (`docs`, `totalDocs`, `totalPages`, `page`, `limit`, `hasNextPage`, `hasPrevPage`, `prevPage`, `nextPage`).
- `src/common/utils/pagination.util.ts` — Helper `buildPaginatedResponse<T>()` que calcula páginas, banderas y navegación.
- `src/common/utils/schedule-mapper.util.ts` — Mapeo bidireccional `DaySchedule[]` ↔ filas MySQL (`day_of_week` ISO `1..7`, `start_time`, `end_time`: 1 fila turno continuo, 2 filas turno partido con break, 0 filas día inactivo).

---

### Paso 0 — Bootstrap del Proyecto, Infraestructura Core y Conexión MySQL

- **Archivos involucrados:**
  - `tsconfig.json` — Configuración TypeScript estricto (`nodenext`) con path aliases `@config/*`, `@common/*`, `@modules/*`.
  - `.env.example` — Plantilla documentada de variables de entorno (app, MySQL, JWT, Throttler).
  - `src/config/env.schema.ts`, `src/config/database.config.ts`, `src/config/swagger.config.ts` — Validación Zod, conexión MySQL y OpenAPI.
  - `src/common/**` — Constantes, decoradores, DTOs de paginación, `pagination.util.ts`, `schedule-mapper.util.ts` y `http-exception.filter.ts`.
  - `src/modules/health/controllers/health.controller.ts` — Expone `GET /api/v1/health` público.
  - `src/modules/health/services/check-health.service.ts` — Ejecuta `SELECT 1` contra MySQL y responde `200` o `503`.
  - `src/modules/health/dtos/health-response.dto.ts` — DTO de respuesta del health check.
  - `src/modules/health/health.module.ts` — Módulo de salud (exporta solo `CheckHealthService`).
  - `test/unit/common/schedule-mapper.util.spec.ts`, `test/unit/common/pagination.util.spec.ts`, `test/integration/health.controller.spec.ts` — Tests del Paso 0.

| file | ruta | qué hace/para qué sirve | payload para test |
|---|---|---|---|
| `src/modules/health/controllers/health.controller.ts` | `GET /api/v1/health` | Verifica disponibilidad del API y conexión activa a MySQL (`SELECT 1`). Pública (`@Public()`). | Sin body ni headers (`GET /api/v1/health`) |

---

### Paso 1 — Autenticación, Registro SaaS (Owner) y Recuperación de Contraseña (`auth`)

- **Archivos involucrados:**
  - `src/modules/auth/strategies/jwt.strategy.ts` — Estrategia Passport JWT que extrae el token desde `Authorization: Bearer` o cookie `auth_token`.
  - `src/common/guards/jwt-auth.guard.ts` y `src/common/guards/permissions.guard.ts` — Protección JWT y RBAC efectivo desde `v_staff_effective_permissions`.
  - `src/modules/auth/repositories/auth-staff.repository.ts` — Consultas de auth, roles, sedes y permisos efectivos.
  - `src/modules/auth/services/login.service.ts` — Autentica contra `staff`, valida `bcryptjs` y estado `active`, emite JWT y arma `{ user, organization }`.
  - `src/modules/auth/services/register-organization.service.ts` — Transacción atómica creando organización (`trial`), sede matriz + horarios, owner + `staff_headquarters` + `staff_working_hours`.
  - `src/modules/auth/services/forgot-password.service.ts` — Genera JWT stateless `purpose: 'password_reset'` firmado con `JWT_SECRET + staff.passwordHash` sin filtrar si el email existe.
  - `src/modules/auth/services/reset-password.service.ts` — Verifica firma stateless y actualiza `password_hash` (invalidando automáticamente el token usado).
  - `src/modules/auth/services/verify-email.service.ts` — Verifica JWT `purpose: 'verify_email'` y marca `email_verified_at`.
  - `src/modules/auth/controllers/auth.controller.ts` — Endpoints públicos `/api/v1/auth/*` con `ThrottlerGuard` y cookie `HttpOnly` `auth_token`.
  - `src/modules/auth/dtos/*.ts` y `src/modules/auth/utils/auth-mapper.util.ts` — Validación de entrada y serialización `camelCase` sin `passwordHash`.
  - `src/modules/organizations/entities/organization.entity.ts`, `src/modules/headquarters/entities/headquarter.entity.ts`, `src/modules/headquarters/entities/headquarter-business-hour.entity.ts`, `src/modules/staff/entities/role.entity.ts`, `src/modules/staff/entities/staff.entity.ts`, `src/modules/staff/entities/staff-headquarter.entity.ts`, `src/modules/staff/entities/staff-working-hour.entity.ts` — Entidades TypeORM alineadas 1:1 al DDL MySQL.
  - `test/unit/auth/*.spec.ts` y `test/integration/auth/auth.controller.spec.ts` — Tests unitarios e integración de auth y guards.

| file | ruta | qué hace/para qué sirve | payload para test |
|---|---|---|---|
| `src/modules/auth/controllers/auth.controller.ts` | `POST /api/v1/auth/login` | Inicia sesión de colaborador, actualiza `last_sign_in_at`, emite JWT + cookie `auth_token` y retorna `{ user, organization }`. | `{"email":"owner@clinic.com","password":"Password123!"}` |
| `src/modules/auth/controllers/auth.controller.ts` | `POST /api/v1/auth/register` | Registra una nueva organización SaaS, su sede matriz con horarios y su usuario `owner` en una sola transacción. | `{"name":"Ana","lastName":"López","email":"ana@clinic.com","phone":"+525512345678","password":"Password123!","organizationName":"Clínica Norte","countryCode":"MX","defaultCurrency":"MXN","defaultTimezone":"America/Mexico_City","headquarterName":"Matriz","headquarterAddress":"Av. Reforma 123","headquarterCity":"CDMX","headquarterState":"CDMX"}` |
| `src/modules/auth/controllers/auth.controller.ts` | `POST /api/v1/auth/forgot-password` | Genera token stateless de recuperación de contraseña y responde siempre mensaje genérico. | `{"email":"ana@clinic.com"}` |
| `src/modules/auth/controllers/auth.controller.ts` | `POST /api/v1/auth/reset-password` | Valida el token stateless de recuperación y actualiza la contraseña del colaborador. | `{"token":"<jwt_reset_token>","password":"NewPassword123!"}` |
| `src/modules/auth/controllers/auth.controller.ts` | `POST /api/v1/auth/verify-email` | Valida el token stateless `verify_email` y marca el correo como verificado. | `{"token":"<jwt_verify_token>"}` |

---

### Paso 2 — Organizaciones y Sedes (`organizations` + `headquarters`)

- **Archivos involucrados:**
  - `src/modules/organizations/repositories/organization.repository.ts` — Acceso a `organizations` filtrado por `organizationId` y `deletedAt IS NULL`.
  - `src/modules/organizations/services/get-current-organization.service.ts` y `update-current-organization.service.ts` — Consulta y edición de la organización del JWT.
  - `src/modules/organizations/controllers/organizations.controller.ts`, `dtos/*.ts`, `utils/organization-mapper.util.ts`, `organizations.module.ts`.
  - `src/modules/headquarters/entities/headquarter-closure.entity.ts` — Entidad `headquarter_closures`.
  - `src/modules/headquarters/repositories/headquarter.repository.ts` y `headquarter-closure.repository.ts` — Consultas multi-tenant, carga batch de horarios sin N+1 y cierres excepcionales.
  - `src/modules/headquarters/services/*.ts` (8 servicios) — Listado paginado/Overlay (`ids`), detalle, creación/edición transaccional con horarios y `staff_headquarters`, soft-delete protegiendo la última sede activa, y CRUD de cierres.
  - `src/modules/headquarters/controllers/headquarters.controller.ts`, `dtos/*.ts`, `utils/headquarter-mapper.util.ts`, `headquarters.module.ts`.
  - `test/unit/headquarters/*.spec.ts` y `test/integration/headquarters/headquarters.controller.spec.ts`.

| file | ruta | qué hace/para qué sirve | payload para test |
|---|---|---|---|
| `src/modules/organizations/controllers/organizations.controller.ts` | `GET /api/v1/organizations/current` | Retorna los datos de la organización actual extraída del JWT. | Header `Authorization: Bearer <token>` |
| `src/modules/organizations/controllers/organizations.controller.ts` | `PATCH /api/v1/organizations/current` | Actualiza datos generales/fiscales de la organización (`headquarters:update`). | `{"name":"Clínica Norte Pro","defaultCurrency":"MXN","defaultTimezone":"America/Mexico_City"}` |
| `src/modules/headquarters/controllers/headquarters.controller.ts` | `GET /api/v1/headquarters` | Lista paginada de sedes con `schedules: DaySchedule[]`; soporta `ids`, `status`, `search` (`headquarters:read`). | Query `?page=1&limit=10&status=active` |
| `src/modules/headquarters/controllers/headquarters.controller.ts` | `GET /api/v1/headquarters/:id` | Obtiene detalle de una sede y sus horarios semanales (`headquarters:read`). | Path param `:id` (UUID) |
| `src/modules/headquarters/controllers/headquarters.controller.ts` | `POST /api/v1/headquarters` | Crea sede + `headquarter_business_hours` y vincula al creador en `staff_headquarters` (`headquarters:create`). | `{"name":"Sucursal Sur","street":"Av. Insurgentes 500","city":"CDMX","state":"CDMX","zipCode":"03100","schedules":[{"dayOfWeek":"monday","isActive":true,"startTime":"09:00","endTime":"18:00","breakStartTime":"14:00","breakEndTime":"15:00"}]}` |
| `src/modules/headquarters/controllers/headquarters.controller.ts` | `PATCH /api/v1/headquarters/:id` | Actualiza sede y reemplaza sus horarios en transacción (`headquarters:update`). | `{"name":"Sucursal Sur Renovada","phone":"+525599887766"}` |
| `src/modules/headquarters/controllers/headquarters.controller.ts` | `DELETE /api/v1/headquarters/:id` | Soft-delete de sede; bloquea con `400` si es la única sede activa (`headquarters:delete`). | Path param `:id` (UUID) |
| `src/modules/headquarters/controllers/headquarters.controller.ts` | `GET /api/v1/headquarters/:id/closures` | Lista cierres excepcionales de una sede (`headquarters:read`). | Path param `:id` (UUID) |
| `src/modules/headquarters/controllers/headquarters.controller.ts` | `POST /api/v1/headquarters/:id/closures` | Registra un cierre excepcional validando `endsAt > startsAt` (`headquarters:update`). | `{"startsAt":"2026-12-25T00:00:00.000Z","endsAt":"2026-12-25T23:59:59.000Z","reason":"Navidad"}` |
| `src/modules/headquarters/controllers/headquarters.controller.ts` | `DELETE /api/v1/headquarters/:id/closures/:closureId` | Elimina un cierre excepcional de la sede (`headquarters:update`). | Path params `:id` y `:closureId` (UUID) |

---

### Paso 3 — Personal, Roles, Permisos y Ausencias (`staff`)

- **Archivos involucrados:**
  - `src/modules/staff/entities/permission.entity.ts`, `role-permission.entity.ts`, `staff-permission.entity.ts`, `staff-time-off.entity.ts` — Entidades RBAC y ausencias.
  - `src/modules/staff/repositories/staff.repository.ts` y `staff-time-off.repository.ts` — Carga batch sin N+1 de `v_staff_current_status`, `v_staff_effective_permissions`, sedes, horarios y métricas.
  - `src/modules/staff/utils/staff-permissions-diff.util.ts` y `staff-mapper.util.ts` — Cálculo puro de overrides `grant`/`revoke` contra el rol base y serialización sin `passwordHash`.
  - `src/modules/staff/services/*.ts` (9 servicios) — Paginado, métricas, detalle, creación/edición transaccional (preservando `passwordHash` si `password` viene vacío), soft-delete impidiendo auto-eliminación y CRUD de `time-off`.
  - `src/modules/staff/controllers/staff.controller.ts`, `dtos/*.ts`, `staff.module.ts`.
  - `test/unit/staff/staff.services.spec.ts` y `test/integration/staff/staff.controller.spec.ts`.

| file | ruta | qué hace/para qué sirve | payload para test |
|---|---|---|---|
| `src/modules/staff/controllers/staff.controller.ts` | `GET /api/v1/staff` | Lista paginada de personal enriquecida con `effectiveStatus`, `currentTimeOff`, sedes, permisos y horarios (`staff:read`). | Query `?page=1&limit=10&role=employee&status=active` |
| `src/modules/staff/controllers/staff.controller.ts` | `GET /api/v1/staff/metrics` | Retorna métricas agregadas (`total`, `active`, `inactive`, `onLeave`, `byRole`) (`staff:read`). | Header `Authorization: Bearer <token>` |
| `src/modules/staff/controllers/staff.controller.ts` | `GET /api/v1/staff/:id` | Detalle completo de un colaborador sin `passwordHash` (`staff:read`). | Path param `:id` (UUID) |
| `src/modules/staff/controllers/staff.controller.ts` | `POST /api/v1/staff` | Crea colaborador + sedes + horarios + diff de permisos en transacción (`staff:create`). | `{"name":"Carlos","lastName":"Ruiz","email":"carlos@clinic.com","role":"employee","idHeadquarters":["<hq_uuid>"],"permissions":["appointments:read","appointments:create"]}` |
| `src/modules/staff/controllers/staff.controller.ts` | `PATCH /api/v1/staff/:id` | Actualiza datos, sedes, horarios y overrides; si `password` viene vacío conserva el hash (`staff:update`). | `{"jobPosition":"Especialista Senior","status":"active"}` |
| `src/modules/staff/controllers/staff.controller.ts` | `DELETE /api/v1/staff/:id` | Soft-delete de colaborador; impide auto-eliminación con `400` (`staff:delete`). | Path param `:id` (UUID) |
| `src/modules/staff/controllers/staff.controller.ts` | `GET /api/v1/staff/:id/time-off` | Lista ausencias registradas de un colaborador (`staff:read`). | Path param `:id` (UUID) |
| `src/modules/staff/controllers/staff.controller.ts` | `POST /api/v1/staff/:id/time-off` | Registra ausencia (`vacation|sick|leave|day_off|training|other`) validando `endsAt > startsAt` (`staff:update`). | `{"type":"vacation","startsAt":"2026-07-01T00:00:00.000Z","endsAt":"2026-07-07T23:59:59.000Z","reason":"Vacaciones"}` |
| `src/modules/staff/controllers/staff.controller.ts` | `DELETE /api/v1/staff/:id/time-off/:timeOffId` | Elimina una ausencia del colaborador (`staff:update`). | Path params `:id` y `:timeOffId` (UUID) |

---

### Paso 4 — Perfil del Colaborador Autenticado (`profile`)

- **Archivos involucrados:**
  - `src/modules/profile/repositories/profile.repository.ts` — Consultas del perfil propio, estado efectivo, sedes y actualización restringida a campos editables.
  - `src/modules/profile/services/get-my-profile.service.ts` — Carga en paralelo el perfil completo del usuario del JWT.
  - `src/modules/profile/services/update-my-profile.service.ts` — Actualiza solo campos propios (defensa anti-escalación de privilegios, unicidad de email + reinicio de `emailVerified`, cambio opcional de password).
  - `src/modules/profile/services/request-email-verification.service.ts` — Emite JWT stateless `verify_email` (idempotente).
  - `src/modules/profile/services/update-my-avatar.service.ts` — Valida upload multipart (`image/jpeg|png|webp`, `<= 2 MB`, extensión segura desde MIME) o `imageUrl` validada.
  - `src/modules/profile/controllers/profile.controller.ts`, `dtos/*.ts`, `utils/profile-mapper.util.ts`, `profile.module.ts`.
  - `test/unit/profile/profile.services.spec.ts` y `test/integration/profile/profile.controller.spec.ts`.

| file | ruta | qué hace/para qué sirve | payload para test |
|---|---|---|---|
| `src/modules/profile/controllers/profile.controller.ts` | `GET /api/v1/profile/me` | Retorna el perfil del colaborador autenticado sin `passwordHash` (`JwtAuthGuard`). | Header `Authorization: Bearer <token>` |
| `src/modules/profile/controllers/profile.controller.ts` | `PATCH /api/v1/profile/me` | Edita solo campos propios permitidos; rechaza campos privilegiados como `role`/`permissions` (`JwtAuthGuard`). | `{"name":"Ana María","phone":"+525511223344","city":"CDMX"}` |
| `src/modules/profile/controllers/profile.controller.ts` | `POST /api/v1/profile/me/verify-email` | Solicita verificación de correo generando JWT stateless `verify_email` (`JwtAuthGuard`). | Sin body |
| `src/modules/profile/controllers/profile.controller.ts` | `POST /api/v1/profile/me/avatar` | Actualiza foto de perfil por archivo multipart (`file`) o URL (`imageUrl`) (`JwtAuthGuard`). | `{"imageUrl":"https://cdn.example.com/avatars/ana.webp"}` |

---

### Paso 5 — Servicios, Categorías y Precios por Sede (`services`)

- **Archivos involucrados:**
  - `src/modules/services/entities/service-category.entity.ts`, `service.entity.ts`, `service-headquarter.entity.ts`, `service-staff.entity.ts`.
  - `src/modules/services/repositories/service-category.repository.ts` y `service.repository.ts` — Carga batch sin N+1, validación de relaciones cross-tenant y métricas.
  - `src/modules/services/services/*.ts` (8 servicios) — Categorías (unicidad `409`), paginado con filtros, métricas, detalle, creación/edición transaccional con `priceOverrides` por sede y `service_staff`, y soft-delete.
  - `src/modules/services/controllers/services.controller.ts`, `dtos/*.ts`, `utils/service-mapper.util.ts`, `services.module.ts`.
  - `test/unit/services/services.services.spec.ts` y `test/integration/services/services.controller.spec.ts`.

| file | ruta | qué hace/para qué sirve | payload para test |
|---|---|---|---|
| `src/modules/services/controllers/services.controller.ts` | `GET /api/v1/services/categories` | Lista categorías de servicios de la organización (`services:read`). | Header `Authorization: Bearer <token>` |
| `src/modules/services/controllers/services.controller.ts` | `POST /api/v1/services/categories` | Crea una categoría validando unicidad por organización (`services:create`). | `{"name":"Estética Facial","sortOrder":1}` |
| `src/modules/services/controllers/services.controller.ts` | `GET /api/v1/services/metrics` | Retorna métricas agregadas del catálogo de servicios (`services:read`). | Header `Authorization: Bearer <token>` |
| `src/modules/services/controllers/services.controller.ts` | `GET /api/v1/services` | Lista paginada con filtros `idHeadquarter`, `categoryId`, `isAvailable`, `search` (`services:read`). | Query `?page=1&limit=10&isAvailable=true` |
| `src/modules/services/controllers/services.controller.ts` | `GET /api/v1/services/:id` | Detalle del servicio con `idHeadquarters`, `idStaff` y `priceOverrides` (`services:read`). | Path param `:id` (UUID) |
| `src/modules/services/controllers/services.controller.ts` | `POST /api/v1/services` | Crea servicio + `service_headquarters` (`priceOverrides`) + `service_staff` en transacción (`services:create`). | `{"name":"Limpieza Profunda","price":800,"discountPercent":10,"durationMinutes":60,"idHeadquarters":["<hq_uuid>"],"priceOverrides":{"<hq_uuid>":850}}` |
| `src/modules/services/controllers/services.controller.ts` | `PATCH /api/v1/services/:id` | Actualiza servicio y sincroniza sedes, overrides y especialistas (`services:update`). | `{"price":850,"discountPercent":5,"isAvailable":true}` |
| `src/modules/services/controllers/services.controller.ts` | `DELETE /api/v1/services/:id` | Soft-delete de servicio (`services:delete`). | Path param `:id` (UUID) |

---

### Paso 6 — Clientes, Etiquetas (Tags) y Expediente Clínico/Operativo (`clients`)

- **Archivos involucrados:**
  - `src/modules/clients/entities/client.entity.ts`, `tag.entity.ts`, `client-tag.entity.ts`, `client-history.entity.ts`, `client-history-attachment.entity.ts`.
  - `src/modules/clients/repositories/tag.repository.ts`, `client.repository.ts`, `client-history.repository.ts` — Upsert idempotente de tags por organización y carga batch de `v_client_stats` y adjuntos sin N+1.
  - `src/modules/clients/services/*.ts` (9 servicios) — Autocompletado de tags, CRUD de clientes con validación `birthDate > '1900-01-01'` y sincronización de tags en transacción, y CRUD de expediente con `attachments[]`.
  - `src/modules/clients/controllers/clients.controller.ts`, `dtos/*.ts`, `utils/client-mapper.util.ts`, `clients.module.ts`.
  - `test/unit/clients/clients.services.spec.ts` y `test/integration/clients/clients.controller.spec.ts`.

| file | ruta | qué hace/para qué sirve | payload para test |
|---|---|---|---|
| `src/modules/clients/controllers/clients.controller.ts` | `GET /api/v1/clients/tags` | Lista etiquetas CRM existentes de la organización para autocompletado (`clients:read`). | Header `Authorization: Bearer <token>` |
| `src/modules/clients/controllers/clients.controller.ts` | `GET /api/v1/clients` | Lista paginada con `search`, `status`, `tag`, `idHeadquarter`, `tags[]` y `v_client_stats` (`clients:read`). | Query `?page=1&limit=10&tag=VIP&status=active` |
| `src/modules/clients/controllers/clients.controller.ts` | `GET /api/v1/clients/:id` | Detalle de cliente con etiquetas y estadísticas derivadas (`clients:read`). | Path param `:id` (UUID) |
| `src/modules/clients/controllers/clients.controller.ts` | `POST /api/v1/clients` | Crea cliente y hace upsert idempotente de `tags` en transacción (`clients:create`). | `{"name":"María","lastName":"Gómez","phone":"+525544332211","email":"maria@mail.com","birthDate":"1992-05-14","tags":["VIP","Frecuente"]}` |
| `src/modules/clients/controllers/clients.controller.ts` | `PATCH /api/v1/clients/:id` | Actualiza cliente y sincroniza sus `client_tags` (`clients:update`). | `{"notes":"Prefiere horario matutino","tags":["VIP"]}` |
| `src/modules/clients/controllers/clients.controller.ts` | `DELETE /api/v1/clients/:id` | Soft-delete de cliente (`clients:delete`). | Path param `:id` (UUID) |
| `src/modules/clients/controllers/clients.controller.ts` | `GET /api/v1/clients/:id/history` | Lista expediente cronológico descendente con `staffName` y `attachments[]` (`clients:read`). | Path param `:id` (UUID) |
| `src/modules/clients/controllers/clients.controller.ts` | `POST /api/v1/clients/:id/history` | Registra entrada de expediente + adjuntos en transacción (`clients:update`). | `{"idHeadquarter":"<hq_uuid>","idAppointment":"<apt_uuid>","title":"Sesión inicial","description":"Tratamiento completado sin incidentes","attachments":[{"fileUrl":"https://cdn.example.com/evidencia.jpg","mimeType":"image/jpeg","caption":"Resultado"}]}` |
| `src/modules/clients/controllers/clients.controller.ts` | `DELETE /api/v1/clients/:id/history/:historyId` | Elimina entrada de expediente (cascada elimina adjuntos según DDL) (`clients:update`). | Path params `:id` y `:historyId` (UUID) |

---

### Paso 7 — Citas (Multi-Servicio), Disponibilidad y Pagos (`appointments`)

- **Archivos involucrados:**
  - `src/modules/appointments/entities/appointment.entity.ts`, `appointment-service.entity.ts` (columnas generadas read-only), `payment.entity.ts`.
  - `src/modules/appointments/repositories/appointment.repository.ts` y `payment.repository.ts` — Enriquecimiento batch desde `v_appointment_summaries`, validaciones de `headquarter_closures`, `staff_time_off`, solapamiento activo y validación de sedes en `staff_headquarters`.
  - `src/modules/appointments/utils/appointment-calculator.util.ts` y `appointment-mapper.util.ts` — Snapshot respetando `service_headquarters.price_override`, validación `endAt > startAt` (soportando `endAt = null`) y no duplicidad de servicios.
  - `src/modules/appointments/services/*.ts` (8 servicios) — Listado/calendario, métricas, detalle, creación/edición transaccional, cambio de estatus (`chk_appointments_cancel`), eliminación protegida ante pagos y registro de pagos/reembolsos.
  - `src/modules/appointments/controllers/appointments.controller.ts`, `dtos/*.ts`, `appointments.module.ts`.
  - `test/unit/appointments/appointments.services.spec.ts` y `test/integration/appointments/appointments.controller.spec.ts`.

| file | ruta | qué hace/para qué sirve | payload para test |
|---|---|---|---|
| `src/modules/appointments/controllers/appointments.controller.ts` | `GET /api/v1/appointments/metrics` | Retorna KPIs de citas restringidos a la organización y sedes asignadas (`appointments:read`). | Query `?idHeadquarter=<hq_uuid>` |
| `src/modules/appointments/controllers/appointments.controller.ts` | `GET /api/v1/appointments` | Lista paginada/calendario de citas enriquecidas con items, pagos y `v_appointment_summaries` (`appointments:read`). | Query `?page=1&limit=20&status=confirmed&startDate=2026-05-01&endDate=2026-05-31` |
| `src/modules/appointments/controllers/appointments.controller.ts` | `GET /api/v1/appointments/:id` | Detalle enriquecido de una cita (`appointments:read`). | Path param `:id` (UUID) |
| `src/modules/appointments/controllers/appointments.controller.ts` | `POST /api/v1/appointments` | Agenda cita multi-servicio validando disponibilidad y guardando snapshot de precios/duraciones (`appointments:create`). | `{"idHeadquarter":"<hq_uuid>","idClient":"<client_uuid>","idStaff":"<staff_uuid>","startAt":"2026-05-10T16:00:00.000Z","endAt":"2026-05-10T17:00:00.000Z","items":[{"idService":"<service_uuid>","quantity":1}]}` |
| `src/modules/appointments/controllers/appointments.controller.ts` | `PATCH /api/v1/appointments/:id` | Reagenda o edita servicios/notas re-validando disponibilidad en transacción (`appointments:update`). | `{"notes":"Cliente solicita cabina 2","discountPercent":5}` |
| `src/modules/appointments/controllers/appointments.controller.ts` | `PATCH /api/v1/appointments/:id/status` | Cambia estatus de la cita respetando `chk_appointments_cancel` (`appointments:update`). | `{"status":"completed"}` o `{"status":"cancelled","cancellationReason":"Reagendada por cliente"}` |
| `src/modules/appointments/controllers/appointments.controller.ts` | `DELETE /api/v1/appointments/:id` | Elimina la cita si no tiene pagos registrados; si tiene pagos responde `400` (`appointments:delete`). | Path param `:id` (UUID) |
| `src/modules/appointments/controllers/appointments.controller.ts` | `POST /api/v1/appointments/:id/payments` | Registra pago o reembolso (`refund <= netPaid`) y recalcula `paymentStatus` (`appointments:update`). | `{"kind":"payment","method":"card","amount":850,"reference":"AUTH-9921"}` |

---

### Paso 8 — Dashboard, KPIs e Ingresos por Periodo (`dashboard`)

- **Archivos involucrados:**
  - `src/modules/dashboard/utils/dashboard-date.util.ts` — Cálculo de rangos (`today|week|month|year|custom`) en `timezone` IANA, variación porcentual segura sin `NaN`/`Infinity` y cruce `staffWorkingToday`.
  - `src/modules/dashboard/repositories/dashboard.repository.ts` — Consultas parametrizadas en paralelo sobre `v_revenue_by_day`, `v_appointment_summaries`, `appointments`, `appointment_services`, `clients`, `staff_working_hours` y `staff_time_off`.
  - `src/modules/dashboard/services/get-dashboard-summary.service.ts` — Orquesta KPIs, `incomeSummary`, gráficas y próximas citas validando acceso a sede.
  - `src/modules/dashboard/controllers/dashboard.controller.ts`, `dtos/*.ts`, `dashboard.module.ts`.
  - `test/unit/dashboard/dashboard.service.spec.ts` y `test/integration/dashboard/dashboard.controller.spec.ts`.

| file | ruta | qué hace/para qué sirve | payload para test |
|---|---|---|---|
| `src/modules/dashboard/controllers/dashboard.controller.ts` | `GET /api/v1/dashboard/summary` | Retorna KPIs del periodo, variación %, tabla `incomeSummary`, series de gráficas, `staffWorkingToday` y próximas citas (`dashboard:read`). | Query `?preset=month&idHeadquarter=<hq_uuid>` o `?preset=custom&startDate=2026-05-01&endDate=2026-05-31` |

---

### Paso 9 — Endurecimiento Final, Swagger Completo y Suite E2E

- **Archivos involucrados:**
  - `src/common/filters/http-exception.filter.ts` — Mapeo seguro de errores MySQL (`1062`, `1452`, `1451`, `3819`) sin filtrar SQL crudo.
  - `src/modules/headquarters/repositories/headquarter.repository.ts` — Refactor de `unsetMainForOrganization` a propiedades tipadas de entidad.
  - `src/modules/appointments/services/create-appointment.service.ts` — Validación multi-tenant de `rescheduledFromId`.
  - `test/unit/common/http-exception.filter.spec.ts` — Unit tests de códigos de error MySQL y sanitización.
  - `test/integration/e2e-smoke.spec.ts` — Prueba E2E completa encadenando los 9 pasos del ciclo SaaS.
  - `test/app.e2e-spec.ts` — Actualizado a `GET /api/v1/health`.

| file | ruta | qué hace/para qué sirve | payload para test |
|---|---|---|---|
| `test/integration/e2e-smoke.spec.ts` | Flujo completo `/api/v1/*` | Valida de punta a punta: `register` → `headquarters` → `services` → `clients` → `appointments` → `payments` → `status: completed` → `history` → `dashboard/summary`. | Ejecutar `npm test` (`vitest run`) |

---

### qué es?

Guía rápida de cada carpeta y tipo de archivo dentro de `admin-appointments-api`:

- `src/` — Código fuente principal de la aplicación NestJS (TypeScript estricto + ESM).
- `src/main.ts` — Arranca el servidor HTTP, aplica seguridad (`helmet`, CORS, `ValidationPipe`), filtro global de errores y Swagger.
- `src/app.module.ts` — Ensambla la configuración global, base de datos, rate-limiting y todos los módulos funcionales.
- `src/config/` — Configuración de infraestructura: validación Zod de `.env` (`env.schema.ts`), conexión TypeORM/MySQL (`database.config.ts`) y OpenAPI (`swagger.config.ts`).
- `src/common/` — Código transversal compartido por toda la API (sin acoplarse a un dominio específico):
  - `src/common/constants/` — Catálogos fijos del sistema (21 permisos RBAC, 4 roles y límites de paginación).
  - `src/common/decorators/` — Decoradores personalizados (`@Public`, `@CurrentUser`, `@RequirePermissions`) para rutas y controladores.
  - `src/common/dtos/` — DTOs genéricos reutilizables (paginación de entrada y respuesta `ResponseDataPaginated<T>`).
  - `src/common/filters/` — Captura global de excepciones HTTP y errores MySQL en formato uniforme.
  - `src/common/guards/` — Guardianes de seguridad que autentican el JWT y verifican permisos efectivos en cada request.
  - `src/common/types/` — Tipos TypeScript compartidos (como `JwtPayload`).
  - `src/common/utils/` — Funciones puras reutilizables (construcción de paginación y mapeo bidireccional de horarios semanales).
- `src/modules/` — Módulos de dominio de negocio (`health`, `auth`, `organizations`, `headquarters`, `staff`, `profile`, `services`, `clients`, `appointments`, `dashboard`). Cada módulo sigue la misma estructura interna:
  - `controllers/` — Capa HTTP delgada: define rutas, guards, permisos, Swagger y delega a servicios (cero lógica de negocio).
  - `services/` — Casos de uso (1 clase = 1 acción de negocio), reglas de validación, control multi-tenant y transacciones.
  - `repositories/` — Custom Repositories TypeORM con consultas SQL/QueryBuilder encapsuladas (nunca se exportan fuera del módulo).
  - `entities/` — Modelos TypeORM mapeados 1:1 en `snake_case` contra las tablas de MySQL (nunca se devuelven crudas al cliente).
  - `dtos/` — Contratos de entrada (validados con `class-validator`) y de salida en `camelCase` documentados para Swagger.
  - `utils/` — Funciones puras del módulo: mappers de entidad→DTO, cálculos de precios/fechas y diff de permisos.
  - `strategies/` — (Solo en `auth`) Estrategia `passport-jwt` para validar tokens Bearer/Cookie.
  - `<modulo>.module.ts` — Declaración del módulo NestJS (registra entidades, repositorios, controllers y exporta únicamente servicios).
- `database/mysql/` — Fuente de verdad SQL del esquema oficial (`admin_appointments_mysql.sql`: 24 tablas + 5 vistas), datos semilla demo (`admin_appointments_fake_data.sql`), diccionario de datos (`DATA_DICTIONARY.md`) y diagrama ER (`ER_DIAGRAM.md`).
- `test/` — Suite automatizada con Vitest + Supertest:
  - `test/unit/` — Pruebas unitarias aisladas de utilidades, filtros y servicios de casos de uso.
  - `test/integration/` — Pruebas HTTP de controllers, validación DTO, guards JWT/RBAC y flujo completo `e2e-smoke.spec.ts`.
  - `test/app.e2e-spec.ts` — Smoke test básico de arranque sobre `/api/v1/health`.
- `.agents/` — Definición de agentes (`orchestrator`, `implementer`, `tester`, `reviewer`), reglas obligatorias (`backend-standards.md`) y skills de NestJS.
- `dist/` — Salida compilada en JavaScript lista para producción (`npm run build` / `npm run start:prod`).
