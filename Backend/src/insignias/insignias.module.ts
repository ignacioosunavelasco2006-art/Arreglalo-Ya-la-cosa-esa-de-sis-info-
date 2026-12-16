import { Module } from '@nestjs/common';

import { InsigniasService } from './insignias.service';

@Module({
  providers: [InsigniasService],
  exports: [InsigniasService],
})
export class InsigniasModule {}