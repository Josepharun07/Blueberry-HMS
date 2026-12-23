import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Folio } from './entities/folio.entity';
import { FolioLine } from './entities/folio-line.entity';
import { FolioService } from './folio.service';
import { FolioController } from './folio.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Folio, FolioLine])],
  controllers: [FolioController],
  providers: [FolioService],
  exports: [FolioService],
})
export class FolioModule {}
