# MedicoLegalMatters

A free news reader for UK medico-legal expert witnesses (psychiatry first). A scheduled job collects
headlines and short excerpts from legal blogs, chambers, courts, government and journals, filters them for
relevance, and publishes them as an installable app (PWA) for iPhone and Android.

## How it works
`config/sources.json` → `scripts/build-feed.mjs` (runs every 4 hours on GitHub Actions) → `public/feed.json` → app in `public/`.

Sources are gathered four ways:
1. **Direct feeds** (RSS/Atom): Mental Capacity Law and Policy, Mental Health Law Online, Civil Litigation Brief,
   Open Justice Court of Protection Project, Transparency Project, Inner Temple Library, National Archives case law
   (Court of Protection, Supreme Court, Upper Tribunal), GOV.UK, Judiciary.uk, mentalhealthcop and others.
2. **News discovery**: about 20 saved Google News searches (Court of Protection, Mental Health Act reform,
   expert witness AI disclosure, fraudulent medical reports, plus `site:` searches for 39 Essex, 5 Essex,
   Serjeants' Inn, Doughty Street, Kennedys, Bevan Brittan, Irwin Mitchell, Capsticks, EWI, Bond Solon, Law Gazette).
   This is how sources without their own feed are picked up.
3. **Research**: Europe PMC search plus Crossref lookups for BJPsych Bulletin/Advances, Journal of Mental Health Law,
   Medico-Legal Journal, Medicine Science and the Law, J Forensic Psychiatry & Psychology, Journal of Medical Ethics.
4. **History**: earlier results are kept (150 days), so items remain after they drop out of a feed.

Items from broad sources must match the relevance keywords; items from specialist sources are kept in full.
Items are tagged by topic and flagged "Psychiatry" by keyword rules. Edit the `keywords` block to tune them.

## Set up (about 10 minutes, free)
1. Create a GitHub account and a new **public** repository (Pages on private repos needs a paid plan).
2. Upload everything in this folder (the `.github` folder included) to the repository's `main` branch.
3. Repository **Settings → Pages → Source: GitHub Actions**.
4. **Actions → Update feed and deploy → Run workflow.** After a minute your app is at
   `https://YOUR-NAME.github.io/REPO-NAME/`.
5. Put a real email in `contactEmail` in `config/sources.json` (Crossref asks for one).

## Install on your phone
- **iPhone:** open the URL in Safari → Share → Add to Home Screen.
- **Android:** open in Chrome → menu → Install app.
It then opens full screen, remembers saved items, and shows the last feed when offline.

## Checking and fixing sources
Open the **Sources** tab in the app. Any source marked with an error needs attention, usually because its feed
address differs from the one I used. I could not test the live feeds from my build environment, so expect to
correct a few on the first run. To fix: find the site's RSS link (try `/feed/`, `/rss`, or look for the RSS icon),
and update the `url` in `config/sources.json`. If a site has no feed, add a `site:` line under `news`.

## Adding things
- **A blog:** add a line to `feeds` (`trust: "high"` keeps everything, `"general"` keeps only keyword matches).
- **A topic to watch:** add a line to `news` (Google News search syntax works, e.g. `"fitness to plead" judgment`).
- **A journal:** add `{ "name": "...", "container": "exact journal title" }` to `crossref`.

## Notes
- Only headlines, short excerpts and links are stored. Full articles stay with the publisher. Some sites
  (Civil Litigation Brief members content, journal paywalls) will need your own login.
- Google News links redirect through Google to the publisher. Some chambers' pages may not be indexed there.
- Run locally: `npm install && npm run build:feed && npm run serve`.
- For App Store / Google Play listings later, wrap `public/` with Capacitor (`npm i @capacitor/cli @capacitor/core`, then `npx cap init` and point `webDir` at `public`).
