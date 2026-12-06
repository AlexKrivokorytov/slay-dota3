'use client';

import Link from 'next/link';
import { Check, Send, Snowflake } from 'lucide-react';
import { isCompleteBallot } from '@/lib/domain';
import { NominationStep } from './nomination-step';
import { useVoting } from './use-voting';
import { BallotProgress, VoteConfirmation } from './voting-panels';
import { voteCopy } from './voting-copy';
import { PollSchedule } from './poll-schedule';

const statusLabels = { upcoming: 'Голосование ещё не началось', open: 'Голосование открыто', ended: 'Голосование завершено', closed: 'Голосование закрыто' };

export function VotingPage() {
  const { ballot, user, choices, members, suggestions, voteSent, confirming, setConfirming, busy, message, saveLabel, conflict, loadServerCopy, step, setStep, suggestionTitle, setSuggestionTitle, suggestionDescription, setSuggestionDescription, suggest, choose, submitVote } = useVoting();
  if (!ballot) return <div className="page-wrap page-wrap-narrow"><h1 className="page-title">Голосование</h1><div className="panel muted">{message || 'Загружаем голосование…'}</div></div>;
  const open = ballot.status === 'open';
  const allMembersActive = members.map((member) => member.discordId);
  const currentStep = Math.min(step, Math.max(0, ballot.nominations.length - 1));
  const currentNomination = ballot.nominations[currentStep];

  return <div className="page-wrap">
    <p className="section-kicker">Голос сообщества</p>
    <h1 className="page-title">{ballot.settings?.title ?? 'Голосование'}</h1>
    <p className="page-lede">{ballot.settings?.description}</p>
    <PollSchedule opensAt={ballot.settings?.opensAt ?? null} closesAt={ballot.settings?.closesAt ?? null} />
    {conflict && <button className="button button-secondary" onClick={() => void loadServerCopy()}>Загрузить серверную копию</button>}
    <div className="form-row muted small"><span>{statusLabels[ballot.status]}</span><span role="status" aria-live="polite">{saveLabel}</span></div>
    {!user ? <section className="panel text-center"><Snowflake size={30} color="var(--cyan)" style={{ margin: '0 auto 14px' }} /><h2>Войдите через Discord</h2><p className="muted">Голосовать могут участники сервера сообщества.</p><Link className="button" href="/auth">Войти по коду Discord</Link></section> : voteSent ? <section className="panel text-center"><Check size={34} color="var(--green)" style={{ margin: '0 auto 10px' }} /><h2>Голос принят!</h2><p className="muted">{message || 'Спасибо за участие.'}</p></section> : <>
      <section className="panel stack">
        <div className="form-row"><h2 style={{ margin: 0 }}>Ваши номинации</h2><span className="muted small">{user.nickname}</span></div>
        {ballot.nominations.length > 0 && <BallotProgress ballot={ballot} choices={choices} currentStep={currentStep} members={members} setStep={setStep} />}
        {!open && <p className="muted">{statusLabels[ballot.status]}. Черновик можно посмотреть, но отправка недоступна.</p>}
        {ballot.nominations.length === 0 ? <p className="muted">Номинации ещё не опубликованы.</p> : currentNomination && <NominationStep key={currentNomination.id} currentNomination={currentNomination} members={members} choices={choices} disabled={!open} onChoose={choose} />}
        {ballot.nominations.length > 1 && <div className="ballot-navigation">
          <button className="button button-secondary" type="button" disabled={currentStep === 0} onClick={() => setStep(currentStep - 1)}>{voteCopy.back}</button>
          {currentStep < ballot.nominations.length - 1 && <button className="button" type="button" onClick={() => setStep(currentStep + 1)}>{voteCopy.next}</button>}
        </div>}
        {message && <p role="status" className={voteSent ? 'success-text' : 'error-text'}>{message}</p>}
        {confirming ? <VoteConfirmation ballot={ballot} choices={choices} members={members} busy={busy} open={open} onEdit={() => setConfirming(false)} onSubmit={() => void submitVote()} /> : <button className="button" disabled={!open || busy || !isCompleteBallot(choices, ballot.nominations.map((item) => item.id), allMembersActive)} onClick={() => setConfirming(true)}><Send size={16} />{voteCopy.send}</button>}
      </section>
      <section className="panel">
        <h2>Предложить номинацию</h2>
        <form className="stack" onSubmit={suggest}>
          <label className="field-label">Название<input className="field" required minLength={3} maxLength={150} value={suggestionTitle} onChange={(event) => setSuggestionTitle(event.target.value)} /></label>
          <label className="field-label">Описание<textarea className="field" rows={3} maxLength={2000} value={suggestionDescription} onChange={(event) => setSuggestionDescription(event.target.value)} /></label>
          <button className="button button-secondary" disabled={busy}>Отправить предложение</button>
        </form>
        {suggestions.length > 0 && <div className="admin-list" style={{ marginTop: 18 }}>{suggestions.map((item) => <div className="admin-row small" key={item.id}><span>{item.title}</span><span className="muted">{suggestionStatus[item.status]}</span></div>)}</div>}
      </section>
    </>}
  </div>;
}

const suggestionStatus = { pending: 'На рассмотрении', approved: 'Одобрено', rejected: 'Отклонено' };
