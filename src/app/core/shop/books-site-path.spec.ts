import { describe, expect, it } from 'vitest';
import { isBooksSitePath } from './books-site-path';

describe('isBooksSitePath', () => {
  it('treats the public shelf and books admin as the books site', () => {
    expect(isBooksSitePath('/')).toBe(true);
    expect(isBooksSitePath('/stories')).toBe(true);
    expect(isBooksSitePath('/stories/the-brass-lamp')).toBe(true);
    expect(isBooksSitePath('/stories?x=1')).toBe(true);
    expect(isBooksSitePath('/admin/books')).toBe(true);
  });

  it('leaves the trade desk on the candle splash', () => {
    expect(isBooksSitePath('/dashboard/gap')).toBe(false);
    expect(isBooksSitePath('/login')).toBe(false);
    expect(isBooksSitePath('/?request_token=abc')).toBe(false);
  });
});
