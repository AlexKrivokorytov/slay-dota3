import type { Metadata } from 'next';
import { AuthForm } from '@/components/auth-form';

export const metadata: Metadata = { title: 'Вход — VOTE Winter' };

export default function AuthPage() {
  return <AuthForm />;
}
