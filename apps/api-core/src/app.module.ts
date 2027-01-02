import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { CsrfGuard } from './common/guards/csrf.guard';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { LoggingModule } from './common/logging/logging.module';
import { RedisModule } from './common/redis/redis.module';
import { validateEnv } from './config/env.validation';
import { getTypeOrmConfig } from './config/typeorm.config';
import { AuthModule } from './modules/auth/auth.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { FolioModule } from './modules/folio/folio.module';
import { GuestsModule } from './modules/guests/guests.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OutboxModule } from './modules/outbox/outbox.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PropertyModule } from './modules/property/property.module';
import { PublicModule } from './modules/public/public.module';
import { ReportsModule } from './modules/reports/reports.module';
import { RoomsModule } from './modules/rooms/rooms.module';
import { FnbModule } from './modules/fnb/fnb.module';
import { OutletStubsModule } from './modules/stubs/outlet-stubs.module';
import { NightAuditModule } from './modules/night-audit/night-audit.module';
import { PurchasingModule } from './modules/purchasing/purchasing.module';
import { LocksModule } from './modules/locks/locks.module';
import { ChannelsModule } from './modules/channels/channels.module';
import { SearchModule } from './modules/search/search.module';
import { InsightsModule } from './modules/insights/insights.module';
import { SiteModule } from './modules/site/site.module';
import { SignageModule } from './modules/signage/signage.module';
import { MailModule } from './modules/mail/mail.module';
import { AccountModule } from './modules/account/account.module';
import { SupabaseAuthModule } from './common/supabase/supabase-auth.module';
import { clientIpOf, type GatewayRequest } from './common/guards/public-gateway';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env', '../../.env'],
      validate: validateEnv,
    }),
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }],
      getTracker: (req) => clientIpOf(req as GatewayRequest),
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => getTypeOrmConfig(configService),
      inject: [ConfigService],
    }),
    RedisModule,
    SupabaseAuthModule,
    LoggingModule,
    AuthModule,
    PropertyModule,
    BookingsModule,
    GuestsModule,
    RoomsModule,
    ReportsModule,
    FolioModule,
    OutboxModule,
    NotificationsModule,
    PaymentsModule,
    PublicModule,
    FnbModule,
    OutletStubsModule,
    NightAuditModule,
    PurchasingModule,
    LocksModule,
    ChannelsModule,
    SearchModule,
    InsightsModule,
    SiteModule,
    SignageModule,
    MailModule,
    AccountModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
  ],
})
export class AppModule {}
