import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Booking } from '../bookings/entities/booking.entity';
import { User } from '../user/entities/user.entity';
import { FolioModule } from '../folio/folio.module';
import { DiningFloorSettings } from './entities/dining-floor-settings.entity';
import { DiningTable } from './entities/dining-table.entity';
import { InventoryItem } from './entities/inventory-item.entity';
import { KitchenTicket } from './entities/kitchen-ticket.entity';
import { MenuItem } from './entities/menu-item.entity';
import { OutletOrderLine } from './entities/outlet-order-line.entity';
import { OutletOrder } from './entities/outlet-order.entity';
import { PrepStation } from './entities/prep-station.entity';
import { PosDraft } from './entities/pos-draft.entity';
import { PrintJob } from './entities/print-job.entity';
import { RecipeLine } from './entities/recipe-line.entity';
import { FnbController } from './fnb.controller';
import { FnbService } from './fnb.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PrepStation,
      MenuItem,
      InventoryItem,
      RecipeLine,
      DiningTable,
      DiningFloorSettings,
      User,
      OutletOrder,
      OutletOrderLine,
      KitchenTicket,
      PrintJob,
      PosDraft,
      Booking,
    ]),
    FolioModule,
  ],
  controllers: [FnbController],
  providers: [FnbService],
})
export class FnbModule {}
