import { SetMetadata } from '@nestjs/common';
import { Capability } from '../authz/capabilities';

export const CAPABILITY_KEY = 'capability';
export const RequireCapability = (...capabilities: Capability[]) =>
  SetMetadata(CAPABILITY_KEY, capabilities);
