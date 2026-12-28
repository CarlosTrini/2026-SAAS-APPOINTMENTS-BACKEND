import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class VerifyEmailDto {
  @ApiProperty({ description: 'Stateless email verification JWT token' })
  @IsString()
  @MinLength(10)
  token: string;
}
