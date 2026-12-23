import { Body, Controller, Get, Param, Post, Request, UnauthorizedException } from '@nestjs/common';
import { z } from 'zod';
import { RequireCapability } from '../../common/decorators/capability.decorator';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { PurchasingService } from './purchasing.service';

const supplierSchema = z.object({ name: z.string().trim().min(1).max(120) }).strict();
const parSchema = z.object({ parLevel: z.number().int().min(0).max(1_000_000) }).strict();
const orderSchema = z.object({
  supplierId: z.string().uuid(),
  lines: z.array(z.object({
    inventoryItemId: z.string().uuid(),
    quantity: z.number().int().min(1).max(100_000),
  }).strict()).min(1).max(40),
}).strict();

interface ActorRequest {
  user?: { id?: string; propertyId?: string };
}

@Controller('purchasing')
export class PurchasingController {
  constructor(private readonly purchasing: PurchasingService) {}

  @Get()
  @RequireCapability('inventory.read')
  overview(@Request() req: ActorRequest) {
    return this.purchasing.overview(this.propertyId(req));
  }

  @Post('suppliers')
  @RequireCapability('inventory.purchase')
  supplier(
    @Request() req: ActorRequest,
    @Body(new ZodValidationPipe(supplierSchema)) body: { name: string },
  ) {
    return this.purchasing.createSupplier(this.propertyId(req), body.name);
  }

  @Post('stock/:id/par')
  @RequireCapability('inventory.purchase')
  par(
    @Request() req: ActorRequest,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(parSchema)) body: { parLevel: number },
  ) {
    return this.purchasing.setPar(this.propertyId(req), id, body.parLevel);
  }

  @Post('orders')
  @RequireCapability('inventory.purchase')
  order(
    @Request() req: ActorRequest,
    @Body(new ZodValidationPipe(orderSchema)) body: {
      supplierId: string;
      lines: Array<{ inventoryItemId: string; quantity: number }>;
    },
  ) {
    if (!req.user?.id) {
      throw new UnauthorizedException('Staff session is required');
    }
    return this.purchasing.createOrder(this.propertyId(req), req.user.id, body.supplierId, body.lines);
  }

  @Post('orders/:id/receive')
  @RequireCapability('inventory.purchase')
  receive(@Request() req: ActorRequest, @Param('id') id: string) {
    return this.purchasing.receive(this.propertyId(req), id);
  }

  private propertyId(req: ActorRequest): string {
    if (!req.user?.propertyId) {
      throw new UnauthorizedException('Property scope is required');
    }
    return req.user.propertyId;
  }
}
