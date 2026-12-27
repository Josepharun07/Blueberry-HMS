export interface SiteHighlight {
  title: string;
  body: string;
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
};

export function cleanSiteText(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}
