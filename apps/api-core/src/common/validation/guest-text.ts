import { BadRequestException } from '@nestjs/common';

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const TAGS = /<\/?[^>]+>/g;

export function cleanGuestText(value: string, max: number): string {
  return value.replace(CONTROL_CHARS, '').replace(TAGS, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function rejectCardLikeValue(value: string | undefined, field: string): void {
  if (!value) {
    return;
  }
  const digits = value.replace(/[\s-]/g, '');
  if (/^\d{12,19}$/.test(digits) || /\b(?:\d[ -]*?){13,19}\b/.test(value)) {
    throw new BadRequestException(`${field} looks like a card number and was rejected`);
  }
}

export function cleanPublicName(value: string): string {
  const cleaned = cleanGuestText(value, 80);
  if (cleaned.length < 1) {
    throw new BadRequestException('Guest name is required');
  }
  rejectCardLikeValue(cleaned, 'Name');
  return cleaned;
}

export function cleanPublicPhone(value: string): string {
  const cleaned = cleanGuestText(value, 30);
  if (cleaned.length < 6) {
    throw new BadRequestException('Phone number is required');
  }
  rejectCardLikeValue(cleaned, 'Phone');
  return cleaned;
}

export function cleanOptionalGuestText(value: string | undefined, max: number, field: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const cleaned = cleanGuestText(value, max);
  rejectCardLikeValue(cleaned, field);
  return cleaned;
}
