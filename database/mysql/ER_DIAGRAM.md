# Diagrama Entidad-Relación (MySQL 8.0+ · Multi-Tenant SaaS)

> **Scripts MySQL ejecutables en DBeaver:** `./admin_appointments_mysql.sql` (DDL) y `./admin_appointments_fake_data.sql` (Seed Demo)  
> **Total:** 24 tablas normalizadas (1FN–4FN) · 5 vistas derivadas · Triggers multi-tenant y anti-empalme · `staff` como fuente única de autenticación y perfil laboral.

---

## 1. Vista General del Modelo

```mermaid
erDiagram
    organizations ||--o{ roles : "define roles custom"
    organizations ||--o{ headquarters : "opera sedes"
    organizations ||--o{ staff : "emplea personal"
    organizations ||--o{ service_categories : "agrupa"
    organizations ||--o{ services : "ofrece"
    organizations ||--o{ clients : "atiende"
    organizations ||--o{ tags : "clasifica"

    roles ||--o{ staff : "rol base"
    roles ||--o{ role_permissions : "hereda"
    permissions ||--o{ role_permissions : "pertenece"
    permissions ||--o{ staff_permissions : "override"
    staff ||--o{ staff_permissions : "excepciones"

    headquarters ||--o{ headquarter_business_hours : "horario semanal"
    headquarters ||--o{ headquarter_closures : "cierres"
    headquarters ||--o{ staff_headquarters : "asignacion"
    staff ||--o{ staff_headquarters : "labora en"
    staff_headquarters ||--o{ staff_working_hours : "turnos en sede"
    staff ||--o{ staff_time_off : "ausencias"

    service_categories ||--o{ services : "categoriza"
    services ||--o{ service_headquarters : "disponible en"
    headquarters ||--o{ service_headquarters : "precio sede"
    services ||--o{ service_staff : "habilitados"
    staff ||--o{ service_staff : "atiende"

    clients ||--o{ client_tags : "etiquetado"
    tags ||--o{ client_tags : "asigna"
    headquarters ||--o{ clients : "sede preferida"

    headquarters ||--o{ appointments : "sede cita"
    clients ||--o{ appointments : "agenda"
    staff ||--o{ appointments : "atiende cita"
    appointments ||--o{ appointment_services : "carrito servicios"
    services ||--o{ appointment_services : "snapshot"
    appointments ||--o{ payments : "cobros y reembolsos"

    clients ||--o{ client_history : "expediente"
    appointments ||--o{ client_history : "vincula cita"
    client_history ||--o{ client_history_attachments : "evidencias"
```

---

## 2. Dominio A — Tenant, Identidad (RBAC) y Sedes

```mermaid
erDiagram
    organizations {
        char36 id PK
        varchar name
        varchar slug UK
        varchar legal_name
        varchar tax_id
        varchar email
        varchar phone
        char3 default_currency
        varchar default_timezone
        char2 country_code
        enum status
        timestamp deleted_at
    }

    permissions {
        smallint id PK
        varchar module
        varchar action
        varchar code UK
        varchar description
    }

    roles {
        char36 id PK
        char36 organization_id FK
        tinyint is_system
        varchar code
        varchar name
    }

    role_permissions {
        char36 role_id PK,FK
        smallint permission_id PK,FK
    }

    headquarters {
        char36 id PK
        char36 organization_id FK
        varchar name
        varchar slug
        tinyint is_main
        enum status
        varchar timezone
        varchar street
        varchar ext_number
        varchar city
        varchar state
        varchar zip_code
        char2 country_code
        timestamp deleted_at
    }

    headquarter_business_hours {
        char36 id PK
        char36 organization_id FK
        char36 headquarter_id FK
        tinyint day_of_week
        time start_time
        time end_time
    }

    headquarter_closures {
        char36 id PK
        char36 organization_id FK
        char36 headquarter_id FK
        datetime starts_at
        datetime ends_at
        varchar reason
    }

    organizations ||--o{ roles : "organization_id"
    roles ||--o{ role_permissions : "role_id"
    permissions ||--o{ role_permissions : "permission_id"
    organizations ||--o{ headquarters : "organization_id"
    headquarters ||--o{ headquarter_business_hours : "org_id y hq_id"
    headquarters ||--o{ headquarter_closures : "org_id y hq_id"
```

---

## 3. Dominio B — Personal (Staff), Horarios, Ausencias y Servicios

```mermaid
erDiagram
    staff {
        char36 id PK
        char36 organization_id FK
        char36 role_id FK
        varchar first_name
        varchar last_name
        varchar email UK
        varchar password_hash
        datetime email_verified_at
        datetime last_sign_in_at
        varchar phone
        varchar job_position
        enum status
        varchar emergency_contact_name
        varchar emergency_contact_phone
        date hired_at
        date terminated_at
        timestamp deleted_at
    }

    staff_headquarters {
        char36 organization_id FK
        char36 staff_id PK,FK
        char36 headquarter_id PK,FK
    }

    staff_working_hours {
        char36 id PK
        char36 organization_id FK
        char36 staff_id FK
        char36 headquarter_id FK
        tinyint day_of_week
        time start_time
        time end_time
    }

    staff_time_off {
        char36 id PK
        char36 organization_id FK
        char36 staff_id FK
        enum type
        datetime starts_at
        datetime ends_at
        varchar reason
        char36 approved_by_staff_id FK
    }

    staff_permissions {
        char36 organization_id FK
        char36 staff_id PK,FK
        smallint permission_id PK,FK
        tinyint is_granted
    }

    service_categories {
        char36 id PK
        char36 organization_id FK
        varchar name
        int sort_order
    }

    services {
        char36 id PK
        char36 organization_id FK
        char36 category_id FK
        varchar name
        text description
        decimal price
        decimal discount_percent
        smallint duration_minutes
        tinyint is_available
        timestamp deleted_at
    }

    service_headquarters {
        char36 organization_id FK
        char36 service_id PK,FK
        char36 headquarter_id PK,FK
        decimal price_override
        tinyint is_available
    }

    service_staff {
        char36 organization_id FK
        char36 service_id PK,FK
        char36 staff_id PK,FK
    }

    staff ||--o{ staff_headquarters : "asignacion"
    staff_headquarters ||--o{ staff_working_hours : "solo sedes asignadas"
    staff ||--o{ staff_time_off : "ausencias"
    staff ||--o{ staff_permissions : "overrides"
    service_categories ||--o{ services : "category_id"
    services ||--o{ service_headquarters : "por sede"
    services ||--o{ service_staff : "especialistas"
    staff ||--o{ service_staff : "habilitado"
```

---

## 4. Dominio C — Clientes, Citas (Carrito), Expediente y Pagos

```mermaid
erDiagram
    clients {
        char36 id PK
        char36 organization_id FK
        char36 preferred_headquarter_id FK
        varchar first_name
        varchar last_name
        varchar email
        varchar phone
        varchar whatsapp
        date birth_date
        text notes
        enum status
        timestamp deleted_at
    }

    tags {
        char36 id PK
        char36 organization_id FK
        varchar name
        char7 color
    }

    client_tags {
        char36 organization_id FK
        char36 client_id PK,FK
        char36 tag_id PK,FK
    }

    appointments {
        char36 id PK
        char36 organization_id FK
        char36 headquarter_id FK
        char36 client_id FK
        char36 staff_id FK
        enum status
        enum source
        datetime start_at
        datetime end_at
        char3 currency
        decimal discount_percent
        text notes
        varchar cancellation_reason
        datetime cancelled_at
        char36 rescheduled_from_id FK
        datetime reminder_sent_at
        char36 created_by_staff_id FK
    }

    appointment_services {
        char36 id PK
        char36 organization_id FK
        char36 appointment_id FK
        char36 service_id FK
        varchar service_name
        smallint quantity
        decimal unit_price
        smallint unit_duration_minutes
        decimal discount_percent
        int line_duration_minutes
        decimal line_total
    }

    payments {
        char36 id PK
        char36 organization_id FK
        char36 appointment_id FK
        enum kind
        enum method
        decimal amount
        char3 currency
        varchar reference
        datetime paid_at
        char36 received_by_staff_id FK
    }

    client_history {
        char36 id PK
        char36 organization_id FK
        char36 headquarter_id FK
        char36 client_id FK
        char36 staff_id FK
        char36 appointment_id FK
        char36 service_id FK
        varchar title
        text description
        text notes
        date next_visit_recommendation
        datetime performed_at
    }

    client_history_attachments {
        char36 id PK
        char36 organization_id FK
        char36 client_history_id FK
        varchar file_url
        varchar mime_type
        varchar caption
        smallint sort_order
    }

    clients ||--o{ client_tags : "client_id"
    tags ||--o{ client_tags : "tag_id"
    clients ||--o{ appointments : "client_id"
    appointments ||--o{ appointment_services : "appointment_id"
    appointments ||--o{ payments : "appointment_id"
    appointments ||--o| appointments : "rescheduled_from_id"
    clients ||--o{ client_history : "client_id"
    appointments ||--o{ client_history : "appointment_id"
    client_history ||--o{ client_history_attachments : "evidencias"
```

---

## 5. Vistas Derivadas

- `v_staff_effective_permissions`: permisos del rol base menos revocados más concedidos.
- `v_staff_current_status`: estado laboral cruzado con ausencias activas (`staff_time_off`).
- `v_client_stats`: `completed_count`, `no_show_count`, `last_visit_at`, `next_appointment_at`.
- `v_appointment_summaries`: duración total, subtotal, precio final, monto pagado y `payment_status` derivado.
- `v_revenue_by_day`: ingresos netos por organización, sede, día local y moneda.
