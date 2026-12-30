'use client';
import type { Dispatch, SetStateAction, FormEvent } from 'react';
import { Plus, Users } from 'lucide-react';
import type { AdminData, Member } from '@/lib/api-contracts';

export type NominationDraft = Omit<AdminData['nominations'][number], 'id'> & { id?: string };
export const blankNomination: NominationDraft = { title: '', description: '', featuredIds: [], active: true, sortOrder: 0 };

interface Props {
 data: AdminData; draft: NominationDraft; setDraft: Dispatch<SetStateAction<NominationDraft>>;
 busy: boolean; memberQuery: string; setMemberQuery: Dispatch<SetStateAction<string>>; filteredMembers: Member[];
 saveNomination(event: FormEvent<HTMLFormElement>): Promise<void>;
}
export function AdminNominationSection({ data, draft, setDraft, busy, memberQuery, setMemberQuery, filteredMembers, saveNomination }: Props) {
 return <section className="panel">
      <div className="form-row"><h2 style={{ margin: 0 }}>Номинации</h2><span className="muted small"><Users size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />{data.members.length} участников</span></div>
      <div className="admin-list" style={{ marginTop: 16 }}>{data.nominations.map((item) => <div className="admin-row" key={item.id}><div><strong>{item.title}</strong><p className="muted small">{item.active ? 'Опубликована' : 'Скрыта'} · {item.featuredIds.length} кандидатов</p></div><button className="button button-quiet" type="button" onClick={() => setDraft({ ...item })}>Изменить</button></div>)}</div>
      <div className="form-row" style={{ marginTop: 18 }}><h3 style={{ margin: 0 }}>{draft.id ? 'Редактирование номинации' : 'Новая номинация'}</h3><button type="button" className="button button-quiet" onClick={() => setDraft(blankNomination)}><Plus size={15} />Новая</button></div>
      <form className="stack" style={{ marginTop: 14 }} onSubmit={saveNomination}>
        <label className="field-label">Название<input className="field" required minLength={3} maxLength={150} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
        <label className="field-label">Описание<textarea className="field" rows={2} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
        <label className="checkbox-label"><input type="checkbox" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} />Опубликована</label>
        <label className="field-label">Порядок<input className="field" type="number" min={0} max={1000} value={draft.sortOrder} onChange={(event) => setDraft({ ...draft, sortOrder: Number(event.target.value) })} /></label>
        <h3 style={{ marginBottom: 0 }}>Пять основных кандидатов · {draft.featuredIds.length}/5</h3>
        <input className="field" aria-label="Фильтр участников" placeholder="Найти участника по нику" value={memberQuery} onChange={(event) => setMemberQuery(event.target.value)} />
        {data.members.length === 0 ? <p className="muted small">Бот ещё не синхронизировал участников. Проверьте подключение Discord.</p> : <div className="candidate-list">{filteredMembers.map((member) => <label key={member.discordId} title={`${member.nickname} (@${member.username})`}><input type="checkbox" checked={draft.featuredIds.includes(member.discordId)} disabled={!draft.featuredIds.includes(member.discordId) && draft.featuredIds.length >= 5} onChange={(event) => setDraft({ ...draft, featuredIds: event.target.checked ? [...draft.featuredIds, member.discordId] : draft.featuredIds.filter((id) => id !== member.discordId) })} /><span>{member.nickname}</span></label>)}</div>}
        <button className="button" disabled={busy || data.members.length === 0}>Сохранить номинацию</button>
      </form>
    </section>;
}
