import { Controller, Get } from '@nestjs/common';
import { RequireCapability } from '../../common/decorators/capability.decorator';

@Controller()
export class OutletStubsController {
  @Get('pos/status')
  @RequireCapability('pos.access')
  pos() {
    return {
      surface: 'pos',
      status: 'stub',
      message: 'Restaurant POS is reserved for a later phase. This route checks the staff auth boundary.',
    };
  }

  @Get('kds/status')
  @RequireCapability('kds.access')
  kds() {
    return {
      surface: 'kds',
      status: 'stub',
      message: 'Kitchen display is reserved for a later phase. This route checks the staff auth boundary.',
    };
  }
}
