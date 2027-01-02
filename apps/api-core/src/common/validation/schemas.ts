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
  .refine((value) => value === '' || /^https:\/\/[^\s"'<>]+$/.test(value), 'Image address must be an https URL');

const optionalSiteText = (max: number) => z.string().trim().max(max);
const siteLink = z
  .string()
  .trim()
  .max(500)
  .refine(
    (value) => value === '' || /^https:\/\/[^\s"'<>]+$/.test(value) || /^#[a-z0-9-]{1,40}$/.test(value),
    'Link must be an https URL or a #section',
  );
const siteItem = (titleMax: number, bodyMax: number) =>
  z.object({ title: siteText(titleMax), body: siteText(bodyMax) }).strict();

export const SITE_SECTIONS = ['about', 'highlights', 'rooms', 'gallery', 'faq', 'lookup'] as const;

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
    highlights: z.array(siteItem(80, 280)).max(6),
    announcement: optionalSiteText(160).optional(),
    announcementLink: siteLink.optional(),
    heroKicker: optionalSiteText(60).optional(),
    heroCta: optionalSiteText(40).optional(),
    aboutKicker: optionalSiteText(60).optional(),
    aboutImageUrl: siteImage.optional(),
    roomsTitle: optionalSiteText(120).optional(),
    roomTypes: z
      .array(
        z
          .object({
            type: z.enum(['STANDARD', 'DELUXE', 'SUITE', 'FAMILY', 'PRESIDENTIAL']),
            title: optionalSiteText(80),
            body: optionalSiteText(280),
            imageUrl: siteImage,
          })
          .strict(),
      )
      .max(5)
      .refine((items) => new Set(items.map((item) => item.type)).size === items.length, 'Each room type appears once')
      .optional(),
    galleryTitle: optionalSiteText(120).optional(),
    gallery: z
      .array(z.object({ imageUrl: siteImage.refine((value) => value !== '', 'Image address is required'), caption: optionalSiteText(120) }).strict())
      .max(12)
      .optional(),
    sections: z
      .array(
        z
          .object({
            title: siteText(120),
            body: siteText(1200),
            imageUrl: siteImage,
            linkLabel: optionalSiteText(40),
            linkUrl: siteLink,
          })
          .strict(),
      )
      .max(8)
      .optional(),
    faqTitle: optionalSiteText(120).optional(),
    faqs: z.array(siteItem(160, 800)).max(12).optional(),
    bookingTitle: optionalSiteText(120).optional(),
    bookingIntro: optionalSiteText(400).optional(),
    lookupTitle: optionalSiteText(120).optional(),
    lookupIntro: optionalSiteText(400).optional(),
    contactAddress: optionalSiteText(240).optional(),
    footerText: optionalSiteText(240).optional(),
    seoTitle: optionalSiteText(70).optional(),
    seoDescription: optionalSiteText(170).optional(),
    hiddenSections: z.array(z.enum(SITE_SECTIONS)).max(SITE_SECTIONS.length).optional(),
  })
  .strict();

export const sitePublishSchema = z
  .object({
    note: z.string().trim().max(200).optional(),
    draftVersion: z.number().int().min(1).optional(),
  })
  .strict()
  .default({});

export const siteRevisionParamSchema = z
  .object({ version: z.string().regex(/^[1-9]\d{0,8}$/) })
  .strict();

export const supabaseLoginSchema = z
  .object({ staffPassword: z.string().min(6).max(200).optional() })
  .strict()
  .default({});

export const acceptInviteSchema = z
  .object({
    password: z
      .string()
      .min(12)
      .max(128)
      .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, 'Password must contain uppercase, lowercase, and a number'),
  })
  .strict();

export const accountProfileSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    phone: z.string().trim().max(30),
  })
  .strict();

export const accountBookingSchema = publicBookingSchema.omit({ email: true });

export const accountBookingUpdateSchema = z
  .object({
    checkInDate: calendarDate.optional(),
    checkOutDate: calendarDate.optional(),
    numberOfGuests: z.number().int().min(1).max(10).optional(),
    specialRequests: z.string().max(1000).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'Nothing to change');

export const accountCancelSchema = z
  .object({ reason: z.string().trim().max(200).optional() })
  .strict()
  .default({});

export const paymentSchema = z
  .object({
    amount: z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, 'Amount must be a decimal string'),
    paymentMethod: z.enum(['CASH', 'CARD', 'UPI', 'BANK_TRANSFER', 'CHEQUE']),
    reference: z.string().max(64).optional(),
    notes: z.string().max(500).optional(),
  })
  .strict();
