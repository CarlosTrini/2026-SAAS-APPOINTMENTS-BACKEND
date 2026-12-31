import { Module } from '@nestjs/common';
import { ImagesController } from './controllers/s3Services.controller.js';
import { UploadImagesService } from './services/upload-images.service.js';

@Module({
  controllers: [ImagesController],
  providers: [UploadImagesService],
  exports: [UploadImagesService],
})
export class ImagesModule {}
