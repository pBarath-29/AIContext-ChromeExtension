import { tfidfSummarize, contextFidelityScore } from './nlp.js';

// Returns { preamble: string, meta: { compressionRatio, fidelityScore, msgCount } }
export function compressMessages(messages, keepLast = 4) {
  const msgCount = messages.length;

  if (msgCount <= keepLast) {
    return {
      preamble: _formatRecent(messages),
      meta: { compressionRatio: 0, fidelityScore: 100, msgCount },
    };
  }

  const older  = messages.slice(0, -keepLast);
  const recent = messages.slice(-keepLast);

  const corpusTexts = messages.map(m => m.text);
  const olderBlock  = older.map(m => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`).join('\n');

  const summary = tfidfSummarize(olderBlock, corpusTexts, 900);

  const compressionRatio = olderBlock.length > 0
    ? Math.max(0, Math.round((1 - summary.length / olderBlock.length) * 100))
    : 0;
  const fidelityScore = contextFidelityScore(olderBlock, summary);

  const preamble =
    '[Summary of earlier conversation]\n' +
    summary +
    '\n[End of summary]\n\nContinuing conversation:\n' +
    _formatRecent(recent);

  return { preamble, meta: { compressionRatio, fidelityScore, msgCount } };
}

function _formatRecent(msgs) {
  return msgs
    .map(m => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
    .join('\n');
}
