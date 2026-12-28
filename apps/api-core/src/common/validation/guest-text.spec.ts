import { BadRequestException } from '@nestjs/common';
import {
  cleanGuestText,
  cleanOptionalGuestText,
  cleanPublicName,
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

  it('rejects a blank name and a phone that is too short', () => {
    expect(() => cleanPublicName('   ')).toThrow(/required/);
    expect(() => cleanPublicName('<b></b>')).toThrow(/required/);
    expect(() => cleanPublicPhone('12345')).toThrow(/required/);
  });

  it('truncates text to the allowed length', () => {
    expect(cleanGuestText('abcdefghij', 4)).toBe('abcd');
    expect(cleanPublicName('A'.repeat(100))).toHaveLength(80);
  });

  it('leaves an omitted optional field unset and rejects a card number in notes', () => {
    expect(cleanOptionalGuestText(undefined, 100, 'Notes')).toBeUndefined();
    expect(cleanOptionalGuestText('  late arrival  ', 100, 'Notes')).toBe('late arrival');
    expect(() => cleanOptionalGuestText('4111-1111-1111-1111', 100, 'Notes')).toThrow(/card number/);
  });

  it('does not treat a short digit string as a card number', () => {
    expect(() => rejectCardLikeValue('12345678901', 'Notes')).not.toThrow();
    expect(() => rejectCardLikeValue(undefined, 'Notes')).not.toThrow();
  });
});
