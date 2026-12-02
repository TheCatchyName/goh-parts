import test from 'node:test';
import assert from 'node:assert/strict';
import { card, notify } from '../src/chat-notify.js';

const URL_ = 'https://chat.example/v1/spaces/x/messages?key=k';
function stub(t, statuses) {
  const calls = [], logs = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => { calls.push({ url: String(url), body: JSON.parse(init.body) }); const s = statuses.shift(); if (s instanceof Error) throw s; return { ok: s < 300, status: s }; });
  t.mock.method(console, 'log', (m) => logs.push(m));
  return { calls, logs };
}

test('a card has the title, every fact (empty as "-"), the link and nothing unescaped', () => {
  const c = card({ event: 'signup.created', level: 'good', title: 'New <b>', facts: { A: 'x & y', B: '', C: null, D: 0 }, link: { text: 'Open', url: 'https://a.example/1' } }).cardsV2[0].card;
  assert.equal(c.header.title, '✅ New <b>'); // header titles are plain text
  assert.equal(c.header.subtitle, 'signup.created');
  const w = c.sections[0].widgets;
  assert.deepEqual(w.slice(0, 4).map((x) => x.decoratedText.text), ['x &amp; y', '-', '-', '0']);
  assert.equal(w[4].buttonList.buttons[0].onClick.openLink.url, 'https://a.example/1');
});
test('a secret shows only in a private message', () => {
  const rows = (m) => card({ facts: {}, secret: 'code 123', ...m }).cardsV2[0].card.sections[0].widgets;
  assert.equal(JSON.stringify(rows({})).includes('code 123'), false);
  assert.equal(JSON.stringify(rows({ private: true })).includes('code 123'), true);
});
test('no URL or a bad one: nothing sent, one log line, no URL in it', async (t) => {
  const { calls, logs } = stub(t, []);
  assert.equal(await notify(undefined, { event: 'a.b' }), false);
  assert.equal(await notify('not a url', {}), false);
  assert.equal(calls.length, 0);
  assert.equal(logs.length, 2);
});
test('a thread key goes in the body and the reply option in the URL', async (t) => {
  const { calls } = stub(t, [200]);
  assert.equal(await notify(URL_, { title: 't', thread: 'course-b' }), true);
  assert.equal(calls[0].body.thread.threadKey, 'course-b');
  assert.match(calls[0].url, /key=k&messageReplyOption=REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD$/);
});
test('one retry on 429, 5xx or a network error, none on 4xx; logs never hold the URL', async (t) => {
  for (const [statuses, sent, tries] of [[[429, 200], true, 2], [[503, 500], false, 2], [[new TypeError('x'), 200], true, 2], [[400], false, 1]]) {
    const { calls, logs } = stub(t, statuses);
    assert.equal(await notify(URL_, { title: 't' }, { retryAfterMs: 1 }), sent);
    assert.equal(calls.length, tries);
    assert.equal(logs.some((l) => l.includes('key=k')), false);
    t.mock.restoreAll();
  }
});
test('bad input never throws and a non-https link is dropped', async (t) => {
  const { calls } = stub(t, [200]);
  assert.equal(await notify(URL_, { facts: null, link: { url: 'javascript:x' } }), true);
  assert.equal(JSON.stringify(calls[0].body).includes('buttonList'), false);
  assert.equal(await notify(URL_, { facts: { n: 1n } }), false);
});
