import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole, RoleHierarchy } from '../enums/user-role.enum';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AUTHENTICATED_KEY } from '../decorators/authenticated.decorator';
import { CAPABILITY_KEY } from '../decorators/capability.decorator';
import { Capability, hasCapability } from '../authz/capabilities';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user as { role?: UserRole } | undefined;
    if (!user?.role) {
      return false;
    }

    const capabilities = this.reflector.getAllAndOverride<Capability[]>(CAPABILITY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (capabilities?.length) {
      const allowed = capabilities.every((capability) => hasCapability(user.role, capability));
      if (!allowed) {
        throw new ForbiddenException('Missing capability');
      }
      return true;
    }

    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>('roles', [
      context.getHandler(),
      context.getClass(),
    ]);
    if (requiredRoles?.length) {
      const userRoleLevel = RoleHierarchy[user.role] ?? 0;
      return requiredRoles.some((role) => userRoleLevel >= RoleHierarchy[role]);
    }

    const authenticatedOnly = this.reflector.getAllAndOverride<boolean>(AUTHENTICATED_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    return authenticatedOnly === true;
  }
}
