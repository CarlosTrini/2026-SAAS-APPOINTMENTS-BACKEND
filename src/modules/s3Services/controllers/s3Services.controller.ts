import {
  BadRequestException,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard.js';
import type { JwtPayload } from '@common/types/jwt-payload.js';
import { UploadImagesResponseDto } from '../dtos/upload-images-response.dto.js';
import {
  MAX_S3_IMAGE_SIZE_BYTES,
  MAX_S3_IMAGES_PER_REQUEST,
  UploadImagesService,
} from '../services/upload-images.service.js';

@ApiTags('s3Images') // agrupa endpoints de imágenes S3 en Swagger
@ApiBearerAuth() // indica autenticación Bearer JWT en Swagger
@UseGuards(JwtAuthGuard) // exige JWT válido para subir imágenes
@Controller('s3images') // prefijo de ruta /api/v1/s3images
export class ImagesController {
  constructor(private readonly uploadImagesService: UploadImagesService) {}

  // Ruta POST /s3images/upload para subir de 1 a 10 imágenes a S3 y devolver sus URLs.
  @Post('upload') // define ruta POST /s3images/upload
  @HttpCode(HttpStatus.CREATED) // responde con código HTTP 201
  @UseInterceptors(
    FilesInterceptor('files', MAX_S3_IMAGES_PER_REQUEST, {
      limits: { fileSize: MAX_S3_IMAGE_SIZE_BYTES },
      fileFilter: (_req, file, cb) => {
        if (!file.mimetype.startsWith('image/')) {
          return cb(
            new BadRequestException('Solo se permiten imágenes'),
            false,
          );
        }
        cb(null, true);
      },
    }),
  ) // lee hasta 10 archivos multipart 'files' filtrando solo imágenes (máx. 5 MB c/u)
  @ApiConsumes('multipart/form-data') // acepta archivos multipart/form-data en Swagger
  @ApiOperation({ summary: 'Upload one or more images to S3 and return their URLs' }) // resumen del endpoint en Swagger
  @ApiCreatedResponse({ type: UploadImagesResponseDto }) // documenta respuesta 201 en Swagger
  @ApiUnauthorizedResponse({ description: 'Authentication required' }) // documenta error 401 en Swagger
  @ApiBadRequestResponse({ description: 'Invalid or missing image files' }) // documenta error 400 en Swagger
  uploadImages(
    @CurrentUser() user: JwtPayload,
    @UploadedFiles() files?: Express.Multer.File[],
  ): Promise<UploadImagesResponseDto> {
    return this.uploadImagesService.execute(user, files);
  }
}
