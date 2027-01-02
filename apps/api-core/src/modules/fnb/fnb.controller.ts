import { Body, Controller, Get, Param, Patch, Post, Put, Request, UnauthorizedException } from '@nestjs/common';
import { Authenticated } from '../../common/decorators/authenticated.decorator';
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
const tableSchema = z.object({
  id: z.string().uuid().optional(),
  label: z.string().trim().min(1).max(20),
  seats: z.number().int().min(1).max(20),
  zone: z.string().trim().min(1).max(40),
  posX: z.number().int().min(0).max(4000),
  posY: z.number().int().min(0).max(4000),
}).strict();
const combineSchema = z.object({
  tableIds: z.array(z.string().uuid()).min(2).max(12),
}).strict();
const uncombineSchema = z.object({ tableId: z.string().uuid() }).strict();
const settingsSchema = z.object({
  zones: z.array(z.string().trim().min(1).max(40)).min(1).max(12),
  statusColours: z.object({
    VACANT: z.string().trim(),
    OCCUPIED: z.string().trim(),
    FIRED: z.string().trim(),
  }).strict(),
}).strict();
const editorSchema = z.object({
  assigned: z.boolean(),
}).strict();

interface ActorRequest {
  user?: { id?: string; propertyId?: string; role?: string; canEditDiningTables?: boolean };
}

@Controller('fnb')
export class FnbController {
  constructor(private readonly fnb: FnbService) {}

  @Get('catalog')
  @Authenticated()
  async catalog(@Request() req: ActorRequest) {
    await this.fnb.assertCanUseFloor(this.actor(req));
    return this.fnb.catalog(this.propertyId(req));
  }

  @Get('floor')
  @Authenticated()
  floor(@Request() req: ActorRequest) {
    return this.fnb.floor(this.propertyId(req), this.actor(req));
  }

  @Post('tables')
  @Authenticated()
  saveTable(
    @Request() req: ActorRequest,
    @Body(new ZodValidationPipe(tableSchema)) body: {
      id?: string;
      label: string;
      seats: number;
      zone: string;
      posX: number;
      posY: number;
    },
  ) {
    return this.fnb.saveTable(this.propertyId(req), this.actor(req), body);
  }

  @Post('tables/combine')
  @Authenticated()
  combine(
    @Request() req: ActorRequest,
    @Body(new ZodValidationPipe(combineSchema)) body: { tableIds: string[] },
  ) {
    return this.fnb.combineTables(this.propertyId(req), this.actor(req), body.tableIds);
  }

  @Post('tables/uncombine')
  @Authenticated()
  uncombine(
    @Request() req: ActorRequest,
    @Body(new ZodValidationPipe(uncombineSchema)) body: { tableId: string },
  ) {
    return this.fnb.uncombineTables(this.propertyId(req), this.actor(req), body.tableId);
  }

  @Put('floor/settings')
  @Authenticated()
  saveSettings(
    @Request() req: ActorRequest,
    @Body(new ZodValidationPipe(settingsSchema)) body: {
      zones: string[];
      statusColours: { VACANT: string; OCCUPIED: string; FIRED: string };
    },
  ) {
    return this.fnb.saveFloorSettings(this.propertyId(req), this.actor(req), body);
  }

  @Get('floor/editors')
  @Authenticated()
  editors(@Request() req: ActorRequest) {
    return this.fnb.listEditors(this.propertyId(req), this.actor(req));
  }

  @Patch('floor/editors/:id')
  @Authenticated()
  assignEditor(
    @Request() req: ActorRequest,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(editorSchema)) body: { assigned: boolean },
  ) {
    return this.fnb.assignEditor(this.propertyId(req), this.actor(req), id, body.assigned);
  }

  @Get('orders')
  @Authenticated()
  async orders(@Request() req: ActorRequest) {
    await this.fnb.assertCanUseFloor(this.actor(req));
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

  private actor(req: ActorRequest): { id: string; role: string; canEditDiningTables?: boolean } {
    if (!req.user?.id || !req.user.role) {
      throw new UnauthorizedException('Staff session is required');
    }
    return {
      id: req.user.id,
      role: req.user.role,
      canEditDiningTables: req.user.canEditDiningTables,
    };
  }
}
