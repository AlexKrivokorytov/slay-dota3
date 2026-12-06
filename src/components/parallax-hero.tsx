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
    let visible = false;
    let listening = false;
    let frame: number | null = null;

    const update = () => {
      if (frame !== null) return;
      frame = window.requestAnimationFrame(() => {
        frame = null;
        const offsets = getHeroParallaxOffsets(element.getBoundingClientRect().top, element.offsetHeight, window.innerHeight);
        element.style.setProperty('--hero-image-y', `${offsets.image}px`);
        element.style.setProperty('--hero-shade-y', `${offsets.shade}px`);
      });
    };

    const stop = () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = null;
      element.style.removeProperty('--hero-image-y');
      element.style.removeProperty('--hero-shade-y');
    };

    const sync = () => {
      const active = visible && !reducedMotion.matches && !smallScreen.matches;
      if (active === listening) return;
      listening = active;
      if (!active) {
        stop();
        return;
      }
      window.addEventListener('scroll', update, { passive: true });
      window.addEventListener('resize', update);
      update();
    };

    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      sync();
    });
    observer.observe(element);
    reducedMotion.addEventListener('change', sync);
    smallScreen.addEventListener('change', sync);

    return () => {
      observer.disconnect();
      reducedMotion.removeEventListener('change', sync);
      smallScreen.removeEventListener('change', sync);
      stop();
    };
  }, []);

  return <section ref={ref} className={className}>{children}</section>;
}
