# Possession haunt detector (browser extension)

Notices checkout pages for **subscriptions and free trials** and sends them to *your own* Possession House for review. Nothing enters the House until you welcome it.

## Install (Chrome, Edge, Brave, Arc)

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and select this `extension/` folder.
3. Click the extension, enter the address of your House (for example `http://localhost:3000`) and press **Connect**. Chrome asks you to allow access to that one address.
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

## How it reaches your House

```
page --(detect.js)--> background queue --(bridge.js, only on your House's address)--> your House
```

A small bridge script is registered **only** on the address you connected. It passes messages between your House and the extension, and the House validates every message before reading it. The queue lives in the extension until your House acknowledges it.

## Limits

- It reports checkouts. It does **not** report which sites you visit, so it cannot tell your House that you stopped using a service. Until it can, the House does not treat this extension as watching your browser.
- Detection is rule-based and will miss some pages and misjudge a few. Everything it finds goes to Haunts for you to judge.
- Tested by loading these exact files into Chromium. Not yet tested in Firefox or Safari.
