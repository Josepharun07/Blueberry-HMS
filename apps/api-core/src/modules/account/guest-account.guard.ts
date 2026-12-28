import { CanActivate, createParamDecorator, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { bearerToken, SupabaseAuthService, type SupabaseIdentity } from '../../common/supabase/supabase-auth.service';
import { AccountService } from './account.service';
import type { GuestAccount } from './entities/guest-account.entity';

export interface GuestSession {
  account: GuestAccount;
  identity: SupabaseIdentity;
}

type GuestRequest = Request & { guestSession?: GuestSession };

/** Accepts only a Supabase access token in the Authorization header. Staff cookies are ignored. */
@Injectable()
export class GuestAccountGuard implements CanActivate {
  constructor(
    private readonly supabase: SupabaseAuthService,
    private readonly accounts: AccountService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<GuestRequest>();
    const identity = await this.supabase.verifyAccessToken(bearerToken(request.headers.authorization));
    const account = await this.accounts.ensureAccount(identity);
    request.guestSession = { account, identity };
    return true;
  }
}

export const CurrentGuest = createParamDecorator((_: unknown, context: ExecutionContext): GuestSession => {
  return context.switchToHttp().getRequest<GuestRequest>().guestSession!;
});
