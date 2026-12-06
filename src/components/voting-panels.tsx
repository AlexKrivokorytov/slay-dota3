'use client';
import { Send } from 'lucide-react';
import type { Ballot, Member } from '@/lib/api-contracts';
import type { BallotChoices } from '@/lib/ballot-schema';
import { getBallotProgress } from '@/lib/domain';
import { voteCopy } from './voting-copy';

type BallotProps = { ballot: Ballot; choices: BallotChoices; members: Member[] };

export function BallotProgress({ ballot, choices, members, currentStep, setStep }: BallotProps & { currentStep: number; setStep(step: number): void }) {
  const progress = getBallotProgress(choices, ballot.nominations.map((item) => item.id), members.map((member) => member.discordId));
  return <div className="ballot-progress">
          <div className="form-row small"><span>{voteCopy.nomination} {currentStep + 1} / {progress.total}</span><span>{progress.completed} / {progress.total}</span></div>
          <div className="progress-track" role="progressbar" aria-label={voteCopy.progressLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}><span style={{ width: progress.percent + '%' }} /></div>
          <div className="ballot-steps" aria-label={voteCopy.stepNavigation}>
            {ballot.nominations.map((nomination, index) => {
              const complete = Boolean(choices[nomination.id]);
              return <button key={nomination.id} type="button" className={complete ? 'ballot-step is-complete' : 'ballot-step'} aria-current={index === currentStep ? 'step' : undefined} aria-label={voteCopy.nomination + ' ' + (index + 1) + ': ' + (complete ? voteCopy.filled : voteCopy.notFilled)} onClick={() => setStep(index)}>
                <span>{index + 1}</span><span aria-hidden="true">{complete ? '\u2713' : '\u25cb'}</span>
              </button>;
            })}
          </div>
        </div>;
}
export function VoteConfirmation({ ballot, choices, members, busy, open, onEdit, onSubmit }: BallotProps & { busy: boolean; open: boolean; onEdit(): void; onSubmit(): void }) {
  return <div className="vote-confirmation" role="region" aria-labelledby="vote-confirm-title">
          <h3 id="vote-confirm-title">{voteCopy.checkBeforeSend}</h3>
          <ul>{ballot.nominations.map((nomination) => <li key={nomination.id}><strong>{nomination.title}:</strong> {members.find((member) => member.discordId === choices[nomination.id])?.nickname ?? choices[nomination.id]}</li>)}</ul>
          <p className="muted small">{voteCopy.irreversible}</p>
          <div className="confirmation-actions">
            <button className="button button-secondary" type="button" disabled={busy} onClick={onEdit}>{voteCopy.edit}</button>
            <button className="button" type="button" disabled={!open || busy} onClick={onSubmit}><Send size={16} />{busy ? voteCopy.busySending : voteCopy.confirm}</button>
          </div>
        </div>;
}
