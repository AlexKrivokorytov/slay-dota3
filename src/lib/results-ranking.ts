type CandidateCount = { candidateId: string; votes: number };

export function rankCandidates(counts: CandidateCount[]) {
  const sorted = [...counts].sort((a, b) => b.votes - a.votes || a.candidateId.localeCompare(b.candidateId));
  let rank = 0;
  return sorted.map((candidate, index) => {
    if (candidate.votes !== sorted[index - 1]?.votes) rank = index + 1;
    return { ...candidate, rank };
  }).filter((candidate) => candidate.rank <= 3);
}
