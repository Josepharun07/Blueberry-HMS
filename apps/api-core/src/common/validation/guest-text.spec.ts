import { BadRequestException } from '@nestjs/common';
import {
  cleanGuestText,
  cleanPublicPhone,
  rejectCardLikeValue,
} from './guest-text';

describe('guest text sanitization', () => {
  it('strips control characters and markup from guest text', () => {
    expect(cleanGuestText('  Ada\u0007 <b>Lovelace</b>  ', 80)).toBe('Ada Lovelace');
  });

  it('rejects values that look like card numbers', () => {
    expect(() => rejectCardLikeValue('4111 1111 1111 1111', 'Phone')).toThrow(BadRequestException);
    expect(() => cleanPublicPhone('4111111111111111')).toThrow(/card number/);
  });

  it('keeps an ordinary phone number', () => {
    expect(cleanPublicPhone('+91 98000 11111')).toBe('+91 98000 11111');
  });
});
