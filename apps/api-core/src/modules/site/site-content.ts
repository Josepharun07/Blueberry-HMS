export interface SiteHighlight {
  title: string;
  body: string;
}

export interface SiteRoomType {
  type: 'STANDARD' | 'DELUXE' | 'SUITE' | 'FAMILY' | 'PRESIDENTIAL';
  title: string;
  body: string;
  imageUrl: string;
}

export interface SiteGalleryImage {
  imageUrl: string;
  caption: string;
}

export interface SiteSection {
  title: string;
  body: string;
  imageUrl: string;
  linkLabel: string;
  linkUrl: string;
}

export interface SitePageContent {
  heroTitle: string;
  heroBody: string;
  heroImageUrl: string;
  aboutTitle: string;
  aboutBody: string;
  contactEmail: string;
  contactPhone: string;
  roomsIntro: string;
  highlights: SiteHighlight[];
  announcement: string;
  announcementLink: string;
  heroKicker: string;
  heroCta: string;
  aboutKicker: string;
  aboutImageUrl: string;
  roomsTitle: string;
  roomTypes: SiteRoomType[];
  galleryTitle: string;
  gallery: SiteGalleryImage[];
  sections: SiteSection[];
  faqTitle: string;
  faqs: SiteHighlight[];
  bookingTitle: string;
  bookingIntro: string;
  lookupTitle: string;
  lookupIntro: string;
  contactAddress: string;
  footerText: string;
  seoTitle: string;
  seoDescription: string;
  hiddenSections: string[];
}

export const DEFAULT_SITE_CONTENT: SitePageContent = {
  heroTitle: 'A quiet stay in the hills.',
  heroBody: 'Blueberry Hills is a hill resort in Munnar. Choose dates, pick an open room, and send the reservation to the stay desk.',
  heroImageUrl: '',
  aboutTitle: 'The resort',
  aboutBody: 'Tea gardens, cool mornings, and rooms priced by the stay desk. The public site shows open rooms. The desk confirms the rate.',
  contactEmail: 'stay@blueberryhillsmunnar.in',
  contactPhone: '',
  roomsIntro: 'Rates below are the current starting rates. The desk prices the stay when the reservation is confirmed.',
  highlights: [
    { title: 'Hill setting', body: 'The resort sits above the tea gardens of Munnar.' },
    { title: 'Rooms', body: 'Standard, deluxe, suite, and family rooms are offered from the live room list.' },
    { title: 'Stay desk', body: 'A reservation request reaches the stay desk. Card numbers are never collected on this site.' },
  ],
  announcement: '',
  announcementLink: '',
  heroKicker: '',
  heroCta: 'Reserve a stay',
  aboutKicker: 'The resort',
  aboutImageUrl: '',
  roomsTitle: 'Choose a room type',
  roomTypes: [],
  galleryTitle: 'Around the hills',
  gallery: [],
  sections: [],
  faqTitle: 'Good to know',
  faqs: [],
  bookingTitle: 'Find an open room',
  bookingIntro: 'Search dates, review the quoted total, then send a reservation request. Card numbers are never collected.',
  lookupTitle: 'Look up a request',
  lookupIntro: 'Enter the confirmation reference from a website request. Contact details are not shown here.',
  contactAddress: '',
  footerText: '',
  seoTitle: '',
  seoDescription: '',
  hiddenSections: [],
};

export function cleanSiteText(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

/** Fills fields that older saved pages do not have and cleans every string. */
export function normalizeSiteContent(source: Partial<SitePageContent>): SitePageContent {
  const merged = { ...DEFAULT_SITE_CONTENT, ...source } as Record<string, unknown>;
  const clean = (value: unknown): unknown => {
    if (typeof value === 'string') return cleanSiteText(value);
    if (Array.isArray(value)) return value.map(clean);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clean(item)]));
    }
    return value;
  };
  const content = clean(merged) as SitePageContent;
  content.hiddenSections = [...new Set(content.hiddenSections)];
  return content;
}
