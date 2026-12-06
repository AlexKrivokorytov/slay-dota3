export function getHeroParallaxOffsets(heroTop: number, heroHeight: number, viewportHeight: number) {
  const total = Math.max(1, viewportHeight + heroHeight);
  const progress = Math.min(1, Math.max(0, (viewportHeight - heroTop) / total));
  const image = Math.round((progress - 0.5) * 32);
  return { image, shade: Math.round(image / 2) };
}
