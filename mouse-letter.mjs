// Create once per round with the seated players. The room engine supplies
// the authenticated actor, their wake window and the current morning phase.
import {randomInt} from 'node:crypto';

export function createMouseLetter(playerIds, pick = randomInt) {
  const players = [...new Set(playerIds)];
  const author = players.length >= 5 ? players[pick(players.length)] : undefined;
  let letter;

  function isAuthor(actor) {
    return author !== undefined && actor === author;
  }

  function send(actor, recipient, text, isAwake) {
    if (!isAuthor(actor) || !isAwake || letter) return false;
    if (recipient === actor || !players.includes(recipient)) return false;
    if (typeof text !== 'string') return false;
    const body = text.trim();
    if (!body || Array.from(body).length > 120) return false;
    letter = {recipient, body};
    return true;
  }

  function read(actor, isMorning) {
    return isMorning && letter && actor === letter.recipient ? letter.body : null;
  }

  return {isAuthor, send, read};
}
