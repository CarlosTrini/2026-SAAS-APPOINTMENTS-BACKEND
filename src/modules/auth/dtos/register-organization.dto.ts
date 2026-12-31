import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterOrganizationDto {
  @ApiProperty({ example: 'Ana' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 'García' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  lastName: string;

  @ApiProperty({ example: 'ana.garcia@clinica.com' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ example: '+525512345678' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(7)
  @MaxLength(30)
  phone: string;

  @ApiProperty({ example: 'SecurePass123!', minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @ApiProperty({ example: 'Clínica Dental Sonrisa' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  organizationName: string;

  @ApiPropertyOptional({
    example: 'contacto@clinica.com',
    description: 'Optional organization email; falls back to owner email',
  })
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed.toLowerCase();
  })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  organizationEmail?: string;

  @ApiPropertyOptional({
    example: '+525512345679',
    description: 'Optional organization phone; falls back to owner phone',
  })
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  })
  @IsOptional()
  @IsString()
  @MinLength(7)
  @MaxLength(30)
  organizationPhone?: string;

  @ApiProperty({ example: 'MX', description: 'ISO-3166-1 alpha-2 country code' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(2, 2)
  countryCode: string;

  @ApiProperty({ example: 'MXN', description: 'ISO-4217 currency code' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(3, 3)
  defaultCurrency: string;

  @ApiProperty({ example: 'America/Mexico_City', description: 'IANA timezone' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  defaultTimezone: string;

  @ApiProperty({ example: 'Sede Matriz Polanco' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  headquarterName: string;

  @ApiProperty({ example: 'Av. Presidente Masaryk 123' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  headquarterAddress: string;

  @ApiProperty({ example: 'Ciudad de México' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  headquarterCity: string;

  @ApiProperty({ example: 'CDMX' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  headquarterState: string;

  @ApiPropertyOptional({ example: '11560', default: '00000' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(3)
  @MaxLength(20)
  headquarterZipCode?: string;

  @ApiPropertyOptional({
    example: 'polanco@clinica.com',
    description: 'Optional main headquarter email; falls back to owner email',
  })
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed.toLowerCase();
  })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  headquarterEmail?: string;

  @ApiPropertyOptional({
    example: '+525512345680',
    description: 'Optional main headquarter phone; falls back to owner phone',
  })
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  })
  @IsOptional()
  @IsString()
  @MinLength(7)
  @MaxLength(30)
  headquarterPhone?: string;
}
