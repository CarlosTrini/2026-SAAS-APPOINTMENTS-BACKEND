# AGENTS.md — Fuente de Verdad del Backend (`admin-appointments-api`)

> **Este archivo es la Única Fuente de Verdad (Single Source of Truth)** para todos los agentes (`orchestrator`, `implementer`, `tester`, `reviewer`) que construyen el backend de **Admin Schedules Dashboard**.
> Ningún agente puede contradecir las decisiones técnicas, contratos de API, reglas multi-tenant ni el esquema de base de datos definidos aquí.

---

## 1. Objetivo del Proyecto

Construir una API REST robusta, segura y escalable en **NestJS + TypeScript + TypeORM + MySQL 8.0+** para un sistema **SaaS Multi-Tenant y Multi-Sede** de gestión de citas, clientes, expedientes clínicos/operativos, personal, servicios, pagos y dashboard de métricas.

El frontend ya existe en **Next.js (App Router) + React 19 + Axios + TanStack Query v5 + Zustand** y espera contratos exactos en **camelCase**, mientras que la base de datos MySQL 8.0+ usa estrictamente **snake_case** (24 tablas + 5 vistas SQL ya diseñadas en `database/mysql/admin_appointments_mysql.sql`).

---

## 2. Stack Tecnológico Obligatorio

| Capa | Tecnología | Notas |
|---|---|---|
| Framework | **NestJS** (última LTS, TypeScript estricto) | Arquitectura modular por dominio |
| Base de Datos | **MySQL 8.0+** (`utf8mb4_unicode_ci`) | Esquema oficial de 24 tablas + 5 vistas |
| ORM | **TypeORM** (`mysql2`) | Custom Repositories + `synchronize: false` en prod |
| Validación HTTP | **`class-validator` + `class-transformer`** | `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` |
| Validación Env | **Zod** (`@nestjs/config`) | Falla rápido al arrancar si falta una variable |
| Auth | **`@nestjs/jwt` + `passport-jwt` + `argon2` (o `bcryptjs`)** | `staff` es la única fuente de auth y perfil (sin tabla `users`) |
| Documentación | **`@nestjs/swagger`** | OpenAPI en `/api/docs` con Bearer Auth |
| Seguridad | **`helmet`, `@nestjs/throttler`, CORS con `credentials: true`** | Rate limiting en `/auth/*` |
| Testing | **Jest + Supertest** | Tests en carpeta raíz `test/` |

---

## 3. Principios de Arquitectura y Patrones de Diseño (No Negociables)

### 3.1 Flujo de Capas Estricto
```text
HTTP Request → Guard (JWT + Permissions) → Controller (thin) → Service (Use-Case) → Custom Repository → Entity / MySQL
```

1. **Controller (delgado / thin):**
   - Solo maneja HTTP: rutas, guards, decoradores de auth/permisos, DTOs, Swagger y status codes.
   - **Cero lógica de negocio** y **cero acceso a repositorios**.
2. **Service (Use-Case / Single Responsibility):**
   - **Un servicio = un caso de uso** (ej. `CreateAppointmentService`, `UpdateAppointmentStatusService`, `GetAppointmentsPaginatedService`), o servicios cohesivos pequeños por acción sin god-services.
   - Sin métodos *pass-through* vacíos.
   - Inyecta **Custom Repositories** (nunca `Repository<Entity>` genérico).
   - Constructor con dependencias `private readonly` + `private readonly logger = new Logger(ClassName.name)`.
3. **Custom Repository (Repository Pattern):**
   - Extiende `Repository<Entity>`, decorado con `@Injectable()`, inyecta `DataSource` y llama `super(Entity, dataSource.createEntityManager())`.
   - Expone métodos con nombre de intención (`findByEmailActive`, `findPaginatedByHeadquarter`, `findOverlappingForStaff`).
   - **Nunca** se exporta fuera de su módulo.
4. **Entity (TypeORM):**
   - Mapeo explícito con `@Entity({ name: 'snake_case' })` y `@Column({ name: 'snake_case' })`.
   - Columnas anulables tipadas como `T | null`.
   - **Nunca** sale del módulo ni se devuelve cruda al cliente; siempre mapear a **Response DTO** en `camelCase` (excluyendo `passwordHash` y campos internos).
5. **Límites de Módulos (Encapsulación):**
   - Un módulo **solo exporta servicios**, nunca repositorios ni entidades.
   - Sin barrel files (`index.ts`) que re-exporten carpetas; importar directo desde el archivo fuente.
   - Usar path aliases definidos en `tsconfig.json` (`@common/*`, `@modules/*`, `@config/*`).
6. **Transacciones (Unit of Work):**
   - Operaciones compuestas (SignUp: `organization + headquarter + business_hours + staff + staff_headquarters + working_hours`; Crear/Editar Cita con `appointment_services`; Registrar Pago; Crear Historial con `attachments`) DEBEN ejecutarse dentro de `dataSource.transaction(async (manager) => ...)`.

---

## 4. Reglas Multi-Tenant, Seguridad y RBAC (Críticas)

1. **Aislamiento Multi-Tenant (`organizationId`):**
   - `organizationId` **NUNCA** se confía desde `req.body` ni `req.query`; **SIEMPRE** se extrae del JWT validado (`@CurrentUser() user: JwtPayload`).
   - Toda consulta y mutación DEBE filtrar por `organizationId = user.organizationId`.
   - Si un recurso pertenece a otra organización, responder `404 Not Found` (nunca filtrar existencia con `403` cruzado).
2. **JWT y Fuente Única de Identidad (`staff`):**
   - No existe tabla `users`. El login autentica contra `staff` (`email` + `password_hash`, `deleted_at IS NULL`, `status = 'active'`).
   - El JWT payload contiene:
     ```ts
     {
       sub: string;               // staff.id (UUID)
       organizationId: string;    // staff.organization_id
       role: RoleSystem;          // 'owner' | 'administrator' | 'employee' | 'receptionist'
       email: string;
     }
     ```
   - El token se entrega en el body (`user.token`) y opcionalmente en cookie `HttpOnly` compatible con `withCredentials: true`.
3. **Recuperación de contraseña y verificación de correo (Stateless JWT):**
   - **Sin tabla adicional en BD.** Se usan JWT firmados de corta duración (15–30 min):
     - `verify_email`: `{ sub: staff.id, purpose: 'verify_email' }` firmado con `JWT_SECRET`.
     - `password_reset`: `{ sub: staff.id, purpose: 'password_reset' }` firmado con `JWT_SECRET + staff.passwordHash` (se invalida automáticamente al cambiar la contraseña).
4. **RBAC (Permisos Efectivos):**
   - Roles de sistema: `owner`, `administrator`, `employee`, `receptionist`.
   - Permisos efectivos se resuelven desde la vista `v_staff_effective_permissions` (permisos del rol + `staff_permissions` grant/revoke).
   - Decorador `@RequirePermissions('appointments:create')` + `PermissionsGuard` aplicado en todos los controllers protegidos.
   - Catálogo oficial de 21 permisos:
     - `dashboard:read`
     - `clients:read`, `clients:create`, `clients:update`, `clients:delete`
     - `appointments:read`, `appointments:create`, `appointments:update`, `appointments:delete`
     - `staff:read`, `staff:create`, `staff:update`, `staff:delete`
     - `headquarters:read`, `headquarters:create`, `headquarters:update`, `headquarters:delete`
     - `services:read`, `services:create`, `services:update`, `services:delete`
5. **Validación de Sedes Asignadas:**
   - Un usuario solo puede operar sobre sedes (`idHeadquarter`) asignadas a él en `staff_headquarters` (salvo `owner`/`administrator` que tienen acceso a todas las sedes de su `organizationId`).

---

## 5. Convenciones de API y Contratos con el Frontend

- **Prefijo global:** `/api/v1` (Swagger en `/api/docs`).
- **JSON siempre en `camelCase`:** el backend traduce `snake_case` (MySQL) ↔ `camelCase` (Frontend).
- **Formato estándar de paginación (`ResponseDataPaginated<T>`):**
  ```ts
  {
    docs: T[];
    totalDocs: number;
    totalPages: number;
    page: number;
    limit: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
    prevPage: number | null;
    nextPage: number | null;
  }
  ```
- **Formato estándar de errores HTTP (ExceptionFilter global):**
  ```ts
  {
    statusCode: number;
    error: string;
    message: string | string[];
    timestamp: string;
    path: string;
  }
  ```
- **Fechas y horas:**
  - Timestamps en BD en UTC (`DATETIME` / `TIMESTAMP`), serializados en ISO-8601 (`2026-04-20T16:00:00.000Z`).
  - Horarios semanales en UI (`DaySchedule[]`): `dayOfWeek` (`monday`..`sunday`), `isActive`, `startTime`, `endTime`, `breakStartTime?`, `breakEndTime?` mapeados a 1 o 2 filas (`slot_index` 0 y 1) en `headquarter_business_hours` / `staff_working_hours`.
- **Soft Delete:**
  - Tablas con `deleted_at`: `organizations`, `headquarters`, `staff`, `services`, `clients`, `appointments`, `client_history`. Nunca hacer `DELETE` físico en ellas.

---

## 6. Mapa Completo de Base de Datos (24 Tablas + 5 Vistas)

1. **Tenant & RBAC:** `organizations`, `permissions`, `roles`, `role_permissions`
2. **Sedes:** `headquarters`, `headquarter_business_hours`, `headquarter_closures`
3. **Personal:** `staff`, `staff_headquarters`, `staff_working_hours`, `staff_time_off`, `staff_permissions`
4. **Servicios:** `service_categories`, `services`, `service_headquarters`, `service_staff`
5. **Clientes:** `clients`, `tags`, `client_tags`
6. **Citas, Expediente y Pagos:** `appointments`, `appointment_services`, `client_history`, `client_history_attachments`, `payments`
7. **Vistas SQL:** `v_staff_effective_permissions`, `v_staff_current_status`, `v_client_stats`, `v_appointment_summaries`, `v_revenue_by_day`

---

## 7. Protocolo de Trabajo de los Agentes

| Agente | Color | Responsabilidad Exclusiva | Permisos de Edición |
|---|---|---|---|
| **Orchestrator** | 🟣 Morado (`#8B5CF6`) | Planifica cada paso, delega en orden estricto, valida gates y pide aprobación al usuario antes de avanzar al siguiente paso. | **NO edita código de aplicación** |
| **Implementer** | 🔵 Azul (`#3B82F6`) | Único agente autorizado para crear y modificar código en `src/` y archivos de configuración. | **SÍ (`src/`, config)** |
| **Tester** | 🟢 Verde (`#10B981`) | Crea y ejecuta únicamente los tests necesarios (unitarios + integración) dentro de `test/` para validar el paso actual. | **SOLO en `test/`** |
| **Reviewer** | 🟡 Ámbar (`#F59E0B`) | Audita calidad, arquitectura NestJS, seguridad multi-tenant, RBAC, contratos DTO y SQL. Emite veredicto `APPROVED` o `CHANGES_REQUESTED`. | **SOLO LECTURA (prohibido editar)** |

### Regla de Avance por Pasos (Human-in-the-Loop)
1. **Ningún paso se da por cerrado** hasta que `Tester` reporte 100% verde Y `Reviewer` emita `APPROVED`.
2. Al cerrar un paso, `Orchestrator` entrega un resumen ejecutivo y **SIEMPRE se detiene a preguntar al usuario si desea continuar al siguiente paso**.
