import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Public } from '../../common/decorators/public.decorator';
import { Authenticated } from '../../common/decorators/authenticated.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { loginSchema, supabaseLoginSchema, switchPropertySchema, acceptInviteSchema } from '../../common/validation/schemas';
import { bearerToken } from '../../common/supabase/supabase-auth.service';

interface SessionResponse {
  cookie: (name: string, value: string, options: Record<string, unknown>) => void;
  clearCookie: (name: string, options: Record<string, unknown>) => void;
}

interface SessionUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  status: string;
  csrf: string;
  sid: string;
  propertyId: string;
}

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('register')
  @ApiOperation({ summary: 'Disabled unless ALLOW_PUBLIC_REGISTER=true outside production' })
  register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('login')
  @ApiOperation({ summary: 'Login. Sets httpOnly session cookies.' })
  login(
    @Body(new ZodValidationPipe(loginSchema)) loginDto: LoginDto,
    @Res({ passthrough: true }) res: SessionResponse,
  ) {
    return this.authService.login(loginDto, res);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('supabase')
  @ApiOperation({ summary: 'Exchange a Supabase sign-in for a staff session' })
  supabaseLogin(
    @Req() req: Request,
    @Body(new ZodValidationPipe(supabaseLoginSchema)) body: { staffPassword?: string },
    @Res({ passthrough: true }) res: SessionResponse,
  ) {
    return this.authService.loginWithSupabase(bearerToken(req.headers.authorization), body.staffPassword, res);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('invite/pending')
  @ApiOperation({ summary: 'Check whether this sign-in has a pending staff invite' })
  pendingInvite(@Req() req: Request) {
    return this.authService.pendingInvite(bearerToken(req.headers.authorization));
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('invite/accept')
  @ApiOperation({ summary: 'Accept a staff invite and open a staff session' })
  acceptInvite(
    @Req() req: Request,
    @Body(new ZodValidationPipe(acceptInviteSchema)) body: { password: string },
    @Res({ passthrough: true }) res: SessionResponse,
  ) {
    return this.authService.acceptInvite(bearerToken(req.headers.authorization), body.password, res);
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('refresh')
  refresh(@Req() req: Request, @Res({ passthrough: true }) res: SessionResponse) {
    const token = typeof req.cookies?.bh_refresh === 'string' ? req.cookies.bh_refresh : undefined;
    return this.authService.refresh(token, res);
  }

  @Public()
  @Post('logout')
  logout(@Req() req: Request, @Res({ passthrough: true }) res: SessionResponse) {
    const accessToken = typeof req.cookies?.bh_access === 'string' ? req.cookies.bh_access : undefined;
    const refreshToken = typeof req.cookies?.bh_refresh === 'string' ? req.cookies.bh_refresh : undefined;
    return this.authService.logout(res, { accessToken, refreshToken });
  }

  @Get('me')
  @Authenticated()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async me(@CurrentUser() user: SessionUser) {
    return {
      user: await this.authService.sessionProfile(user),
      csrfToken: user.csrf,
    };
  }

  @Get('properties')
  @Authenticated()
  @UseGuards(JwtAuthGuard)
  properties(@CurrentUser() user: SessionUser) {
    return this.authService.listSwitchableProperties(user.role, user.propertyId);
  }

  @Post('property')
  @Authenticated()
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  switchProperty(
    @CurrentUser() user: SessionUser,
    @Body(new ZodValidationPipe(switchPropertySchema)) body: { propertyId: string },
  ) {
    return this.authService.switchProperty({
      sid: user.sid,
      role: user.role,
      propertyId: body.propertyId,
    });
  }
}
