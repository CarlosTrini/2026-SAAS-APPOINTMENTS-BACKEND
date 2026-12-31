# Guía de Rutas del Backend para el Frontend (`admin-appointments-api`)

> **Base URL:** `NEXT_PUBLIC_API_URL` (por defecto `http://localhost:3001/api/v1`)
> **Documentación interactiva Swagger:** `http://localhost:3001/api/docs`
> **Módulos omitidos en este documento:** `auth` y `headquarters` (ya integrados).

## Reglas Generales de Consumo
1. **Autenticación:** Todas las rutas (excepto `GET /health`) requieren JWT vía `Authorization: Bearer <token>` o cookie `HttpOnly` `auth_token` (Axios con `withCredentials: true`).
2. **Validación estricta (`forbidNonWhitelisted: true`):** Nunca envíes en el body campos que no estén en el DTO (ej. `id`, `idOrganization`, `slug`, `createdAt`, `updatedAt`, `finalPrice`).
3. **Strings vacíos (`""`):** Todos los campos opcionales anulables (`string | null`) convierten automáticamente `""` → `null` (en `PATCH`, mandar `""` limpia el campo en BD).
4. **Paginación estándar (`ResponseDataPaginated<T>`):**
   ```json
   {
     "docs": [],
     "totalDocs": 25,
     "totalPages": 3,
     "page": 1,
     "limit": 10,
     "hasNextPage": true,
     "hasPrevPage": false,
     "prevPage": null,
     "nextPage": 2
   }
   ```
5. **Formato estándar de errores HTTP (mensajes en español listos para alerts):**
   ```json
   {
     "statusCode": 400,
     "error": "Bad Request",
     "message": "Mensaje legible en español",
     "timestamp": "2026-12-29T00:00:00.000Z",
     "path": "/api/v1/..."
   }
   ```

---

## 1. Organizations (`/api/v1/organizations`)

| Método | Ruta | Permiso RBAC | Params / Query | Body | Respuesta |
|---|---|---|---|---|---|
| `GET` | `/api/v1/organizations/current` | `organization:read` (solo `owner`) | — | — | `200` `OrganizationResponseDto` |
| `PATCH` | `/api/v1/organizations/current` | `organization:update` (solo `owner`) | — | `UpdateOrganizationDto` | `200` `OrganizationResponseDto` |

### `PATCH /api/v1/organizations/current` — Body (todos opcionales)
```json
{
  "name": "Clínica Dental Sonrisa",
  "legalName": "Clínica Dental Sonrisa S.A. de C.V.",
  "taxId": "CDS200101ABC",
  "email": "contacto@clinica.com",
  "phone": "+525512345678",
  "logoUrl": "https://cdn.clinica.com/logo.png",
  "defaultCurrency": "MXN",
  "defaultTimezone": "America/Mexico_City",
  "countryCode": "MX"
}
```
- `defaultCurrency`: 3 letras ISO-4217 (`MXN`, `USD`, etc.).
- `countryCode`: 2 letras ISO-3166-1 (`MX`, `CO`, `US`, etc.).

---

## 2. Profile (`/api/v1/profile`)

> Solo requiere JWT (`JwtAuthGuard`), accesible por cualquier colaborador autenticado.

| Método | Ruta | Params / Query | Body | Respuesta |
|---|---|---|---|---|
| `GET` | `/api/v1/profile/me` | — | — | `200` `ProfileResponseDto` |
| `PATCH` | `/api/v1/profile/me` | — | `UpdateProfileDto` | `200` `ProfileResponseDto` |
| `POST` | `/api/v1/profile/me/verify-email` | — | — | `200` `{ "message": "..." }` |
| `POST` | `/api/v1/profile/me/avatar` | — | `multipart/form-data` (`file`) o JSON `{ "imageUrl": "..." }` | `200` `ProfileResponseDto` |

### `PATCH /api/v1/profile/me` — Body (todos opcionales)
```json
{
  "name": "Ana",
  "lastName": "García",
  "email": "ana.garcia@clinica.com",
  "phone": "+525512345678",
  "emergencyContactName": "Luis García",
  "emergencyContactPhone": "+525598765432",
  "street": "Av. Reforma 123",
  "city": "Ciudad de México",
  "state": "CDMX",
  "zipCode": "06600",
  "countryCode": "MX",
  "password": "NewSecurePass123!"
}
```
- **Reglas clave:**
  - NO enviar `role`, `permissions`, `status`, `idHeadquarters`, `idOrganization`, `jobPosition` ni `emailVerified` (bloqueados por seguridad).
  - Si cambia `email`, `emailVerified` se reinicia a `false`.
  - Si `password` viene `""` o se omite, se conserva la contraseña actual (mínimo 8 caracteres si se envía).

### `POST /api/v1/profile/me/avatar` — Body
- **Opción A (multipart):** `FormData` con campo `file` (`image/jpeg`, `image/png` o `image/webp`, máx. **2 MB**).
- **Opción B (JSON):** `{ "imageUrl": "https://cdn.clinica.com/avatars/ana.webp" }`.

---

## 3. Staff (`/api/v1/staff`)

| Método | Ruta | Permiso RBAC | Params / Query | Body | Respuesta |
|---|---|---|---|---|---|
| `GET` | `/api/v1/staff` | `staff:read` | Query: `page`, `limit`, `search`, `idHeadquarter`, `role`, `status` | — | `200` `ResponseDataPaginated<StaffResponseDto>` |
| `GET` | `/api/v1/staff/metrics` | `staff:read` | — | — | `200` `StaffMetricsResponseDto` |
| `GET` | `/api/v1/staff/:id` | `staff:read` | Path: `:id` (UUID) | — | `200` `StaffResponseDto` |
| `POST` | `/api/v1/staff` | `staff:create` | — | `CreateStaffDto` | `201` `StaffResponseDto` |
| `PATCH` | `/api/v1/staff/:id` | `staff:update` | Path: `:id` (UUID) | `UpdateStaffDto` | `200` `StaffResponseDto` |
| `DELETE` | `/api/v1/staff/:id` | `staff:delete` | Path: `:id` (UUID) | — | `204` (sin body) |
| `GET` | `/api/v1/staff/:id/time-off` | `staff:read` | Path: `:id` (UUID) | — | `200` `StaffTimeOffResponseDto[]` |
| `POST` | `/api/v1/staff/:id/time-off` | `staff:update` | Path: `:id` (UUID) | `CreateStaffTimeOffDto` | `201` `StaffTimeOffResponseDto` |
| `DELETE` | `/api/v1/staff/:id/time-off/:timeOffId` | `staff:update` | Path: `:id`, `:timeOffId` (UUID) | — | `204` (sin body) |

### Query Params de `GET /api/v1/staff`
```text
?page=1&limit=10&search=carlos&idHeadquarter=<uuid>&role=employee&status=active
```
- `role`: `'owner' | 'administrator' | 'employee' | 'receptionist'`
- `status`: `'pending' | 'active' | 'inactive' | 'suspended' | 'terminated'`

### `POST /api/v1/staff` — Body (`CreateStaffDto`)
```json
{
  "name": "Carlos",
  "lastName": "Mendoza",
  "email": "carlos.mendoza@clinica.com",
  "phone": "+525512345678",
  "password": "SecurePass123!",
  "role": "employee",
  "status": "active",
  "jobPosition": "Especialista Dental",
  "imageUrl": "https://cdn.clinica.com/avatar.jpg",
  "emergencyContactName": "María Mendoza",
  "emergencyContactPhone": "+525598765432",
  "street": "Av. Reforma 456",
  "city": "Ciudad de México",
  "state": "CDMX",
  "zipCode": "06600",
  "countryCode": "MX",
  "hiredAt": "2026-01-15",
  "idHeadquarters": ["550e8400-e29b-41d4-a716-446655440000"],
  "permissions": ["appointments:read", "appointments:create", "clients:read"],
  "schedules": [
    {
      "dayOfWeek": "monday",
      "isActive": true,
      "startTime": "09:00",
      "endTime": "18:00",
      "breakStartTime": "14:00",
      "breakEndTime": "15:00"
    }
  ]
}
```
- **Requeridos:** `name`, `lastName`, `email`, `role`, `idHeadquarters` (mínimo 1 UUID).
- `password`: opcional (si se omite, el colaborador existe en agenda sin acceso al panel; en `PATCH`, si viene `""` o se omite conserva el password actual).
- `PATCH /api/v1/staff/:id`: mismos campos opcionales + `terminatedAt?: string | null` (`YYYY-MM-DD`).

### `POST /api/v1/staff/:id/time-off` — Body (`CreateStaffTimeOffDto`)
```json
{
  "type": "vacation",
  "startsAt": "2026-07-01T00:00:00.000Z",
  "endsAt": "2026-07-07T23:59:59.000Z",
  "reason": "Vacaciones anuales"
}
```
- `type`: `'vacation' | 'sick' | 'leave' | 'day_off' | 'training' | 'other'` (requerido).
- `endsAt` debe ser posterior a `startsAt`.

---

## 4. Services (`/api/v1/services`)

| Método | Ruta | Permiso RBAC | Params / Query | Body | Respuesta |
|---|---|---|---|---|---|
| `GET` | `/api/v1/services/categories` | `services:read` | — | — | `200` `ServiceCategoryResponseDto[]` |
| `POST` | `/api/v1/services/categories` | `services:create` | — | `CreateServiceCategoryDto` | `201` `ServiceCategoryResponseDto` |
| `GET` | `/api/v1/services/metrics` | `services:read` | — | — | `200` `ServiceMetricsResponseDto` |
| `GET` | `/api/v1/services` | `services:read` | Query: `page`, `limit`, `search`, `idHeadquarter`, `categoryId`, `isAvailable` | — | `200` `ResponseDataPaginated<ServiceResponseDto>` |
| `GET` | `/api/v1/services/:id` | `services:read` | Path: `:id` (UUID) | — | `200` `ServiceResponseDto` |
| `POST` | `/api/v1/services` | `services:create` | — | `CreateServiceDto` | `201` `ServiceResponseDto` |
| `PATCH` | `/api/v1/services/:id` | `services:update` | Path: `:id` (UUID) | `UpdateServiceDto` | `200` `ServiceResponseDto` |
| `DELETE` | `/api/v1/services/:id` | `services:delete` | Path: `:id` (UUID) | — | `204` (sin body) |

### Query Params de `GET /api/v1/services`
```text
?page=1&limit=10&search=limpieza&idHeadquarter=<uuid>&categoryId=<uuid>&isAvailable=true
```

### `POST /api/v1/services/categories` — Body
```json
{
  "name": "Odontología General",
  "sortOrder": 1
}
```
- **Requerido:** `name` (2..100 chars, único por organización).

### `POST /api/v1/services` — Body (`CreateServiceDto`)
```json
{
  "name": "Limpieza Dental Profunda",
  "description": "Limpieza ultrasónica y pulido dental.",
  "categoryId": "550e8400-e29b-41d4-a716-446655440010",
  "price": 850,
  "discountPercent": 10,
  "durationMinutes": 45,
  "imageUrl": "https://cdn.clinica.com/services/clean.jpg",
  "isAvailable": true,
  "idHeadquarters": ["550e8400-e29b-41d4-a716-446655440000"],
  "idStaff": ["550e8400-e29b-41d4-a716-446655440001"],
  "priceOverrides": {
    "550e8400-e29b-41d4-a716-446655440000": 950
  }
}
```
- **Requeridos:** `name` (2..150), `price` (`>= 0`), `durationMinutes` (`int` `5..1440`).
- `discountPercent`: `0..100` (default `0`).
- `priceOverrides`: objeto `{ [headquarterUuid]: number >= 0 }` (cada clave debe estar en `idHeadquarters`).
- `PATCH /api/v1/services/:id`: mismos campos, todos opcionales.

---

## 5. Clients (`/api/v1/clients`)

| Método | Ruta | Permiso RBAC | Params / Query | Body | Respuesta |
|---|---|---|---|---|---|
| `GET` | `/api/v1/clients/tags` | `clients:read` | — | — | `200` `TagResponseDto[]` |
| `GET` | `/api/v1/clients` | `clients:read` | Query: `page`, `limit`, `search`, `status`, `tag`, `idHeadquarter` | — | `200` `ResponseDataPaginated<ClientResponseDto>` |
| `GET` | `/api/v1/clients/:id` | `clients:read` | Path: `:id` (UUID) | — | `200` `ClientResponseDto` |
| `POST` | `/api/v1/clients` | `clients:create` | — | `CreateClientDto` | `201` `ClientResponseDto` |
| `PATCH` | `/api/v1/clients/:id` | `clients:update` | Path: `:id` (UUID) | `UpdateClientDto` | `200` `ClientResponseDto` |
| `DELETE` | `/api/v1/clients/:id` | `clients:delete` | Path: `:id` (UUID) | — | `204` (sin body) |
| `GET` | `/api/v1/clients/:id/history` | `clients:read` | Path: `:id` (UUID) | — | `200` `ClientHistoryResponseDto[]` |
| `POST` | `/api/v1/clients/:id/history` | `clients:update` | Path: `:id` (UUID) | `CreateClientHistoryDto` | `201` `ClientHistoryResponseDto` |
| `DELETE` | `/api/v1/clients/:id/history/:historyId` | `clients:update` | Path: `:id`, `:historyId` (UUID) | — | `204` (sin body) |

### Query Params de `GET /api/v1/clients`
```text
?page=1&limit=10&search=laura&status=active&tag=VIP&idHeadquarter=<uuid>
```
- `status`: `'active' | 'inactive' | 'blocked'`

### `POST /api/v1/clients` — Body (`CreateClientDto`)
```json
{
  "name": "Laura",
  "lastName": "Martínez",
  "phone": "+525512345678",
  "email": "laura.martinez@example.com",
  "whatsapp": "+525512345678",
  "birthDate": "1992-05-14",
  "notes": "Alérgica a la penicilina",
  "status": "active",
  "idHeadquarter": "550e8400-e29b-41d4-a716-446655440000",
  "tags": ["VIP", "Ortodoncia"]
}
```
- **Requeridos:** `name` (2..100), `lastName` (2..100), `phone` (7..30).
- `birthDate`: formato `YYYY-MM-DD`, debe ser `> '1900-01-01'`.
- `PATCH /api/v1/clients/:id`: mismos campos, todos opcionales.

### `POST /api/v1/clients/:id/history` — Body (`CreateClientHistoryDto`)
```json
{
  "idHeadquarter": "550e8400-e29b-41d4-a716-446655440000",
  "idStaff": "550e8400-e29b-41d4-a716-446655440001",
  "idAppointment": "550e8400-e29b-41d4-a716-446655440020",
  "idService": "550e8400-e29b-41d4-a716-446655440030",
  "title": "Limpieza Dental y Revisión General",
  "description": "Se realizó profilaxis completa sin complicaciones.",
  "notes": "Recomendar cepillo de cerdas suaves.",
  "nextVisitRecommendation": "2026-10-20",
  "performedAt": "2026-04-20T16:00:00.000Z",
  "attachments": [
    {
      "fileUrl": "https://cdn.clinica.com/records/xray-01.jpg",
      "mimeType": "image/jpeg",
      "caption": "Radiografía panorámica inicial",
      "sortOrder": 0
    }
  ]
}
```
- **Requeridos:** `idHeadquarter`, `title` (2..180), `description` (2..5000).
- `idStaff`: opcional (si se omite, toma al colaborador del JWT).

---

## 6. Appointments (`/api/v1/appointments`)

| Método | Ruta | Permiso RBAC | Params / Query | Body | Respuesta |
|---|---|---|---|---|---|
| `GET` | `/api/v1/appointments/metrics` | `appointments:read` | Query: `idHeadquarter`, `startDate`, `endDate` | — | `200` `AppointmentMetricsResponseDto` |
| `GET` | `/api/v1/appointments` | `appointments:read` | Query: `page`, `limit`, `search`, `idHeadquarter`, `idStaff`, `idClient`, `status`, `startDate`, `endDate` | — | `200` `ResponseDataPaginated<AppointmentEnrichedResponseDto>` |
| `GET` | `/api/v1/appointments/:id` | `appointments:read` | Path: `:id` (UUID) | — | `200` `AppointmentEnrichedResponseDto` |
| `POST` | `/api/v1/appointments` | `appointments:create` | — | `CreateAppointmentDto` | `201` `AppointmentEnrichedResponseDto` |
| `PATCH` | `/api/v1/appointments/:id` | `appointments:update` | Path: `:id` (UUID) | `UpdateAppointmentDto` | `200` `AppointmentEnrichedResponseDto` |
| `PATCH` | `/api/v1/appointments/:id/status` | `appointments:update` | Path: `:id` (UUID) | `UpdateAppointmentStatusDto` | `200` `AppointmentEnrichedResponseDto` |
| `DELETE` | `/api/v1/appointments/:id` | `appointments:delete` | Path: `:id` (UUID) | — | `204` (sin body) |
| `POST` | `/api/v1/appointments/:id/payments` | `appointments:update` | Path: `:id` (UUID) | `CreatePaymentDto` | `201` `AppointmentEnrichedResponseDto` |

### Query Params de `GET /api/v1/appointments`
```text
?page=1&limit=20&search=laura&idHeadquarter=<uuid>&idStaff=<uuid>&idClient=<uuid>&status=confirmed&startDate=2026-05-01T00:00:00.000Z&endDate=2026-05-31T23:59:59.999Z
```
- `status`: `'pending' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled' | 'no_show' | 'rescheduled'`

### `POST /api/v1/appointments` — Body (`CreateAppointmentDto`)
```json
{
  "idHeadquarter": "550e8400-e29b-41d4-a716-446655440000",
  "idClient": "550e8400-e29b-41d4-a716-446655440010",
  "idStaff": "550e8400-e29b-41d4-a716-446655440001",
  "startAt": "2026-05-10T15:00:00.000Z",
  "endAt": "2026-05-10T16:00:00.000Z",
  "source": "admin",
  "discountPercent": 0,
  "notes": "Cliente prefiere atención en planta baja",
  "rescheduledFromId": null,
  "items": [
    {
      "idService": "550e8400-e29b-41d4-a716-446655440030",
      "quantity": 1,
      "discountPercent": 0
    }
  ]
}
```
- **Requeridos:** `idHeadquarter`, `idClient`, `idStaff`, `startAt` (ISO UTC), `items` (mínimo 1 servicio sin `idService` duplicados; `quantity` `1..100`).
- `endAt`: opcional (`null` = hora de fin no especificada; si se envía debe ser `> startAt`).
- `source`: `'admin' | 'web' | 'whatsapp' | 'phone' | 'walk_in'` (default `'admin'`).
- **Precios:** El backend calcula `unitPrice` (respetando `price_override` de la sede), `subtotal`, `finalPrice`, `amountPaid` y `paymentStatus` automáticamente.
- `PATCH /api/v1/appointments/:id`: opcionales `idStaff`, `startAt`, `endAt`, `discountPercent`, `notes`, `items`.

### `PATCH /api/v1/appointments/:id/status` — Body
```json
{
  "status": "cancelled",
  "cancellationReason": "El cliente solicitó reprogramar"
}
```
- `status`: **requerido** (`'pending' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled' | 'no_show' | 'rescheduled'`).
- `cancellationReason`: opcional (solo se conserva cuando `status === 'cancelled'`).

### `POST /api/v1/appointments/:id/payments` — Body (`CreatePaymentDto`)
```json
{
  "kind": "payment",
  "method": "card",
  "amount": 500,
  "reference": "TXN-987654",
  "notes": "Anticipo 50%",
  "paidAt": "2026-05-10T14:30:00.000Z"
}
```
- **Requeridos:** `method` (`'cash' | 'card' | 'transfer' | 'other'`), `amount` (`number > 0`).
- `kind`: `'payment' | 'refund'` (default `'payment'`; si es `'refund'`, `amount` no puede exceder el neto pagado).

---

## 7. Dashboard (`/api/v1/dashboard`)

| Método | Ruta | Permiso RBAC | Query Params | Respuesta |
|---|---|---|---|---|
| `GET` | `/api/v1/dashboard/summary` | `dashboard:read` | `idHeadquarter`, `preset`, `startDate`, `endDate` | `200` `DashboardSummaryResponseDto` |

### Query Params de `GET /api/v1/dashboard/summary`
```text
?preset=month&idHeadquarter=<uuid>
# o rango personalizado:
?preset=custom&startDate=2026-04-01&endDate=2026-04-30
```
- `preset`: `'today' | 'week' | 'month' | 'year' | 'custom'` (default `'month'`).
- `startDate` y `endDate`: requeridos en formato `YYYY-MM-DD` solo cuando `preset=custom` (`endDate >= startDate`).
- **Respuesta:** `{ period, kpis, incomeSummary, charts: { appointmentsByDay, revenueByDay, topServices, headquarterComparison }, upcomingAppointments }`.

---

## 8. Health (`/api/v1/health`)

| Método | Ruta | Auth | Respuesta |
|---|---|---|---|
| `GET` | `/api/v1/health` | Pública (`@Public()`) | `200` `{ "status": "ok", "database": "up", "timestamp": "..." }` |
