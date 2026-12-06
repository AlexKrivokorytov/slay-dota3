import Image from 'next/image';
import type { ResultsNomination } from '@/lib/results-contract';

export function ResultsList({ nominations }: { nominations: ResultsNomination[] }) {
  if (!nominations.length) return <p className="muted">Номинаций нет.</p>;
  return <div className="results-grid">
    {nominations.map((nomination) => <section key={nomination.id} className="panel result-card">
      <h2>{nomination.title}</h2>
      {nomination.candidates.length === 0 ? <p className="muted">Голосов нет.</p> : <ol className="results-list">
        {nomination.candidates.map((candidate, index) => <li key={index} value={candidate.rank}>
          <span className="result-rank">{candidate.rank}-е место</span>
          {candidate.avatarUrl ? <Image src={candidate.avatarUrl} alt="" width={44} height={44} unoptimized /> : <span aria-hidden="true" className="result-avatar-placeholder" />}
          <strong>{candidate.nickname}</strong>
          {'votes' in candidate && typeof candidate.votes === 'number' && <span className="muted small">Голосов: {candidate.votes}</span>}
        </li>)}
      </ol>}
    </section>)}
  </div>;
}
