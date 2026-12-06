import { describe, expect, it } from 'vitest';
import { getCodeFromFragment } from './login-code';

describe('Discord login link fragment', () => {
  it('reads only a valid one-time code from the URL fragment', () => {
    expect(getCodeFromFragment('#code=0123456789abcdef0123456789abcdef')).toBe('0123456789abcdef0123456789abcdef');
    expect(getCodeFromFragment('#code=invalid')).toBe('');
    expect(getCodeFromFragment('#other=0123456789abcdef0123456789abcdef')).toBe('');
  });
});
