import { siteContentSchema, sitePublishSchema } from '../../common/validation/schemas';
import { DEFAULT_SITE_CONTENT, normalizeSiteContent } from './site-content';

describe('site content', () => {
  const legacy = {
    heroTitle: 'Old title',
    heroBody: 'Old body',
    heroImageUrl: '',
    aboutTitle: 'About',
    aboutBody: 'About body',
    contactEmail: 'stay@example.com',
    contactPhone: '',
    roomsIntro: 'Rooms',
    highlights: [],
  };

  it('fills new fields on pages saved before the CMS', () => {
    const content = normalizeSiteContent(siteContentSchema.parse(legacy));
    expect(content.heroTitle).toBe('Old title');
    expect(content.bookingTitle).toBe(DEFAULT_SITE_CONTENT.bookingTitle);
    expect(content.faqs).toEqual([]);
    expect(siteContentSchema.safeParse(content).success).toBe(true);
  });

  it('rejects unsafe links and duplicate room types', () => {
    expect(siteContentSchema.safeParse({ ...legacy, announcementLink: 'javascript:alert(1)' }).success).toBe(false);
    const room = { type: 'SUITE', title: '', body: '', imageUrl: '' };
    expect(siteContentSchema.safeParse({ ...legacy, roomTypes: [room, room] }).success).toBe(false);
  });

  it('accepts an empty publish body', () => {
    expect(sitePublishSchema.parse(undefined)).toEqual({});
    expect(sitePublishSchema.parse({})).toEqual({});
  });
});
