'use client';

import { useEffect, useRef, useState } from 'react';
import { parseApiResponse, fetchApiResponse } from '@/lib/api-client';
import { ballotSchema, voteStateSchema, membersSchema, okSchema, createdSchema, draftSavedSchema, draftSchema, type Member, type Ballot, type User, type Suggestion } from '@/lib/api-contracts';
import { isCompleteBallot } from '@/lib/domain';
import { readMemberSession } from '@/lib/member-session-client';
import { onlyCurrentChoices } from '@/lib/ballot-choices';
import { voteCopy } from './voting-copy';


function mergeMembers(current: Member[], incoming: Member[]): Member[] {
  const byId = new Map(current.map((member) => [member.discordId, member]));
  incoming.forEach((member) => byId.set(member.discordId, member));
  return [...byId.values()];
}

export function useVoting() {
  const [ballot, setBallot] = useState<Ballot | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [members, setMembers] = useState<Member[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [voteSent, setVoteSent] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [saveLabel, setSaveLabel] = useState('');
  const [suggestionTitle, setSuggestionTitle] = useState('');
  const [suggestionDescription, setSuggestionDescription] = useState('');
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState(0);
  const [conflict, setConflict] = useState(false);
  const submitting = useRef(false);
  const draftAbort = useRef<AbortController | null>(null);
  const revision = useRef(0);
  const initialized = useRef(false);
  const preferServer = useRef(false);

  async function load() {
    const [ballotResponse, member] = await Promise.all([fetchApiResponse('/api/vote', { cache: 'no-store' }), readMemberSession()]);
    if (!ballotResponse.ok) throw new Error('База данных пока не подключена или голосование недоступно.');
    const ballotData = await parseApiResponse(ballotResponse, ballotSchema);
    setBallot(ballotData);
    setUser(member);
    setMembers(ballotData.members);
    if (member) {
      const stateResponse = await fetchApiResponse('/api/vote/state', { cache: 'no-store' });
      if (stateResponse.ok) {
        const state = await parseApiResponse(stateResponse, voteStateSchema);
        setVoteSent(Boolean(state.vote));
        setSuggestions(state.suggestions);
        let restored = state.vote ? {} : state.draft?.choices ?? {};
        let restoredRevision = state.draft?.revision ?? 0;
        try {
          const parsedLocal = draftSchema.safeParse(JSON.parse(localStorage.getItem(`dota3-vote-draft:${member.id}`) ?? 'null') as unknown);
          const local = parsedLocal.success ? parsedLocal.data : null;
          if (!preferServer.current && !state.vote && local?.choices && (local.revision ?? 0) > restoredRevision) {
            restored = local.choices;
            restoredRevision = local.revision ?? restoredRevision;
          }
        } catch { /* Ignore an unreadable local draft. */ }
        restored = onlyCurrentChoices(restored, ballotData.nominations.map((item) => item.id));
        setChoices(restored);
        revision.current = restoredRevision;
        initialized.current = true;
        const selectedIds = Object.values(restored).filter((id) => !ballotData.members.some((member) => member.discordId === id));
        if (selectedIds.length) {
          const response = await fetchApiResponse(`/api/members?ids=${encodeURIComponent(selectedIds.join(','))}`, { cache: 'no-store' });
          if (response.ok) {
            const selected = await parseApiResponse(response, membersSchema);
            setMembers((current) => mergeMembers(current, selected.members));
          }
        }
      }
    }
    setReady(true);
  }

  useEffect(() => {
    void Promise.resolve().then(load).catch((error: unknown) => {
      if (error instanceof Error && error.name === 'AbortError') return;
      setMessage(error instanceof Error ? error.message : 'Не удалось загрузить голосование.');
    });
  }, []);

  useEffect(() => {
    if (!user || !ready || !initialized.current || voteSent || conflict || Object.keys(choices).length === 0) return;
    const currentRevision = Math.max(Date.now(), revision.current + 1);
    revision.current = currentRevision;
    try { localStorage.setItem(`dota3-vote-draft:${user.id}`, JSON.stringify({ choices, revision: currentRevision })); } catch { /* The server copy remains available. */ }
    setSaveLabel(voteCopy.saving);
    const controller = new AbortController();
    draftAbort.current = controller;
    const timer = setTimeout(() => {
      void fetchApiResponse('/api/vote/draft', {
        method: 'PUT', signal: controller.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ choices, revision: currentRevision }),
      }).then((response) => parseApiResponse(response, draftSavedSchema)).then((result) => {
        if (controller.signal.aborted || revision.current !== currentRevision) return;
        if (result.saved) setSaveLabel(voteCopy.saved);
        else { setConflict(true); setSaveLabel('На сервере есть более новая версия.'); }
      }).catch(() => {
        if (!controller.signal.aborted && revision.current === currentRevision) setSaveLabel(voteCopy.localSaved);
      });
    }, 450);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [choices, user, ready, voteSent, conflict]);

  function choose(nominationId: string, member: Member) {
    setChoices((current) => ({ ...current, [nominationId]: member.discordId }));
    setMembers((current) => mergeMembers(current, [member]));
  }

  async function submitVote() {
    const userId = user?.id;
    if (submitting.current || !userId || !ballot || !isCompleteBallot(choices, ballot.nominations.map((item) => item.id), members.map((item) => item.discordId))) return;
    submitting.current = true;
    draftAbort.current?.abort();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetchApiResponse('/api/vote/submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ choices }) });
      await parseApiResponse(response, okSchema);

      setVoteSent(true);
      setChoices({});
      setConfirming(false);
      try { localStorage.removeItem(`dota3-vote-draft:${userId}`); } catch { /* The ballot is already accepted. */ }
      setMessage('Голос принят и сохранён. Ваш выбор остаётся закрытым.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Не удалось отправить голос.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  async function suggest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetchApiResponse('/api/suggestions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: suggestionTitle, description: suggestionDescription }) });
      const result = await parseApiResponse(response, createdSchema);

      setSuggestions((current) => [{ id: result.id, title: suggestionTitle, status: 'pending' }, ...current]);
      setSuggestionTitle('');
      setSuggestionDescription('');
      setMessage('Предложение отправлено администратору.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Не удалось отправить предложение.');
    } finally {
      setBusy(false);
    }
  }


  async function loadServerCopy(): Promise<void> {
    preferServer.current = true;
    try { await load(); setConflict(false); }
    catch { setMessage('Не удалось загрузить серверную копию.'); }
  }

  return { ballot, user, choices, members, suggestions, voteSent, confirming, setConfirming, busy, message, saveLabel, conflict, loadServerCopy, step, setStep, suggestionTitle, setSuggestionTitle, suggestionDescription, setSuggestionDescription, suggest, choose, submitVote };
}
