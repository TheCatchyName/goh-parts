# Chat notify

`notify()` posts one card to a Google Chat space through an incoming webhook. One file, no dependencies, for a
Cloudflare Worker, Node 18+ or anything else with `fetch`. Copy the file into your project.

```js
import { notify } from './chat-notify-x.y.z.js';

ctx.waitUntil(notify(env.CHAT_WEBHOOK_URL, {
  event: 'signup.created',            // app.thing.verb, shown under the title
  level: 'good',                      // info | good | warn | error
  title: 'New sign-up · Course B',
  facts: { 'Heard via': 'Friend', Total: '14 of 20' },
  link: { text: 'Open record', url: 'https://example.com/records/14' },
  thread: 'course-b',                 // optional: messages with the same key reply in one thread
}));
```

## What it does

- **One card per call:** a header with the level and title, one row per fact, then the link as a button.
- **Empty facts show as "-"**, so a missing answer is visible rather than gone.
- **No URL, or a bad one:** sends nothing and logs one line. Chat can never break your app.
- **Never throws.** It resolves `true` if Google took the message, `false` otherwise.
- **One retry** after about a second on a 429 or a 5xx or a network error, then it gives up and logs. No queue.
- **Logs never hold the URL.**
- `card(message)` returns the body without sending it, for tests or other senders.

## Keep it safe

- **The webhook URL is a password.** Anyone with it can post to the space. Keep it in a secret
  (`wrangler secret put CHAT_WEBHOOK_URL`, an environment variable), never in a repo, file or chat.
- **What you send is your job.** The helper does not strip anything. In a space other people read, leave out emails,
  phone numbers, full names, free-text answers, login codes and error traces.
- **`secret`** (a code, a trace) is sent only when `private: true`. Use that only for a space just you read.

## Good to know

- Google allows about **one message a second per space**, for all its webhooks together. Over that it answers 429.
- A webhook needs a Google Workspace (Business or Enterprise) account, and is set up in Chat on a computer.
- The bot's name and picture are set when the webhook is added, not per message. One webhook per app keeps them apart.
- Threads work in named spaces only.
- Fact values are escaped for Chat's card markup; labels, the title, the event and the button text are plain text.
- The link must start with `https://`, or no button is shown.
- **Tested:** unit tests with a fake `fetch`, and one real card in a test space (Chat on the web): title, empty "-", escaped text, button and thread all showed as meant.
