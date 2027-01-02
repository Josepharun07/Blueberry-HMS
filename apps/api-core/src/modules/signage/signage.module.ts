import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SignageContent } from './entities/signage-content.entity';
import { SignageDisplay } from './entities/signage-display.entity';
import { SignageSession } from './entities/signage-session.entity';
import { SignageController } from './signage.controller';
import { SignagePlayerController } from './signage-player.controller';
import { SignageService } from './signage.service';

@Module({
  imports: [TypeOrmModule.forFeature([SignageContent, SignageDisplay, SignageSession])],
  controllers: [SignageController, SignagePlayerController],
  providers: [SignageService],
})
export class SignageModule {}
