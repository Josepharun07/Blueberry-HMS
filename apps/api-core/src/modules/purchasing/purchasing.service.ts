import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { InventoryItem } from '../fnb/entities/inventory-item.entity';
import { PurchaseOrder, PurchaseOrderStatus } from './entities/purchase-order.entity';
import { PurchaseOrderLine } from './entities/purchase-order-line.entity';
import { Supplier } from './entities/supplier.entity';

@Injectable()
export class PurchasingService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Supplier) private readonly suppliers: Repository<Supplier>,
    @InjectRepository(PurchaseOrder) private readonly orders: Repository<PurchaseOrder>,
    @InjectRepository(PurchaseOrderLine) private readonly lines: Repository<PurchaseOrderLine>,
    @InjectRepository(InventoryItem) private readonly inventory: Repository<InventoryItem>,
  ) {}

  async overview(propertyId: string) {
    const [suppliers, orders, stock] = await Promise.all([
      this.suppliers.find({ where: { propertyId }, order: { name: 'ASC' } }),
      this.orders.find({ where: { propertyId }, order: { createdAt: 'DESC' }, take: 50 }),
      this.inventory.find({ where: { propertyId }, order: { name: 'ASC' } }),
    ]);
    const lines = orders.length
      ? await this.lines.find({ where: orders.map((order) => ({ purchaseOrderId: order.id, propertyId })) })
      : [];
    return {
      suppliers,
      stock: stock.map((item) => ({
        id: item.id,
        name: item.name,
        unit: item.unit,
        quantityOnHand: item.quantityOnHand,
        parLevel: item.parLevel,
        belowPar: item.quantityOnHand < item.parLevel,
      })),
      orders: orders.map((order) => ({
        ...order,
        lines: lines.filter((line) => line.purchaseOrderId === order.id),
      })),
    };
  }

  async createSupplier(propertyId: string, name: string) {
    const existing = await this.suppliers.findOne({ where: { propertyId, name } });
    if (existing) {
      return existing;
    }
    return this.suppliers.save(this.suppliers.create({ propertyId, name }));
  }

  async setPar(propertyId: string, itemId: string, parLevel: number) {
    const item = await this.inventory.findOne({ where: { id: itemId, propertyId } });
    if (!item) {
      throw new NotFoundException('Inventory item not found');
    }
    item.parLevel = parLevel;
    return this.inventory.save(item);
  }

  async createOrder(
    propertyId: string,
    actorId: string,
    supplierId: string,
    lines: Array<{ inventoryItemId: string; quantity: number }>,
  ) {
    if (lines.length === 0 || lines.length > 40) {
      throw new BadRequestException('A purchase order needs between 1 and 40 lines');
    }
    return this.dataSource.transaction(async (manager) => {
      const supplier = await manager.findOne(Supplier, { where: { id: supplierId, propertyId } });
      if (!supplier) {
        throw new NotFoundException('Supplier not found');
      }
      const order = await manager.save(manager.create(PurchaseOrder, {
        propertyId,
        supplierId,
        status: PurchaseOrderStatus.ORDERED,
        createdBy: actorId,
        receivedAt: null,
      }));
      for (const line of lines) {
        const item = await manager.findOne(InventoryItem, { where: { id: line.inventoryItemId, propertyId } });
        if (!item) {
          throw new NotFoundException('Inventory item not found');
        }
        await manager.save(manager.create(PurchaseOrderLine, {
          propertyId,
          purchaseOrderId: order.id,
          inventoryItemId: item.id,
          quantity: line.quantity,
        }));
      }
      return order;
    });
  }

  async receive(propertyId: string, orderId: string) {
    return this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(PurchaseOrder, {
        where: { id: orderId, propertyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) {
        throw new NotFoundException('Purchase order not found');
      }
      if (order.status !== PurchaseOrderStatus.ORDERED) {
        throw new ConflictException('Only an ordered purchase can be received');
      }
      const lines = await manager.find(PurchaseOrderLine, { where: { purchaseOrderId: order.id, propertyId } });
      for (const line of lines) {
        const item = await manager.findOne(InventoryItem, {
          where: { id: line.inventoryItemId, propertyId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!item) {
          throw new NotFoundException('Inventory item not found');
        }
        item.quantityOnHand += line.quantity;
        await manager.save(item);
      }
      order.status = PurchaseOrderStatus.RECEIVED;
      order.receivedAt = new Date();
      return manager.save(order);
    });
  }
}
