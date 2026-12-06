'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { Check, Search, UserRound } from 'lucide-react';
import { parseApiResponse, fetchApiResponse } from '@/lib/api-client';
import { membersSchema, type Member, type Ballot } from '@/lib/api-contracts';
import type { BallotChoices } from '@/lib/ballot-schema';

export function NominationStep({ currentNomination, members, choices, disabled, onChoose }: { currentNomination: Ballot['nominations'][number]; members: Member[]; choices: BallotChoices; disabled: boolean; onChoose(id: string, member: Member): void }) {
  return <section className="nomination" >
          <h3>{currentNomination.title}</h3>{currentNomination.description && <p>{currentNomination.description}</p>}
          <div className="member-grid">{currentNomination.featuredIds.map((id) => {
            const member = members.find((item) => item.discordId === id);
            if (!member) return null;
            return <MemberButton key={id} member={member} selected={choices[currentNomination.id] === id} disabled={disabled} onClick={() => onChoose(currentNomination.id, member)} />;
          })}</div>
          <MemberSearch disabled={disabled} onSelect={(member) => onChoose(currentNomination.id, member)} />
          {choices[currentNomination.id] && <p className="small" style={{ color: 'var(--cyan)' }}>Выбрано: {members.find((item) => item.discordId === choices[currentNomination.id])?.nickname ?? choices[currentNomination.id]}</p>}
        </section>;
}

function MemberButton({ member, selected, disabled, onClick }: { member: Member; selected: boolean; disabled: boolean; onClick: () => void }) {
  return <button type="button" aria-pressed={selected} disabled={disabled} className={`member-option ${selected ? 'selected' : ''}`} onClick={onClick}>
    {member.avatarUrl ? <Image src={member.avatarUrl} alt="" width={36} height={36} unoptimized /> : <span className="avatar-placeholder"><UserRound size={18} /></span>}
    <span>{member.nickname}</span>{selected && <Check size={17} />}
  </button>;
}

function MemberSearch({ disabled, onSelect }: { disabled: boolean; onSelect: (member: Member) => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Member[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!query.trim()) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void fetchApiResponse(`/api/members?q=${encodeURIComponent(query)}`, { cache: 'no-store' }).then(async (response) => {
        const data = await parseApiResponse(response, membersSchema);

        if (!cancelled) { setResults(data.members); setError(''); }
      }).catch((caught: unknown) => { if (!cancelled) setError(caught instanceof Error ? caught.message : 'Поиск недоступен.'); });
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query]);

  return <div>
    <label className="field-label"><span className="form-row" style={{ justifyContent: 'start' }}><Search size={15} />Найти другого участника</span><input aria-label="Поиск участника Discord" className="field" placeholder="Введите ник участника…" disabled={disabled} value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    {error && <p className="error-text small">{error}</p>}
    {query.trim() && results.length > 0 && <div className="search-results">{results.map((member) => <button key={member.discordId} type="button" onClick={() => { onSelect(member); setQuery(''); setResults([]); }}>{member.nickname} <span className="muted">@{member.username}</span></button>)}</div>}
  </div>;
}
