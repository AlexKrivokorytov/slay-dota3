import type { Metadata } from 'next';
import { connection } from 'next/server';
import './globals.css';
import '@fontsource/rubik/400.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/600.css';
import '@fontsource/rubik/700.css';
import '@fontsource/russo-one/400.css';
import { SiteHeader } from '@/components/site-header';

export const metadata: Metadata = {
  title: 'VOTE Winter — Игровые номинации',
  description: 'Зимнее голосование сообщества за лучшие игры года.',
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection();
  return <html lang="ru" data-scroll-behavior="smooth">
    <body>
      <div className="winter-shimmer" aria-hidden="true" />
      <div className="snowfall" aria-hidden="true" />
      <SiteHeader />
      <main>{children}</main>
      <footer className="site-footer">
        <span>❄ VOTE · Сообщество решает</span>
        <a href="/admin">Администратор ↗</a>
      </footer>
    </body>
  </html>;
}
