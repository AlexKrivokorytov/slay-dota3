'use client';

import { useEffect, useState } from 'react';
import { getCountdownParts } from '@/lib/domain';

const empty = { days: 0, hours: 0, minutes: 0, seconds: 0 };

export function Countdown({ target, label }: { target: string | Date; label: string }) {
  const [parts, setParts] = useState(empty);

  useEffect(() => {
    const update = () => setParts(getCountdownParts(target));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [target]);

  return <div className="countdown" aria-label={label}>
    <p className="countdown-label">{label}</p>
    <div className="countdown-grid">
      {([['days', 'дней'], ['hours', 'часов'], ['minutes', 'минут'], ['seconds', 'секунд']] as const).map(([unit, caption]) =>
        <div className="countdown-unit" key={unit}><strong>{String(parts[unit]).padStart(2, '0')}</strong><span>{caption}</span></div>
      )}
    </div>
  </div>;
}
