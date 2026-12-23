import { Module } from '@nestjs/common';
import { OutletStubsController } from './outlet-stubs.controller';

@Module({
  controllers: [OutletStubsController],
})
export class OutletStubsModule {}
