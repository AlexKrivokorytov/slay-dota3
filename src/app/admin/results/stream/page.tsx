import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AdminResultsPanel } from '@/components/admin-results';
import { getCurrentSession } from '@/lib/auth';

export const metadata: Metadata = { title: 'Итоги голосования — Экран для стрима', robots: { index: false } };

export default async function StreamResultsPage() {
  if ((await getCurrentSession())?.role !== 'admin') redirect('/admin');
  return <AdminResultsPanel stream />;
}
