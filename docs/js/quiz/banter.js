/**
 * NPCs answering the player's posts. classifyPost() tells what a post that
 * was not the right answer is: a wrong answer, or the player not really
 * trying (chat, keyboard mashing, "no idea"), or talking to an NPC by name.
 * createBanter() picks an NPC to answer: always when the player is not
 * trying or names an NPC, sometimes after a wrong, close or right answer.
 * The NPC writes its reply with Npc.reply() (npc.js).
 */

/** Words that make a post chat rather than an answer, when they start it. */
const CHAT_WORDS = new Set(`
  hej hejsan hejhej tja tjena tjenare hallå halloj morsning god dag kväll morgon
  hi hello hey hiya yo sup howdy greetings
  lol lmao rofl haha hahaha hehe heh xd xdd omg wtf wow jösses oj
  ok okej okay okey kk ja nej jo nä näe yes no yeah yep nope nah
  vet inte ingen aning idk dunno whatever pass orka tråkigt boring
  hjälp help vad what varför why hur how vem who du you ni tack thanks thx
  fan shit jävla damn hmm mm hm aha jaha
`.split(/\s+/).filter(Boolean));

/** Rows of the keyboard: "asdf" and "qwerty" are mashing, not answers. */
const MASH = /(qwer|wert|asdf|sdfg|dfgh|fghj|ghjk|hjkl|jklö|zxcv|xcvb|cvbn|vbnm|uiop|yxcv)/i;

/**
 * What a post is, when it is not the right answer: { kind: 'wrong' } (an
 * answer), { kind: 'chat' } (not an answer), or { kind: 'mention', npc }
 * (talks to an NPC by name). question: the question on screen.
 */
export function classifyPost(text, question, npcs = []) {
  const npc = npcs.find((n) => new RegExp(`(^|[^\\p{L}])@?${n.name}([^\\p{L}]|$)`, 'iu').test(text));
  if (npc) return { kind: 'mention', npc };
  return { kind: isChat(text, question) ? 'chat' : 'wrong' };
}

function isChat(text, question) {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (!words.length) return true; // only emoji or punctuation
  if (MASH.test(text) || /(\p{L})\1{3,}/u.test(text)) return true; // asdf, aaaaa
  if (words.some((w) => w.length >= 5 && !/[aeiouyåäöéü\d]/.test(w))) return true; // no vowels: "hjklm"
  if (CHAT_WORDS.has(words[0]) && !CHAT_WORDS.has(question.a.toLowerCase())) return true;
  const answerWords = (question.a.match(/[\p{L}\p{N}]+/gu) ?? []).length;
  if (words.length > answerWords + 3) return true; // a sentence, not an answer
  return text.trim().endsWith('?') && words.length >= 3; // a question to the chat
}

const CHANCE = { chat: 1, mention: 1, nag: 1, wrong: 0.35, close: 0.6, right: 0.5 };
const QUIET = 6; // seconds between replies to wrong and right answers

/**
 * npcs: the NPCs in the game. say(npc, line, question): posts a reply, if
 * the question is still on screen. view(): { lang, pattern, player }.
 */
export function createBanter({ npcs, say, view }) {
  let busy = false; // one reply at a time
  let last = -Infinity;
  let streak = 0; // posts in a row on this question that were not answers
  let asked = null;

  return {
    /** The player posted `text` on `question`; kind: chat, mention, wrong, close or right. */
    heard(text, kind, question, mentioned) {
      if (question !== asked) {
        asked = question;
        streak = 0;
      }
      streak = kind === 'chat' || kind === 'mention' ? streak + 1 : 0;
      if (kind === 'chat' && streak >= 3) kind = 'nag';
      const now = performance.now() / 1000;
      const polite = kind === 'chat' || kind === 'mention' || kind === 'nag';
      if (!npcs.length || busy || (!polite && now - last < QUIET) || Math.random() > CHANCE[kind]) return;
      const npc = mentioned ?? npcs[Math.floor(Math.random() * npcs.length)];
      busy = true;
      last = now;
      const pause = kind === 'right' ? 250 + Math.random() * 400 : 500 + Math.random() * 900; // before the next question comes
      const typing = new Promise((done) => setTimeout(done, pause)); // a moment to "type"
      Promise.all([npc.reply({ ...view(), question, post: text, kind, streak }), typing])
        .then(([line]) => { if (line?.text) say(npc, line, question); })
        .catch(() => {}) // no reply is fine
        .finally(() => { busy = false; });
    },
  };
}
