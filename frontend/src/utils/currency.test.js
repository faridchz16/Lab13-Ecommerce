import { describe, expect, it } from 'vitest';
import { formatPrice } from './currency.js';

// Intl may use a non-breaking space after "S/", so \s is used to match it.
describe('formatPrice', () => {
  it.each([
    ['3299.00', /^S\/\s3,299\.00$/],
    [59.9, /^S\/\s59\.90$/],
    ['0', /^S\/\s0\.00$/],
  ])('formats %s in soles', (value, expected) => {
    expect(formatPrice(value)).toMatch(expected);
  });

  it('returns a dash for values that are not numbers', () => {
    expect(formatPrice('abc')).toBe('—');
    expect(formatPrice(undefined)).toBe('—');
  });
});
