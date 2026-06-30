// Pure NLP utilities — no DOM, no network. Imported by compress.js and background.js.

const STOP_WORDS = new Set([
  'a','an','the','is','are','was','were','be','been','being','have','has','had',
  'do','does','did','will','would','could','should','may','might','can','i','you',
  'he','she','it','we','they','me','him','her','us','them','my','your','his','its',
  'our','their','what','which','who','this','that','these','those','and','but','or',
  'if','because','about','of','in','for','on','with','at','by','from','as','into',
  'to','so','than','too','very','just','now','also','then','when','where','how',
  'all','each','some','such','no','not','only','same','here','there','any','both',
  'more','most','other','own','up','out','off','over','again','further',
]);

function tokenizeWords(text) {
  return text.toLowerCase().split(/\W+/).filter(w => w.length > 1 && !STOP_WORDS.has(w));
}

function tokenizeSentences(text) {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map(s => s.trim())
    .filter(s => s.length > 15);
}

// TF-IDF extractive summarizer.
// text       — the block of text to summarize (older messages joined)
// corpusTexts — all message texts for IDF computation
// maxChars   — character budget for the summary
export function tfidfSummarize(text, corpusTexts, maxChars = 800) {
  const sentences = tokenizeSentences(text);
  if (sentences.length === 0) return text.slice(0, maxChars);

  // IDF: log((N + 1) / (docFreq + 1))
  const N = corpusTexts.length || 1;
  const docFreq = {};
  for (const doc of corpusTexts) {
    const seen = new Set(tokenizeWords(doc));
    for (const w of seen) docFreq[w] = (docFreq[w] || 0) + 1;
  }
  const idf = w => Math.log((N + 1) / ((docFreq[w] || 0) + 1));

  // Score each sentence by sum of (TF × IDF) for its words
  const scored = sentences.map(sentence => {
    const words = tokenizeWords(sentence);
    if (words.length === 0) return { sentence, score: 0 };
    const tf = {};
    for (const w of words) tf[w] = (tf[w] || 0) + 1;
    const score = Object.entries(tf).reduce((s, [w, c]) => s + (c / words.length) * idf(w), 0);
    return { sentence, score };
  });

  // Sort by score descending, then greedily pick within budget
  const byScore = [...scored].sort((a, b) => b.score - a.score);
  const picked = new Set();
  let chars = 0;
  for (const { sentence } of byScore) {
    if (chars + sentence.length > maxChars) continue;
    picked.add(sentence);
    chars += sentence.length + 1;
    if (chars >= maxChars) break;
  }

  // Restore original sentence order
  return sentences.filter(s => picked.has(s)).join(' ');
}

// Keyword taxonomy for topic detection
const TOPICS = [
  { label: 'machine learning', emoji: '🧠', kw: ['machine learning','neural network','deep learning','gradient descent','backpropagation','training','dataset','overfitting','regression','classification','clustering','reinforcement learning','transformer','attention mechanism','embedding','pytorch','tensorflow','scikit','sklearn','fine-tuning','inference'] },
  { label: 'robotics',         emoji: '🤖', kw: ['robot','robotics','ros','actuator','sensor','kinematics','localization','slam','autonomous','navigation','path planning','pid controller','servo','lidar','point cloud','motion planning'] },
  { label: 'computer vision',  emoji: '👁️', kw: ['computer vision','image recognition','object detection','segmentation','convolutional','cnn','yolo','opencv','feature extraction','bounding box'] },
  { label: 'Python',           emoji: '🐍', kw: ['python','numpy','pandas','matplotlib','jupyter','flask','django','fastapi','pip install','def ','import numpy','import pandas'] },
  { label: 'JavaScript',       emoji: '⚡', kw: ['javascript','typescript','node.js','react','vue','angular','npm','async await','promise','fetch api','dom'] },
  { label: 'C++',              emoji: '⚙️', kw: ['c++','cpp','#include','std::','template','pointer','memory allocation','cmake','makefile'] },
  { label: 'math',             emoji: '📐', kw: ['matrix','vector','calculus','derivative','integral','linear algebra','probability','statistics','optimization','fourier','eigenvalue','differential equation','proof'] },
  { label: 'web dev',          emoji: '🌐', kw: ['html','css','api','rest api','graphql','database','sql','backend','frontend','http','endpoint','authentication','server'] },
  { label: 'data science',     emoji: '📊', kw: ['data science','visualization','feature engineering','cross-validation','hyperparameter','xgboost','random forest','data analysis','exploratory'] },
  { label: 'NLP',              emoji: '💬', kw: ['natural language','nlp','tokenization','sentiment analysis','text classification','bert','gpt','large language model','llm','word embedding'] },
];

// Returns an array of "emoji label" strings for topics found in the text
export function detectTopics(allText) {
  const lower = allText.toLowerCase();
  return TOPICS
    .filter(t => t.kw.some(kw => lower.includes(kw)))
    .map(t => `${t.emoji} ${t.label}`);
}

// Jaccard similarity between keyword sets of original and summary × 100
export function contextFidelityScore(original, summary) {
  const setA = new Set(tokenizeWords(original));
  const setB = new Set(tokenizeWords(summary));
  if (setA.size === 0) return 100;
  let intersection = 0;
  for (const w of setB) { if (setA.has(w)) intersection++; }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 100 : Math.round((intersection / union) * 100);
}
