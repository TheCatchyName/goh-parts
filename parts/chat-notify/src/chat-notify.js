// Posts one Google Chat card to an incoming webhook. Never throws and never blocks: in a Worker, ctx.waitUntil(notify(...)).
const LEVELS = { info: 'ℹ️', good: '✅', warn: '⚠️', error: '🛑' };
const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const shown = (v) => (v === undefined || v === null || String(v).trim() === '' ? '-' : esc(v));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The message body: a card with a header, one row per fact (empty shows "-"), and an optional link button. */
export function card({ event = '', level = 'info', title = '', facts = {}, link, thread, private: isPrivate = false, secret } = {}) {
  const rows = Object.entries(facts ?? {}).map(([k, v]) => ({ decoratedText: { topLabel: String(k), text: shown(v), wrapText: true } }));
  if (isPrivate && secret !== undefined) rows.push({ decoratedText: { topLabel: 'Private', text: `<b>${shown(secret)}</b>`, wrapText: true } });
  const widgets = rows.length ? rows : [{ textParagraph: { text: '-' } }];
  if (/^https:\/\//.test(link?.url ?? '')) widgets.push({ buttonList: { buttons: [{ text: link.text || 'Open', onClick: { openLink: { url: link.url } } }] } });
  const body = { cardsV2: [{ cardId: event || 'notice', card: { header: { title: `${LEVELS[level] ?? LEVELS.info} ${title || '-'}`, subtitle: event }, sections: [{ widgets }] } }] };
  if (thread) body.thread = { threadKey: String(thread) };
  return body;
}

/** Sends it. No URL: one log line. One retry after about a second on 429 or 5xx, then it gives up and logs. Resolves true if sent. */
export async function notify(url, message, { retryAfterMs = 1000 } = {}) {
  if (!url) { console.log(`chat-notify: no webhook URL, skipped ${message?.event ?? ''}`); return false; }
  let target;
  try { target = new URL(url); } catch { console.log('chat-notify: bad webhook URL, skipped'); return false; }
  if (message?.thread) target.searchParams.set('messageReplyOption', 'REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD');
  let init;
  try { init = { method: 'POST', headers: { 'content-type': 'application/json; charset=UTF-8' }, body: JSON.stringify(card(message)) }; } catch { console.log('chat-notify: message could not be built, skipped'); return false; }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(target, init);
      if (res.ok) return true;
      if (res.status !== 429 && res.status < 500) { console.log(`chat-notify: ${res.status}, not sent`); return false; }
      console.log(`chat-notify: ${res.status}${attempt ? ', gave up' : ', retrying'}`);
    } catch (e) { console.log(`chat-notify: ${e?.name ?? 'error'}${attempt ? ', gave up' : ', retrying'}`); }
    if (!attempt) await wait(retryAfterMs);
  }
  return false;
}
