import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, CalendarDays, Gamepad2, LockKeyhole, Send, ShieldCheck } from 'lucide-react';
import { getPublicBallot } from '@/lib/voting';
import { Countdown } from '@/components/countdown';
import { ParallaxHero } from '@/components/parallax-hero';

export const revalidate = 60;

const labels = { open: 'Голосование открыто', closed: 'Голосование закрыто', upcoming: 'Скоро начало', ended: 'Голосование завершено' };
type Status = keyof typeof labels;

function dateLabel(date: Date | string | null | undefined) {
  return date ? new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Kyiv' }).format(new Date(date)) : 'Дата не назначена';
}

export default async function HomePage() {
  let title = 'Игры года выбирает сообщество';
  let description = 'Лучшая игра, лучший сюжет, лучший мультиплеер — решать вам. Голосуйте за любимые игры этой зимой.';
  let opensAt: Date | null = null;
  let closesAt: Date | null = null;
  let status: Status = 'closed';
  try {
    const ballot = await getPublicBallot();
    title = ballot.settings?.title ?? title;
    description = ballot.settings?.description ?? description;
    opensAt = ballot.settings?.opensAt ?? null;
    closesAt = ballot.settings?.closesAt ?? null;
    status = ballot.status;
  } catch {
    // Keep the landing page available before Atlas has been configured.
  }

  return <>
    <ParallaxHero className="winter-hero">
      <Image src="/winter-night.avif" alt="Снежные горы под северным сиянием" fill priority sizes="100vw" className="hero-landscape" />
      <div className="hero-shade" />
      <div className="hero-copy">
        <p className="eyebrow"><Gamepad2 size={16} />Игровые номинации · Зима</p>
        <h1>Игры года<br /><span>выбирает сообщество</span></h1>
        <p className="hero-description">{description}</p>
        <div className="hero-actions">
          <Link className="button" href="/vote">К голосованию <ArrowRight size={18} /></Link>
          <Link className="button button-secondary" href="/auth"><LockKeyhole size={16} /> Войти в аккаунт</Link>
        </div>
        <div className="hero-status"><span className={`status-dot ${status === 'open' ? 'status-open' : ''}`} />{labels[status]} <span className="muted">· VOTE / WINTER</span></div>
        {status === 'upcoming' && opensAt && <Countdown target={opensAt} label="До начала голосования" />}
        {status === 'open' && closesAt && <Countdown target={closesAt} label="До завершения голосования" />}
        {process.env.NEXT_PUBLIC_DISCORD_INVITE_URL && <a className="discord-invite" href={process.env.NEXT_PUBLIC_DISCORD_INVITE_URL} target="_blank" rel="noreferrer">Присоединиться к Discord</a>}
      </div>
      <div className="hero-caption"><span>01 / ЗИМНИЙ СЕЗОН</span><span>Press Start</span></div>
    </ParallaxHero>

    <section className="home-information">
      <div className="section-heading">
        <div><p className="section-kicker">На повестке</p><h2>{title}</h2></div>
        <span className="muted small">{labels[status]}</span>
      </div>
      {description && <p className="page-lede">{description}</p>}
      <div className="schedule">
        <div className="schedule-item"><CalendarDays /><div><small>Открытие · Киев</small><strong>{dateLabel(opensAt)}</strong></div></div>
        <div className="schedule-item"><CalendarDays /><div><small>Закрытие · Киев</small><strong>{dateLabel(closesAt)}</strong></div></div>
      </div>
      <div className="information-grid">
        <article className="info-card"><ShieldCheck color="var(--cyan)" /><h3>Участие с Discord</h3><p>Голосовать могут участники сервера сообщества.</p></article>
        <article className="info-card"><CalendarDays color="var(--cyan)" /><h3>Время имеет значение</h3><p>Сроки начала и завершения задаёт администратор.</p></article>
        <article className="info-card"><Send color="var(--cyan)" /><h3>Закрытый бюллетень</h3><p>После подтверждения голос сохранится. Другие участники не увидят ваш выбор.</p></article>
      </div>
      <article className="info-article">
        <p className="section-kicker">Информация</p><h2>О голосовании</h2>
        <p>Каждую зиму участники сообщества выбирают лучшие игры года. Отдайте по одному голосу в каждой активной номинации, пока открыто голосование.</p>
        <h3>Как участвовать</h3><p>На сервере Discord выполните команду <code>/vote</code>, откройте ссылку из личного сообщения бота и войдите по одноразовому коду.</p>
        <h3>Ваш голос</h3><p>Черновик сохраняется автоматически. После окончательной отправки изменить голос нельзя.</p>
        <Link className="button button-secondary" href="/vote">Открыть голосование <ArrowRight size={16} /></Link>
      </article>
    </section>
  </>;
}
