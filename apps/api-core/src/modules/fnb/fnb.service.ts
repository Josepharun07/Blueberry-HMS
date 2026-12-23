import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { applyBasisPoints } from '../../common/money/money';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity';
import { FolioService } from '../folio/folio.service';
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
import {
  KitchenTicketStatus,
  OutletOrderStatus,
  nextTicketStatus,
  ticketAgeSeconds,
} from './fnb-state';

const FNB_TAX_BASIS_POINTS = 500;

@Injectable()
export class FnbService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly folios: FolioService,
    @InjectRepository(PrepStation) private readonly stations: Repository<PrepStation>,
    @InjectRepository(MenuItem) private readonly menu: Repository<MenuItem>,
    @InjectRepository(DiningTable) private readonly tables: Repository<DiningTable>,
    @InjectRepository(OutletOrder) private readonly orders: Repository<OutletOrder>,
    @InjectRepository(OutletOrderLine) private readonly lines: Repository<OutletOrderLine>,
    @InjectRepository(KitchenTicket) private readonly tickets: Repository<KitchenTicket>,
    @InjectRepository(PrintJob) private readonly printJobs: Repository<PrintJob>,
    @InjectRepository(Booking) private readonly bookings: Repository<Booking>,
    @InjectRepository(PosDraft) private readonly drafts: Repository<PosDraft>,
  ) {}

  async catalog(propertyId: string) {
    const [stations, items, tables] = await Promise.all([
      this.stations.find({ where: { propertyId }, order: { name: 'ASC' } }),
      this.menu.find({ where: { propertyId, isAvailable: true }, order: { category: 'ASC', name: 'ASC' } }),
      this.tables.find({ where: { propertyId }, order: { label: 'ASC' } }),
    ]);
    return { stations, items, tables };
  }

  async listOrders(propertyId: string) {
    const orders = await this.orders.find({
      where: { propertyId, status: In([OutletOrderStatus.OPEN, OutletOrderStatus.FIRED]) },
      order: { createdAt: 'DESC' },
    });
    return Promise.all(orders.map((order) => this.presentOrder(order)));
  }

  async openOrder(propertyId: string, userId: string, tableId: string) {
    const table = await this.tables.findOne({ where: { id: tableId, propertyId } });
    if (!table) {
      throw new NotFoundException('Table not found');
    }
    const existing = await this.orders.findOne({
      where: { propertyId, tableId, status: In([OutletOrderStatus.OPEN, OutletOrderStatus.FIRED]) },
    });
    if (existing) {
      return this.presentOrder(existing);
    }
    const order = await this.orders.save(
      this.orders.create({
        propertyId,
        tableId,
        openedBy: userId,
        status: OutletOrderStatus.OPEN,
      }),
    );
    return this.presentOrder(order);
  }

  async addLine(propertyId: string, orderId: string, menuItemId: string, quantity: number) {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      throw new BadRequestException('Quantity must be from 1 to 20');
    }
    const order = await this.requireOrder(propertyId, orderId);
    if (order.status !== OutletOrderStatus.OPEN) {
      throw new ConflictException('Fired checks cannot be edited');
    }
    const item = await this.menu.findOne({ where: { id: menuItemId, propertyId, isAvailable: true } });
    if (!item) {
      throw new NotFoundException('Menu item not found');
    }
    await this.lines.save(
      this.lines.create({
        propertyId,
        orderId: order.id,
        menuItemId: item.id,
        name: item.name,
        quantity,
        unitPricePaise: item.pricePaise,
        stationId: item.stationId,
      }),
    );
    await this.reprice(order);
    return this.presentOrder(order);
  }

  async fire(propertyId: string, orderId: string) {
    return this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(OutletOrder, { where: { id: orderId, propertyId } });
      if (!order) {
        throw new NotFoundException('Check not found');
      }
      if (order.status === OutletOrderStatus.FIRED) {
        return this.presentOrder(order);
      }
      if (order.status !== OutletOrderStatus.OPEN) {
        throw new ConflictException('Only an open check can be fired');
      }
      const lines = await manager.find(OutletOrderLine, { where: { orderId: order.id } });
      if (lines.length === 0) {
        throw new BadRequestException('Add at least one item before firing');
      }
      await this.decrementInventory(manager, propertyId, lines);
      const table = await manager.findOne(DiningTable, { where: { id: order.tableId, propertyId } });
      const firedAt = new Date();
      const byStation = new Map<string, OutletOrderLine[]>();
      for (const line of lines) {
        const group = byStation.get(line.stationId) ?? [];
        group.push(line);
        byStation.set(line.stationId, group);
      }
      for (const [stationId, stationLines] of byStation) {
        const station = await manager.findOne(PrepStation, { where: { id: stationId, propertyId } });
        const items = stationLines.map((line) => ({ name: line.name, quantity: line.quantity }));
        await manager.save(
          manager.create(KitchenTicket, {
            propertyId,
            orderId: order.id,
            stationId,
            tableLabel: table?.label ?? 'Table',
            status: KitchenTicketStatus.QUEUED,
            firedAt,
            items,
          }),
        );
        await manager.save(
          manager.create(PrintJob, {
            propertyId,
            orderId: order.id,
            stationCode: station?.code ?? 'KITCHEN',
            status: 'QUEUED',
            body: `${table?.label ?? 'Table'}\n${items.map((item) => `${item.quantity} x ${item.name}`).join('\n')}`,
          }),
        );
      }
      order.status = OutletOrderStatus.FIRED;
      order.firedAt = firedAt;
      await manager.save(order);
      return this.presentOrder(order);
    });
  }

  async kitchenBoard(propertyId: string) {
    const tickets = await this.tickets.find({
      where: {
        propertyId,
        status: In([KitchenTicketStatus.QUEUED, KitchenTicketStatus.PREP, KitchenTicketStatus.READY]),
      },
      order: { firedAt: 'ASC' },
    });
    const stations = await this.stations.find({ where: { propertyId } });
    const stationName = new Map(stations.map((station) => [station.id, station.name]));
    const now = new Date();
    return tickets.map((ticket) => ({
      id: ticket.id,
      orderId: ticket.orderId,
      station: stationName.get(ticket.stationId) ?? 'Station',
      tableLabel: ticket.tableLabel,
      status: ticket.status,
      ageSeconds: ticketAgeSeconds(ticket.firedAt, now),
      items: ticket.items,
    }));
  }

  async bump(propertyId: string, ticketId: string) {
    const ticket = await this.tickets.findOne({ where: { id: ticketId, propertyId } });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }
    try {
      ticket.status = nextTicketStatus(ticket.status);
    } catch (error) {
      throw new ConflictException(error instanceof Error ? error.message : 'Ticket cannot be bumped');
    }
    await this.tickets.save(ticket);
    return ticket;
  }

  async inHouse(propertyId: string) {
    const stays = await this.bookings.find({
      where: { propertyId, status: BookingStatus.CHECKED_IN },
      order: { checkInDate: 'ASC' },
    });
    return stays.map((stay) => ({
      bookingId: stay.id,
      roomNumber: stay.room?.roomNumber ?? '',
      guestName: `${stay.guest?.firstName ?? ''} ${stay.guest?.lastName ?? ''}`.trim(),
    }));
  }

  async roomCharge(
    propertyId: string,
    orderId: string,
    input: { bookingId: string; roomNumber: string; guestLastName: string },
  ) {
    return this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(OutletOrder, { where: { id: orderId, propertyId } });
      if (!order) {
        throw new NotFoundException('Check not found');
      }
      if (order.status === OutletOrderStatus.CLOSED && order.bookingId === input.bookingId) {
        return this.presentOrder(order);
      }
      if (order.status !== OutletOrderStatus.FIRED) {
        throw new ConflictException('Fire the check before charging a room');
      }
      const stay = await manager.findOne(Booking, {
        where: { id: input.bookingId, propertyId, status: BookingStatus.CHECKED_IN },
      });
      const roomMatches = stay?.room?.roomNumber === input.roomNumber.trim();
      const nameMatches = stay?.guest?.lastName?.toLowerCase() === input.guestLastName.trim().toLowerCase();
      if (!stay || !roomMatches || !nameMatches) {
        throw new BadRequestException('Room and guest name do not match an in-house stay');
      }
      await this.folios.postCharge(manager, stay.id, {
        amountPaise: order.subtotalPaise,
        description: `Restaurant check ${order.id.slice(0, 8)}`,
        sourceType: 'outlet_order',
        sourceId: order.id,
      });
      if (order.taxPaise > 0) {
        await this.folios.postCharge(manager, stay.id, {
          amountPaise: order.taxPaise,
          description: 'Restaurant tax',
          sourceType: 'outlet_order',
          sourceId: order.id,
        });
      }
      order.status = OutletOrderStatus.CLOSED;
      order.closedAt = new Date();
      order.settlement = 'ROOM';
      order.bookingId = stay.id;
      await manager.save(order);
      return this.presentOrder(order);
    });
  }

  async settleCash(propertyId: string, orderId: string) {
    const order = await this.requireOrder(propertyId, orderId);
    if (order.status === OutletOrderStatus.CLOSED && order.settlement === 'CASH') {
      return this.presentOrder(order);
    }
    if (order.status !== OutletOrderStatus.FIRED) {
      throw new ConflictException('Fire the check before settling it');
    }
    order.status = OutletOrderStatus.CLOSED;
    order.closedAt = new Date();
    order.settlement = 'CASH';
    await this.orders.save(order);
    return this.presentOrder(order);
  }

  async saveDraft(
    propertyId: string,
    userId: string,
    input: { clientDraftId: string; tableId: string; lines: Array<{ menuItemId: string; quantity: number }> },
  ) {
    const table = await this.tables.findOne({ where: { id: input.tableId, propertyId } });
    if (!table) {
      throw new NotFoundException('Table not found');
    }
    if (input.lines.length === 0 || input.lines.length > 40) {
      throw new BadRequestException('A draft needs between 1 and 40 lines');
    }
    for (const line of input.lines) {
      const item = await this.menu.findOne({ where: { id: line.menuItemId, propertyId, isAvailable: true } });
      if (!item) {
        throw new NotFoundException('Menu item not found');
      }
    }
    const existing = await this.drafts.findOne({
      where: { propertyId, clientDraftId: input.clientDraftId },
    });
    if (existing) {
      return existing;
    }
    return this.drafts.save(this.drafts.create({
      propertyId,
      clientDraftId: input.clientDraftId,
      tableId: input.tableId,
      lines: input.lines,
      status: 'OPEN',
      createdBy: userId,
    }));
  }

  listDrafts(propertyId: string) {
    return this.drafts.find({
      where: { propertyId, status: 'OPEN' },
      order: { createdAt: 'DESC' },
      take: 50,
    });
  }

  async listPrintJobs(propertyId: string) {
    return this.printJobs.find({ where: { propertyId }, order: { createdAt: 'DESC' }, take: 30 });
  }

  private async requireOrder(propertyId: string, orderId: string) {
    const order = await this.orders.findOne({ where: { id: orderId, propertyId } });
    if (!order) {
      throw new NotFoundException('Check not found');
    }
    return order;
  }

  private async reprice(order: OutletOrder) {
    const lines = await this.lines.find({ where: { orderId: order.id } });
    const subtotal = lines.reduce((sum, line) => sum + line.unitPricePaise * line.quantity, 0);
    order.subtotalPaise = subtotal;
    order.taxPaise = applyBasisPoints(subtotal, FNB_TAX_BASIS_POINTS);
    order.totalPaise = subtotal + order.taxPaise;
    await this.orders.save(order);
  }

  private async presentOrder(order: OutletOrder) {
    const [table, lines] = await Promise.all([
      this.tables.findOne({ where: { id: order.tableId } }),
      this.lines.find({ where: { orderId: order.id }, order: { createdAt: 'ASC' } }),
    ]);
    return {
      id: order.id,
      tableId: order.tableId,
      tableLabel: table?.label ?? '',
      status: order.status,
      settlement: order.settlement,
      subtotalPaise: order.subtotalPaise,
      taxPaise: order.taxPaise,
      totalPaise: order.totalPaise,
      lines: lines.map((line) => ({
        id: line.id,
        name: line.name,
        quantity: line.quantity,
        unitPricePaise: line.unitPricePaise,
      })),
    };
  }

  private async decrementInventory(
    manager: DataSource['manager'],
    propertyId: string,
    lines: OutletOrderLine[],
  ) {
    const needed = new Map<string, number>();
    for (const line of lines) {
      const recipe = await manager.find(RecipeLine, { where: { propertyId, menuItemId: line.menuItemId } });
      for (const ingredient of recipe) {
        needed.set(
          ingredient.inventoryItemId,
          (needed.get(ingredient.inventoryItemId) ?? 0) + ingredient.quantity * line.quantity,
        );
      }
    }
    for (const [inventoryItemId, quantity] of needed) {
      const item = await manager.findOne(InventoryItem, {
        where: { id: inventoryItemId, propertyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!item || item.quantityOnHand < quantity) {
        throw new ConflictException(`${item?.name ?? 'Ingredient'} is short for this check`);
      }
      item.quantityOnHand -= quantity;
      await manager.save(item);
    }
  }
}
