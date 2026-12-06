import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AdminResultsPanel } from '@/components/admin-results';
import { getCurrentSession } from '@/lib/auth';

export const metadata: Metadata = { title: 'Результаты — Админ-панель', robots: { index: false } };

export default async function AdminResultsPage() {
  if ((await getCurrentSession())?.role !== 'admin') redirect('/admin');
  return <AdminResultsPanel />;
}
