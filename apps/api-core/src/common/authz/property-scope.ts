import { ForbiddenException, NotFoundException } from '@nestjs/common';

/** Load first, then assert scope. A missing row and a foreign property both hide the record. */
export function assertPropertyScope(
  entityPropertyId: string | null | undefined,
  actorPropertyId: string | null | undefined,
): void {
  if (!actorPropertyId) {
    throw new ForbiddenException('Staff session is missing a property scope');
  }
  if (!entityPropertyId || entityPropertyId !== actorPropertyId) {
    throw new NotFoundException('Record not found');
  }
}
