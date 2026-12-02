// node --env-file=.env scripts/chat-card.mjs: posts one sample card to the CHAT_WEBHOOK_URL test space. Prints only the result.
import { notify } from '../parts/chat-notify/src/chat-notify.js';

const ok = await notify(process.env.CHAT_WEBHOOK_URL, {
  event: 'parts.test.sent', level: 'info', title: 'goh-parts chat-notify test',
  facts: { Filled: 'A value', Empty: '', Escaped: 'a < b & c' },
  link: { text: 'Open goh-parts', url: 'https://parts.gohs.cc' }, thread: 'chat-notify-test',
});
console.log(ok ? 'sent' : 'not sent');
process.exit(ok ? 0 : 1);
