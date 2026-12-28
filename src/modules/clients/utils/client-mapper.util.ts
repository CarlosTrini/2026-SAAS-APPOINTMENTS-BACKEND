import { BadRequestException } from '@nestjs/common';
import type {
  ClientHistoryAttachmentResponseDto,
  ClientHistoryResponseDto,
} from '../dtos/client-history-response.dto.js';
import type {
  ClientResponseDto,
  TagResponseDto,
} from '../dtos/client-response.dto.js';
import type { ClientHistoryAttachmentEntity } from '../entities/client-history-attachment.entity.js';
import type { ClientHistoryEntity } from '../entities/client-history.entity.js';
import type { ClientEntity } from '../entities/client.entity.js';
import type { TagEntity } from '../entities/tag.entity.js';
import type { ClientStatsRow } from '../repositories/client.repository.js';

const MIN_BIRTH_DATE = '1900-01-01';

// Valida que birthDate tenga formato YYYY-MM-DD, sea una fecha real de calendario y sea posterior a 1900-01-01.
export function validateBirthDate(birthDate: string | null | undefined): void {
  if (birthDate === undefined || birthDate === null) {
    return;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
    throw new BadRequestException(
      'La fecha de nacimiento debe tener el formato YYYY-MM-DD',
    );
  }

  const [yearStr, monthStr, dayStr] = birthDate.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const parsed = new Date(Date.UTC(year, month - 1, day));
  const isRealDate =
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day;

  if (!isRealDate) {
    throw new BadRequestException(
      'La fecha de nacimiento no es una fecha válida de calendario',
    );
  }

  if (birthDate <= MIN_BIRTH_DATE) {
    throw new BadRequestException(
      `La fecha de nacimiento debe ser posterior a ${MIN_BIRTH_DATE}`,
    );
  }
}

// Limpia espacios, descarta vacíos y deduplica nombres de etiquetas sin distinguir mayúsculas/minúsculas.
export function normalizeTagNames(rawTags: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of rawTags) {
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      continue;
    }
    const lower = trimmed.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      result.push(trimmed.slice(0, 60));
    }
  }

  return result;
}

function toIsoOrNull(value: Date | string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

// Mapea una entidad TagEntity al DTO de respuesta en camelCase.
export function mapTagToResponseDto(entity: TagEntity): TagResponseDto {
  return {
    id: entity.id,
    name: entity.name,
    color: entity.color,
  };
}

// Mapea un cliente junto con sus etiquetas y métricas de v_client_stats a ClientResponseDto.
export function mapClientToResponseDto(params: {
  client: ClientEntity;
  tags: string[];
  stats?: ClientStatsRow;
}): ClientResponseDto {
  const { client, tags, stats } = params;

  return {
    id: client.id,
    idOrganization: client.organizationId,
    idHeadquarter: client.preferredHeadquarterId,
    name: client.firstName,
    lastName: client.lastName,
    email: client.email,
    phone: client.phone,
    whatsapp: client.whatsapp,
    birthDate: client.birthDate,
    notes: client.notes,
    status: client.status,
    tags,
    completedCount: stats?.completedCount ?? 0,
    noShowCount: stats?.noShowCount ?? 0,
    lastVisitAt: toIsoOrNull(stats?.lastVisitAt),
    nextAppointmentAt: toIsoOrNull(stats?.nextAppointmentAt),
    createdAt: client.createdAt.toISOString(),
    updatedAt: client.updatedAt.toISOString(),
  };
}

// Mapea un archivo adjunto del expediente a su DTO de respuesta en camelCase.
export function mapAttachmentToResponseDto(
  entity: ClientHistoryAttachmentEntity,
): ClientHistoryAttachmentResponseDto {
  return {
    id: entity.id,
    fileUrl: entity.fileUrl,
    mimeType: entity.mimeType,
    caption: entity.caption,
    sortOrder: entity.sortOrder,
    createdAt: entity.createdAt.toISOString(),
  };
}

// Mapea un registro de expediente con el nombre del especialista y sus adjuntos a ClientHistoryResponseDto.
export function mapClientHistoryToResponseDto(params: {
  history: ClientHistoryEntity;
  staffName: string;
  attachments: readonly ClientHistoryAttachmentEntity[];
}): ClientHistoryResponseDto {
  const { history, staffName, attachments } = params;

  return {
    id: history.id,
    idOrganization: history.organizationId,
    idHeadquarter: history.headquarterId,
    idClient: history.clientId,
    idStaff: history.staffId,
    staffName,
    idAppointment: history.appointmentId,
    idService: history.serviceId,
    title: history.title,
    description: history.description,
    notes: history.notes,
    nextVisitRecommendation: history.nextVisitRecommendation,
    performedAt: history.performedAt.toISOString(),
    attachments: attachments.map(mapAttachmentToResponseDto),
    createdAt: history.createdAt.toISOString(),
    updatedAt: history.updatedAt.toISOString(),
  };
}
