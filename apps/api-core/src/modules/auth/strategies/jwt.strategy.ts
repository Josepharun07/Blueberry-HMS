import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { UserService } from '../../user/user.service';
import { SessionService } from '../session.service';

export interface JwtPayload {
  sub: string;
  role: string;
  csrf: string;
  sid: string;
  aud: string;
  propertyId: string;
}

function tokenFromRequest(req: Request): string | null {
  const cookie = req?.cookies?.bh_access;
  if (typeof cookie === 'string' && cookie.length > 0) {
    return cookie;
  }
  return ExtractJwt.fromAuthHeaderAsBearerToken()(req);
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly userService: UserService,
    private readonly sessions: SessionService,
  ) {
    const secret = configService.getOrThrow<string>('JWT_SECRET');
    super({
      jwtFromRequest: tokenFromRequest,
      ignoreExpiration: false,
      secretOrKey: secret,
      audience: 'staff',
    });
  }

  async validate(payload: JwtPayload) {
    if (!payload?.sub || !payload.csrf || !payload.sid || payload.aud !== 'staff') {
      throw new UnauthorizedException('Invalid token');
    }

    const [session, user] = await Promise.all([
      this.sessions.get(payload.sid),
      this.userService.findAuthUser(payload.sub),
    ]);
    if (!session || session.userId !== payload.sub || session.csrf !== payload.csrf) {
      throw new UnauthorizedException('Session expired');
    }
    if (!user || user.status !== 'ACTIVE' || user.role === 'GUEST') {
      throw new UnauthorizedException('Invalid token');
    }

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      status: user.status,
      canEditDiningTables: user.role === 'SUPER_ADMIN' || user.role === 'OWNER' || user.canEditDiningTables === true,
      csrf: payload.csrf,
      sid: payload.sid,
      propertyId: session.propertyId,
    };
  }
}
