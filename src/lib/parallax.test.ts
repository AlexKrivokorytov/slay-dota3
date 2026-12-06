import { describe, expect, it } from 'vitest';
import { getHeroParallaxOffsets } from './parallax';

describe('hero parallax', () => {
  it('keeps layer movement bounded as the hero passes the viewport', () => {
    expect(getHeroParallaxOffsets(0, 700, 900)).toEqual({ image: 2, shade: 1 });
    expect(getHeroParallaxOffsets(900, 700, 900)).toEqual({ image: -16, shade: -8 });
    expect(getHeroParallaxOffsets(-700, 700, 900)).toEqual({ image: 16, shade: 8 });
  });
});
