import { Global, Module } from '@nestjs/common';
import { SupabaseAuthService } from './supabase-auth.service';
import { RateLimitService } from '../guards/rate-limit.service';

@Global()
@Module({
  providers: [SupabaseAuthService, RateLimitService],
  exports: [SupabaseAuthService, RateLimitService],
})
export class SupabaseAuthModule {}
