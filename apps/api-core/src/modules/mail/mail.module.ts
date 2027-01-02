import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MailSettings } from './entities/mail-settings.entity';
import { MailTemplate } from './entities/mail-template.entity';
import { MailController } from './mail.controller';
import { MailService } from './mail.service';

@Module({
  imports: [TypeOrmModule.forFeature([MailSettings, MailTemplate])],
  controllers: [MailController],
  providers: [MailService],
})
export class MailModule {}
