---
trigger: always_on
description: Estándares obligatorios de arquitectura NestJS, TypeORM, MySQL, Multi-Tenant y RBAC para el backend admin-appointments-api.
---

# Reglas Obligatorias del Backend (Always On)

1. **Capas estrictas (`HTTP → Controller → Service → Custom Repository → Entity`):**
   - Los controllers son delgados: nunca contienen lógica de negocio ni inyectan repositorios.
   - Los servicios implementan un caso de uso cohesivo (`CreateXService`, `UpdateXService`, etc.) y nunca tienen métodos pass-through vacíos.
   - Todo acceso a base de datos vive en un Custom Repository (`extends Repository<Entity>`, `@Injectable()`, inyecta `DataSource`).
   - Los módulos **solo exportan servicios**, nunca repositorios ni entidades.
   - Sin barrel files (`index.ts`) re-exportando carpetas.

2. **TypeORM + MySQL 8.0+:**
   - Especificar `name` explícito en `snake_case` en todos los `@Entity()` y `@Column()`.
   - Columnas anulables siempre tipadas `T | null`.
   - Usar propiedades de entidad (camelCase) en `QueryBuilder` y `where`, no nombres crudos de columna.
   - Nunca retornar entidades crudas al cliente; transformar siempre a Response DTOs en `camelCase` sin `passwordHash`.
   - Usar transacciones (`dataSource.transaction`) en operaciones compuestas.

3. **Seguridad Multi-Tenant y RBAC:**
   - `organizationId` siempre proviene del JWT (`@CurrentUser()`), jamás del body o query.
   - Todo endpoint protegido usa `@UseGuards(JwtAuthGuard, PermissionsGuard)` y `@RequirePermissions(...)`.
   - Validar que `idHeadquarter` pertenezca a `user.organizationId` (y a `staff_headquarters` si el rol no es `owner`/`administrator`).
   - Respetar soft-delete (`deleted_at IS NULL`) en todas las tablas que lo incluyan.

4. **Restricciones de Roles de Agentes:**
   - Solo `implementer` puede escribir en `src/`.
   - Solo `tester` puede escribir en `test/`.
   - `reviewer` es estrictamente de solo lectura.
   - `orchestrator` debe detenerse al final de cada paso y pedir confirmación explícita al usuario antes de iniciar el siguiente paso.
