'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { getHeroParallaxOffsets } from '@/lib/parallax';

export function ParallaxHero({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const smallScreen = window.matchMedia('(max-width: 700px)');
    let frame: number | null = null;

    const update = () => {
      if (frame !== null) return;
      frame = window.requestAnimationFrame(() => {
        frame = null;
        if (reducedMotion.matches || smallScreen.matches) {
          element.style.removeProperty('--hero-image-y');
          element.style.removeProperty('--hero-shade-y');
          return;
        }
        const offsets = getHeroParallaxOffsets(element.getBoundingClientRect().top, element.offsetHeight, window.innerHeight);
        element.style.setProperty('--hero-image-y', `${offsets.image}px`);
        element.style.setProperty('--hero-shade-y', `${offsets.shade}px`);
      });
    };

    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    reducedMotion.addEventListener('change', update);
    smallScreen.addEventListener('change', update);
    update();

    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      reducedMotion.removeEventListener('change', update);
      smallScreen.removeEventListener('change', update);
      if (frame !== null) window.cancelAnimationFrame(frame);
    };
  }, []);

  return <section ref={ref} className={className}>{children}</section>;
}
