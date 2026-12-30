import type { Metadata } from 'next';
import { connection } from 'next/server';
import './globals.css';
import './fonts.css';
import { SiteHeader } from '@/components/site-header';

export const metadata: Metadata = {
  title: 'VOTE Winter — награды нашего сервера',
  description: 'Зимнее голосование Discord-сервера: выбираем лучших среди участников.',
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection();
  return <html lang="ru" data-scroll-behavior="smooth">
    <body>
      <div className="snowfall" aria-hidden="true" />
      <SiteHeader />
      <main>{children}</main>
      <footer className="site-footer">
        <span>VOTE Winter — сделано для нашего сервера</span>
        <a href="/admin">Администратору</a>
      </footer>
    </body>
  </html>;
}
