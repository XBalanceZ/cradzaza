// A ballot may use any snapshot from the same open vote. Every other
// command still needs the latest snapshot. The caller checks eligibility.
export function matchesRound(request, roundId, version, voteOpenedAt) {
  if(request.roundId !== roundId) return false;
  if(request.version === version) return true;
  return Number.isInteger(voteOpenedAt) && Number.isInteger(request.version) &&
    voteOpenedAt <= request.version && request.version < version;
}
