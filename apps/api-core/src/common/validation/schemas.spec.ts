import {
  accountBookingUpdateSchema,
  loginSchema,
  publicAvailabilitySchema,
  publicBookingSchema,
  publicLookupSchema,
  siteContentSchema,
  sitePublishSchema,
  siteRevisionParamSchema,
} from './schemas';

const legacy = {
  heroTitle: 'Title',
  heroBody: 'Body',
  heroImageUrl: '',
  aboutTitle: 'About',
  aboutBody: 'About body',
  contactEmail: 'stay@example.com',
  contactPhone: '',
  roomsIntro: 'Rooms',
  highlights: [],
};

const booking = {
  roomId: '11111111-1111-4111-8111-111111111111',
  checkInDate: '2027-01-10',
  checkOutDate: '2027-01-12',
  numberOfGuests: 2,
  firstName: 'Asha',
  lastName: 'Menon',
  email: 'asha@example.com',
  phone: '9876543210',
};

describe('public request schemas', () => {
  it('accepts a normal availability search', () => {
    expect(publicAvailabilitySchema.parse({ checkInDate: '2027-01-10', checkOutDate: '2027-01-12', guests: 2 })).toMatchObject({ guests: 2 });
  });

  it.each([
    { checkInDate: '10-01-2027', checkOutDate: '2027-01-12', guests: 2 },
    { checkInDate: '2027-01-10', checkOutDate: '2027-01-12', guests: 0 },
    { checkInDate: '2027-01-10', checkOutDate: '2027-01-12', guests: 11 },
    { checkInDate: '2027-01-10', checkOutDate: '2027-01-12', guests: 2.5 },
    { checkInDate: '2027-01-10', checkOutDate: '2027-01-12', guests: 2, roomType: 'CABIN' },
    { checkInDate: '2027-01-10', checkOutDate: '2027-01-12', guests: 2, extra: true },
  ])('rejects availability %j', (body) => {
    expect(publicAvailabilitySchema.safeParse(body).success).toBe(false);
  });

  it('accepts a complete booking and rejects a bad email, short phone, and unknown field', () => {
    expect(publicBookingSchema.safeParse(booking).success).toBe(true);
    expect(publicBookingSchema.safeParse({ ...booking, email: 'not-an-email' }).success).toBe(false);
    expect(publicBookingSchema.safeParse({ ...booking, phone: '123' }).success).toBe(false);
    expect(publicBookingSchema.safeParse({ ...booking, cardNumber: '4111' }).success).toBe(false);
    expect(publicBookingSchema.safeParse({ ...booking, firstName: '   ' }).success).toBe(false);
  });

  it.each(['BH20260101ABCDEF12', 'bh20260101abcdef12'])('accepts confirmation %s', (confirmationNumber) => {
    expect(publicLookupSchema.parse({ confirmationNumber }).confirmationNumber).toBe(confirmationNumber);
  });

  it.each(['', 'BH123', 'XX20260101ABCDEF12', 'BH20260101ABCDEF1G', ' BH20260101ABCDEF12 extra'])(
    'rejects confirmation %j',
    (confirmationNumber) => {
      expect(publicLookupSchema.safeParse({ confirmationNumber }).success).toBe(false);
    },
  );

  it('rejects an empty account update and accepts a single field', () => {
    expect(accountBookingUpdateSchema.safeParse({}).success).toBe(false);
    expect(accountBookingUpdateSchema.safeParse({ specialRequests: 'Late arrival' }).success).toBe(true);
    expect(accountBookingUpdateSchema.safeParse({ numberOfGuests: 0 }).success).toBe(false);
  });
});

describe('staff and site schemas', () => {
  it('accepts a staff login and rejects a short password', () => {
    expect(loginSchema.safeParse({ email: 'desk@example.com', password: 'secret1' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'desk@example.com', password: '123' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'desk@example.com', password: 'secret1', role: 'OWNER' }).success).toBe(false);
  });

  it('accepts https images and #section links, and rejects script links', () => {
    expect(siteContentSchema.safeParse({ ...legacy, heroImageUrl: 'https://cdn.example.com/hero.jpg', announcementLink: '#book' }).success).toBe(true);
    expect(siteContentSchema.safeParse({ ...legacy, heroImageUrl: 'http://cdn.example.com/hero.jpg' }).success).toBe(false);
    expect(siteContentSchema.safeParse({ ...legacy, announcementLink: 'javascript:alert(1)' }).success).toBe(false);
    expect(siteContentSchema.safeParse({ ...legacy, contactEmail: 'stay' }).success).toBe(false);
    expect(siteContentSchema.safeParse({ ...legacy, heroTitle: '' }).success).toBe(false);
    expect(siteContentSchema.safeParse({ ...legacy, hiddenSections: ['about', 'rooms'] }).success).toBe(true);
    expect(siteContentSchema.safeParse({ ...legacy, hiddenSections: ['secret'] }).success).toBe(false);
  });

  it('rejects a gallery image without an address and more than twelve photos', () => {
    expect(siteContentSchema.safeParse({ ...legacy, gallery: [{ imageUrl: '', caption: '' }] }).success).toBe(false);
    const photos = Array.from({ length: 13 }, (_, index) => ({ imageUrl: `https://cdn.example.com/${index}.jpg`, caption: '' }));
    expect(siteContentSchema.safeParse({ ...legacy, gallery: photos }).success).toBe(false);
  });

  it('accepts an empty publish body and rejects a zero draft version', () => {
    expect(sitePublishSchema.parse(undefined)).toEqual({});
    expect(sitePublishSchema.safeParse({ draftVersion: 0 }).success).toBe(false);
    expect(sitePublishSchema.safeParse({ note: 'x'.repeat(201) }).success).toBe(false);
  });

  it.each(['1', '12', '999999999'])('accepts revision %s', (version) => {
    expect(siteRevisionParamSchema.parse({ version }).version).toBe(version);
  });

  it.each(['0', '01', '-1', '1.2', '1000000000', ''])('rejects revision %j', (version) => {
    expect(siteRevisionParamSchema.safeParse({ version }).success).toBe(false);
  });
});
