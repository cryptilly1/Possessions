# Possession browser extension

Three jobs:

1. **Haunt detector.** Notices checkout pages for **subscriptions and free trials** and sends them to *your own* Possession House for review. Nothing enters the House until you welcome it.
2. **A Ward at the door.** On a checkout it detects, it shows when the first charge lands, the yearly cost, and how hard leaving is (from the Grimoire, copied into `grimoire.json`). **Possess with protection** adds it to your House with a ritual two days before the first charge.
3. **The live Exorcist.** When you send it from your House, it opens the vendor's cancel page, walks the flow one visible step at a time, names each dark pattern it meets, and **stops before the final click until you approve it**. The vendor's confirmation comes back to your House as Evidence.

## Install (Chrome, Edge, Brave, Arc)

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and select this `extension/` folder.
3. Open your House. `https://possession-five.vercel.app` and `http://localhost:3000` are built in and connect themselves the first time you open them. For any other address, click the extension on that tab and press **Connect this House**, or type the address and press **Connect**; Chrome asks you to allow access to that one address.
4. To try it with nothing at stake, open `/demo-store/checkout` in your House and press **Haunt this page**.

It is not published on the Chrome Web Store. You can read every file here before loading it.

## What it looks at, and does not

It decides from a small set of facts: the page address, headings, button labels, a short excerpt of visible text, and whether the page has card-number fields. That list is the whole of `detect.js`.

| It does | It never does |
|---|---|
| Acts only on a page that looks like a checkout **and** shows a recurring charge or a trial | Read or send card numbers, form entries, cookies or passwords |
| Send the site's name, its **origin** (no path, no query), and a price and cycle if one is shown | Keep the page text or the URL's path, which can hold session tokens |
| Ignore one-off shopping carts | Contact any server of ours. It talks only to the one address you connected |
| Wait for you to press its button | Run on every page by default |

**Automatic detection** (checking every page you visit) is optional and off by default. Turning it on makes Chrome ask for permission to read pages, and turning it off gives that permission back.

## The Exorcist

Send it from a feeder's details (**⋯ → Send the Exorcist**) or from an exorcism on the Rites board. The first time it goes to a site, the extension's icon shows **!**: click it and press **Let it in**, and Chrome asks you to allow that one site.

| It does | It never does |
|---|---|
| Press buttons that lead toward cancelling, answer the exit survey with a plain answer, and untick boxes that were ticked for you | Type into fields, read your card, or press anything that keeps you subscribed |
| Name what it sees: confirmshaming, retention bait, false urgency, pre-checked traps, forced surveys, disguised exits, pause traps, roach motels | Press the final cancel button by itself. That needs a real click from you on **Approve the final click** (`event.isTrusted`) |
| Send back the confirmation excerpt, its number, the page's origin and path, and the steps it took | Send page text from any other step, or anything to a server of ours |

If it cannot see the next step it says so and waits while you finish by hand, watching for the confirmation. A page that says "paused" is reported as paused, not cancelled. To watch it with nothing at stake, use **Practice on the sample store** on the Rites board. Without the extension, the House can still send it into that sample store, because it lives on the same site.

`exorcist.js` is the whole agent. The unit tests import this exact file.

## How it reaches your House

```
page --(detect.js)--> background queue --(bridge.js, only on your House's address)--> your House
```

A small bridge script is registered **only** on the address you connected. It passes messages between your House and the extension, and the House validates every message before reading it. The queue lives in the extension until your House acknowledges it.

## Limits

- It reports checkouts. It does **not** report which sites you visit, so it cannot tell your House that you stopped using a service. Until it can, the House does not treat this extension as watching your browser.
- Detection is rule-based and will miss some pages and misjudge a few. Everything it finds goes to Haunts for you to judge.
- Tested by loading these exact files into Chromium. Not yet tested in Firefox or Safari.
