import Image from 'next/image';
import Link from 'next/link';
import { connection } from 'next/server';
import { UserRound } from 'lucide-react';
import { getPublicBallot } from '@/lib/voting';
import { Countdown } from '@/components/countdown';
import { ParallaxHero } from '@/components/parallax-hero';
import { PollSchedule } from '@/components/poll-schedule';
import { DEFAULT_POLL_DESCRIPTION, DEFAULT_POLL_TITLE } from '@/lib/poll-copy';

const labels = { open: 'Голосование открыто', closed: 'Голосование закрыто', upcoming: 'Скоро начало', ended: 'Голосование завершено' };
const heroSources = [640, 750, 828, 1080, 1200, 1920, 2048].map((width) => `/winter-night-${width}.avif ${width}w`).concat('/winter-night.avif 2172w').join(', ');

export default async function HomePage() {
  await connection();
  const ballot = await getPublicBallot().catch(() => null);
  const settings = ballot?.settings ?? null;
  const status = ballot?.status ?? 'closed';
  const title = settings?.title ?? DEFAULT_POLL_TITLE;
  const description = settings?.description ?? DEFAULT_POLL_DESCRIPTION;
  const opensAt = settings?.opensAt;
  const closesAt = settings?.closesAt;
  const members = new Map(ballot?.members.map((member) => [member.discordId, member]));

  return <>
    <ParallaxHero className="winter-hero">
      {/* Pre-encoded AVIF variants avoid running the image optimizer on Render's free instance. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/winter-night.avif" srcSet={heroSources} sizes="100vw" width={2172} height={724} fetchPriority="high" alt="Снежные горы под северным сиянием" className="hero-landscape" />
      <div className="hero-shade" />
      <div className="hero-copy">
        <h1>{title}</h1>
        {description && <p className="hero-description">{description}</p>}
        <div className="hero-actions">
          {status === 'ended'
            ? <Link className="button" href="/results">Посмотреть итоги</Link>
            : <Link className="button" href="/vote">{status === 'open' ? 'Проголосовать' : 'Открыть бюллетень'}</Link>}
          <Link className="button button-secondary" href="/auth">Войти по коду</Link>
        </div>
        <p className="hero-status"><span className={`status-dot ${status === 'open' ? 'status-open' : ''}`} />{labels[status]}</p>
        {status === 'upcoming' && opensAt && <Countdown target={opensAt} label="До начала голосования" />}
        {status === 'open' && closesAt && <Countdown target={closesAt} label="До конца голосования" />}
        {process.env.NEXT_PUBLIC_DISCORD_INVITE_URL && <a className="discord-invite" href={process.env.NEXT_PUBLIC_DISCORD_INVITE_URL} target="_blank" rel="noreferrer">Присоединиться к серверу в Discord</a>}
      </div>
    </ParallaxHero>

    <div className="home-information">
      {ballot && ballot.nominations.length > 0 && <section className="home-section">
        <h2>Номинации и номинанты</h2>
        <ul className="lineup">
          {ballot.nominations.map((nomination) => <li key={nomination.id} className="lineup-row">
            <div><h3>{nomination.title}</h3>{nomination.description && <p>{nomination.description}</p>}</div>
            <ul className="lineup-people">
              {nomination.featuredIds.map((id) => {
                const member = members.get(id);
                if (!member) return null;
                return <li key={id}>
                  {member.avatarUrl ? <Image src={member.avatarUrl} alt="" width={56} height={56} unoptimized /> : <span className="avatar-placeholder"><UserRound size={24} /></span>}
                  <span>{member.nickname}</span>
                </li>;
              })}
            </ul>
          </li>)}
        </ul>
      </section>}

      <section className="home-section">
        <h2>Как проголосовать</h2>
        <ol className="steps">
          <li><strong>Напишите <code>/vote</code> в Discord</strong><span>Бот пришлёт ссылку и одноразовый код на 10 минут.</span></li>
          <li><strong>Выберите по одному участнику</strong><span>Нужного человека нет в списке — найдите по нику. Черновик сохраняется сам.</span></li>
          <li><strong>Подтвердите голос</strong><span>После отправки изменить его нельзя. Другие участники ваш выбор не увидят.</span></li>
        </ol>
      </section>

      <section className="home-section">
        <h2>Сроки</h2>
        <PollSchedule opensAt={opensAt?.toISOString() ?? null} closesAt={closesAt?.toISOString() ?? null} />
      </section>
    </div>
  </>;
}
