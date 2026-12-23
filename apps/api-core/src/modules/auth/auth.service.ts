import { ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { User } from '../user/entities/user.entity';
import { UserService } from '../user/user.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { UserRole } from '../../common/enums/user-role.enum';
import { UserStatus } from '../../common/enums/user-status.enum';
import { Property } from '../property/entities/property.entity';
import { SessionService } from './session.service';
import { canSwitchProperty } from '../../common/authz/property-access';

interface CookieResponse {
  cookie: (name: string, value: string, options: Record<string, unknown>) => void;
  clearCookie: (name: string, options: Record<string, unknown>) => void;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Property)
    private readonly propertyRepository: Repository<Property>,
    private readonly userService: UserService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly sessions: SessionService,
  ) {}

  async register(registerDto: RegisterDto) {
    if (this.config.get('ALLOW_PUBLIC_REGISTER') !== true) {
      throw new ForbiddenException('Registration is disabled');
    }

    const user = await this.userService.create({
      email: registerDto.email,
      password: registerDto.password,
      firstName: registerDto.firstName,
      lastName: registerDto.lastName,
      role: UserRole.GUEST,
    });

    return this.publicUser(user);
  }

  async login(loginDto: LoginDto, res: CookieResponse) {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.email = :email', { email: loginDto.email })
      .getOne();

    const passwordOk =
      !!user?.password && (await bcrypt.compare(loginDto.password, user.password));

    if (!user || !passwordOk || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Invalid credentials');
    }
    if (user.role === UserRole.GUEST) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const propertyId = await this.resolvePropertyId(user);
    const issued = await this.issueSession(user, propertyId, res);
    await this.userService.updateLastLogin(user.id, null);
    return issued;
  }

  async refresh(refreshToken: string | undefined, res: CookieResponse) {
    if (!refreshToken) {
      throw new UnauthorizedException('Session expired');
    }
    const csrf = randomBytes(32).toString('hex');
    const nextRefresh = randomBytes(32).toString('hex');
    const session = await this.sessions.rotate(refreshToken, { csrf, refreshToken: nextRefresh });
    const user = await this.userService.findOne(session.userId);
    if (!user || user.status !== UserStatus.ACTIVE) {
      await this.sessions.revokeSid(session.sid);
      throw new UnauthorizedException('Session expired');
    }
    const access = await this.signAccess(user, session.sid, csrf, session.propertyId);
    this.writeCookies(res, access, nextRefresh);
    return { user: this.publicUser(user), csrfToken: csrf };
  }

  async sessionProfile(user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
    status: string;
    propertyId: string;
  }) {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      status: user.status,
      propertyId: user.propertyId,
      canSwitchProperty: canSwitchProperty(user.role),
    };
  }

  async listSwitchableProperties(role: string, propertyId: string) {
    if (canSwitchProperty(role)) {
      const properties = await this.propertyRepository.find({
        where: { isActive: true },
        order: { name: 'ASC' },
        take: 50,
      });
      return properties.map((property) => this.publicProperty(property));
    }
    const property = await this.propertyRepository.findOne({ where: { id: propertyId, isActive: true } });
    return property ? [this.publicProperty(property)] : [];
  }

  async switchProperty(input: {
    sid: string;
    role: string;
    propertyId: string;
  }) {
    if (!canSwitchProperty(input.role)) {
      throw new ForbiddenException('Property switching requires an owner');
    }
    const property = await this.propertyRepository.findOne({
      where: { id: input.propertyId, isActive: true },
    });
    if (!property) {
      throw new NotFoundException('Property not found');
    }
    const session = await this.sessions.setProperty(input.sid, property.id);
    return { propertyId: session.propertyId, property: this.publicProperty(property) };
  }

  async logout(
    res: CookieResponse,
    input: { accessToken?: string; refreshToken?: string },
  ) {
    if (input.accessToken) {
      try {
        const payload = await this.jwtService.verifyAsync<{ sid?: string }>(input.accessToken);
        await this.sessions.revokeSid(payload.sid);
      } catch {
        // Access token may already be expired. Refresh revocation still runs.
      }
    }
    await this.sessions.revokeRefresh(input.refreshToken);
    res.clearCookie('bh_access', this.accessCookie());
    res.clearCookie('bh_refresh', this.refreshCookie());
    return { ok: true };
  }

  private async issueSession(user: User, propertyId: string, res: CookieResponse) {
    const csrf = randomBytes(32).toString('hex');
    const refreshToken = randomBytes(32).toString('hex');
    const session = await this.sessions.create({
      userId: user.id,
      role: user.role,
      propertyId,
      csrf,
      refreshToken,
    });
    const access = await this.signAccess(user, session.sid, csrf, propertyId);
    this.writeCookies(res, access, refreshToken);
    return { user: this.publicUser(user), csrfToken: csrf };
  }

  private signAccess(user: User, sid: string, csrf: string, propertyId: string) {
    return this.jwtService.signAsync({
      sub: user.id,
      role: user.role,
      csrf,
      sid,
      propertyId,
    });
  }

  private async resolvePropertyId(user: User): Promise<string> {
    if (user.propertyId) {
      return user.propertyId;
    }
    const property = await this.propertyRepository.findOne({ where: { isActive: true } });
    if (!property) {
      throw new UnauthorizedException('Staff account is not assigned to a property');
    }
    user.propertyId = property.id;
    await this.userRepository.save(user);
    return property.id;
  }

  private writeCookies(res: CookieResponse, access: string, refresh: string) {
    res.cookie('bh_access', access, this.accessCookie());
    res.cookie('bh_refresh', refresh, this.refreshCookie());
  }

  private accessCookie() {
    return {
      httpOnly: true,
      secure: this.config.get('NODE_ENV') === 'production',
      sameSite: 'strict' as const,
      path: '/api/v1',
      maxAge: Number(this.config.getOrThrow('JWT_EXPIRES_MS')),
    };
  }

  private refreshCookie() {
    return {
      httpOnly: true,
      secure: this.config.get('NODE_ENV') === 'production',
      sameSite: 'strict' as const,
      path: '/api/v1/auth',
      maxAge: Number(this.config.getOrThrow('REFRESH_EXPIRES_MS')),
    };
  }

  private publicUser(user: User) {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      status: user.status,
    };
  }

  private publicProperty(property: Property) {
    return {
      id: property.id,
      name: property.name,
      city: property.city,
    };
  }
}
