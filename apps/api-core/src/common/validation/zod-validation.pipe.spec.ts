import { BadRequestException } from '@nestjs/common';
import { ZodValidationPipe } from './zod-validation.pipe';
import { publicAvailabilitySchema } from './schemas';

describe('ZodValidationPipe', () => {
  const pipe = new ZodValidationPipe(publicAvailabilitySchema);

  it('returns the parsed body', () => {
    expect(pipe.transform({ checkInDate: '2027-02-01', checkOutDate: '2027-02-03', guests: 1 })).toEqual({
      checkInDate: '2027-02-01',
      checkOutDate: '2027-02-03',
      guests: 1,
    });
  });

  it('does not coerce a numeric string into a guest count', () => {
    expect(() => pipe.transform({ checkInDate: '2027-02-01', checkOutDate: '2027-02-03', guests: '2' })).toThrow(BadRequestException);
  });

  it('reports the failing field without accepting unknown keys', () => {
    try {
      pipe.transform({ checkInDate: 'soon', checkOutDate: '2027-02-03', guests: 1, admin: true });
      throw new Error('expected validation to fail');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      const body = (error as BadRequestException).getResponse() as { message: string; issues: Array<{ path: string }> };
      expect(body.message).toBe('Request failed validation');
      expect(body.issues.map((issue) => issue.path)).toEqual(expect.arrayContaining(['checkInDate', '']));
    }
  });
});
