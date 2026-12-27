import { z } from 'zod';

const calendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

const uuid = z.string().uuid();

export const loginSchema = z
  .object({
    email: z.string().email().max(100),
    password: z.string().min(6).max(200),
  })
  .strict();

export const createBookingSchema = z
  .object({
    guestId: uuid,
    roomId: uuid,
    checkInDate: calendarDate,
    checkOutDate: calendarDate,
    numberOfGuests: z.number().int().min(1).max(10),
    discountBasisPoints: z.number().int().min(0).max(10_000).optional(),
    discountReason: z.string().max(200).optional(),
    specialRequests: z.string().max(1000).optional(),
    internalNotes: z.string().max(1000).optional(),
    bookingSource: z.string().max(40).optional(),
  })
  .strict();

export const publicAvailabilitySchema = z
  .object({
    checkInDate: calendarDate,
    checkOutDate: calendarDate,
    guests: z.number().int().min(1).max(10),
    roomType: z.enum(['STANDARD', 'DELUXE', 'SUITE', 'FAMILY', 'PRESIDENTIAL']).optional(),
  })
  .strict();

export const staffAvailabilitySchema = publicAvailabilitySchema;

export const publicQuoteSchema = z
  .object({
    roomId: uuid,
    checkInDate: calendarDate,
    checkOutDate: calendarDate,
    numberOfGuests: z.number().int().min(1).max(10),
  })
  .strict();

export const publicBookingSchema = z
  .object({
    roomId: uuid,
    checkInDate: calendarDate,
    checkOutDate: calendarDate,
    numberOfGuests: z.number().int().min(1).max(10),
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    email: z.string().email().max(120),
    phone: z.string().trim().min(6).max(30),
    specialRequests: z.string().max(1000).optional(),
  })
  .strict();

export const publicLookupSchema = z
  .object({
    confirmationNumber: z
      .string()
      .trim()
      .regex(/^BH\d{8}[0-9A-F]{8}$/i, 'Confirmation reference is invalid'),
  })
  .strict();

export const updateBookingSchema = z
  .object({
    roomId: uuid.optional(),
    checkInDate: calendarDate.optional(),
    checkOutDate: calendarDate.optional(),
    numberOfGuests: z.number().int().min(1).max(10).optional(),
    discountBasisPoints: z.number().int().min(0).max(10_000).optional(),
    discountReason: z.string().max(200).optional(),
    specialRequests: z.string().max(1000).optional(),
    internalNotes: z.string().max(1000).optional(),
  })
  .strict();

export const switchPropertySchema = z
  .object({
    propertyId: uuid,
  })
  .strict();

export const incidentalChargeSchema = z
  .object({
    amount: z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, 'Amount must be a decimal string'),
    description: z.string().trim().min(2).max(120),
  })
  .strict();

const siteText = (max: number) => z.string().trim().min(1).max(max);
const siteImage = z
  .string()
  .trim()
  .max(500)
  .refine((value) => value === '' || /^https:\/\/[^\s]+$/.test(value), 'Image address must be an https URL');

export const siteContentSchema = z
  .object({
    heroTitle: siteText(120),
    heroBody: siteText(600),
    heroImageUrl: siteImage,
    aboutTitle: siteText(120),
    aboutBody: siteText(1200),
    contactEmail: z.string().trim().email().max(120),
    contactPhone: z.string().trim().max(30),
    roomsIntro: siteText(400),
    highlights: z
      .array(
        z
          .object({
            title: siteText(80),
            body: siteText(280),
          })
          .strict(),
      )
      .max(6),
  })
  .strict();

export const paymentSchema = z
  .object({
    amount: z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, 'Amount must be a decimal string'),
    paymentMethod: z.enum(['CASH', 'CARD', 'UPI', 'BANK_TRANSFER', 'CHEQUE']),
    reference: z.string().max(64).optional(),
    notes: z.string().max(500).optional(),
  })
  .strict();
