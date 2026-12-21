import { describe, expect, it } from 'vitest';
import { BRASS_LAMP_PREVIEW, paragraphsOf, seedPreview } from './brass-lamp-preview';

describe('brass lamp preview', () => {
  it('is five readable pages', () => {
    expect(BRASS_LAMP_PREVIEW).toHaveLength(5);
    expect(seedPreview('the-brass-lamp')).toHaveLength(5);
    expect(seedPreview('other')).toEqual([]);
    expect(paragraphsOf(BRASS_LAMP_PREVIEW[0])[0]).toMatch(/Mylapore/);
  });
});
