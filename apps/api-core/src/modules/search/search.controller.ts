import { Controller, Get, Query, Request, UnauthorizedException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { RequireCapability } from '../../common/decorators/capability.decorator';
import { SearchService } from './search.service';

interface ActorRequest {
  user?: { propertyId?: string };
}

@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @RequireCapability('search.read')
  search(@Request() req: ActorRequest, @Query('q') query: string) {
    if (!req.user?.propertyId) {
      throw new UnauthorizedException('Property scope is required');
    }
    return this.searchService.search(req.user.propertyId, typeof query === 'string' ? query : '');
  }
}
