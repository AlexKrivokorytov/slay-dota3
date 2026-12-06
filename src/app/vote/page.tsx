import type { Metadata } from 'next';
import { VotingPage } from '@/components/voting-page';

export const metadata: Metadata = { title: 'Голосование — VOTE Winter' };

export default function VoteRoute() {
  return <VotingPage />;
}
