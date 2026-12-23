import { Body, Controller, Get, Param, Post, Request, UnauthorizedException } from '@nestjs/common';
import { RequireCapability } from '../../common/decorators/capability.decorator';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { FnbService } from './fnb.service';
import { z } from 'zod';

const openOrderSchema = z.object({ tableId: z.string().uuid() }).strict();
const addLineSchema = z.object({
  menuItemId: z.string().uuid(),
  quantity: z.number().int().min(1).max(20),
}).strict();
const draftSchema = z.object({
  clientDraftId: z.string().trim().min(8).max(64),
  tableId: z.string().uuid(),
  lines: z.array(z.object({
    menuItemId: z.string().uuid(),
    quantity: z.number().int().min(1).max(20),
  }).strict()).min(1).max(40),
}).strict();
const roomChargeSchema = z.object({
  bookingId: z.string().uuid(),
  roomNumber: z.string().trim().min(1).max(20),
  guestLastName: z.string().trim().min(1).max(80),
}).strict();

interface ActorRequest {
  user?: { id?: string; propertyId?: string };
}

@Controller('fnb')
export class FnbController {
  constructor(private readonly fnb: FnbService) {}

  @Get('catalog')
  @RequireCapability('pos.access')
  catalog(@Request() req: ActorRequest) {
    return this.fnb.catalog(this.propertyId(req));
  }

  @Get('orders')
  @RequireCapability('pos.access')
  orders(@Request() req: ActorRequest) {
    return this.fnb.listOrders(this.propertyId(req));
  }

  @Post('orders')
  @RequireCapability('pos.order')
  open(
    @Request() req: ActorRequest,
    @Body(new ZodValidationPipe(openOrderSchema)) body: { tableId: string },
  ) {
    return this.fnb.openOrder(this.propertyId(req), this.userId(req), body.tableId);
  }

  @Post('orders/:id/lines')
  @RequireCapability('pos.order')
  addLine(
    @Request() req: ActorRequest,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(addLineSchema)) body: { menuItemId: string; quantity: number },
  ) {
    return this.fnb.addLine(this.propertyId(req), id, body.menuItemId, body.quantity);
  }

  @Post('orders/:id/fire')
  @RequireCapability('pos.order')
  fire(@Request() req: ActorRequest, @Param('id') id: string) {
    return this.fnb.fire(this.propertyId(req), id);
  }

  @Post('orders/:id/room-charge')
  @RequireCapability('pos.room_charge')
  roomCharge(
    @Request() req: ActorRequest,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(roomChargeSchema)) body: {
      bookingId: string;
      roomNumber: string;
      guestLastName: string;
    },
  ) {
    return this.fnb.roomCharge(this.propertyId(req), id, body);
  }

  @Post('orders/:id/cash')
  @RequireCapability('pos.order')
  cash(@Request() req: ActorRequest, @Param('id') id: string) {
    return this.fnb.settleCash(this.propertyId(req), id);
  }

  @Get('in-house')
  @RequireCapability('pos.room_charge')
  inHouse(@Request() req: ActorRequest) {
    return this.fnb.inHouse(this.propertyId(req));
  }

  @Get('kds/tickets')
  @RequireCapability('kds.access')
  tickets(@Request() req: ActorRequest) {
    return this.fnb.kitchenBoard(this.propertyId(req));
  }

  @Post('kds/tickets/:id/bump')
  @RequireCapability('kds.bump')
  bump(@Request() req: ActorRequest, @Param('id') id: string) {
    return this.fnb.bump(this.propertyId(req), id);
  }

  @Get('drafts')
  @RequireCapability('pos.order')
  drafts(@Request() req: ActorRequest) {
    return this.fnb.listDrafts(this.propertyId(req));
  }

  @Post('drafts')
  @RequireCapability('pos.order')
  saveDraft(
    @Request() req: ActorRequest,
    @Body(new ZodValidationPipe(draftSchema)) body: {
      clientDraftId: string;
      tableId: string;
      lines: Array<{ menuItemId: string; quantity: number }>;
    },
  ) {
    return this.fnb.saveDraft(this.propertyId(req), this.userId(req), body);
  }

  @Get('print-jobs')
  @RequireCapability('pos.access')
  printJobs(@Request() req: ActorRequest) {
    return this.fnb.listPrintJobs(this.propertyId(req));
  }

  private propertyId(req: ActorRequest): string {
    if (!req.user?.propertyId) {
      throw new UnauthorizedException('Property scope is required');
    }
    return req.user.propertyId;
  }

  private userId(req: ActorRequest): string {
    if (!req.user?.id) {
      throw new UnauthorizedException('Staff session is required');
    }
    return req.user.id;
  }
}
