# Life Sciences Wire — Netlify backend

This turns the office-screen prototype into a genuinely live service. A scheduled
function pulls the feeds every 5 minutes, uses Claude to write the 3–4 sentence
summaries (and the "About the company" line on biotech), and publishes one
`rundown.json`. The screen reads that single file, so it no longer depends on
flaky public proxies — and every live story now has the full body text, the
About box and a real posted-time, exactly like the seeded examples.

## What's in here

```
public/index.html            ← the screen (already points at the backend)
netlify/functions/refresh.mjs ← scheduled job: fetch → filter → AI-summarise → publish
netlify/functions/rundown.mjs ← serves the JSON to the screens
netlify.toml, package.json
```

The screen falls back to its built-in seed content whenever the backend can't be
reached, so it always shows rich content — never a blank or thin card.

---

## Deploy — what you need to do

**1. Put this folder in a Git repo** (GitHub/GitLab/Bitbucket) and push it.
   (Or drag-and-drop the folder into Netlify → "Add new site" → "Deploy manually" —
   but Git is better so future tweaks redeploy automatically.)

**2. Create the site in Netlify** → *Add new site* → *Import an existing project* →
   pick the repo. Netlify reads `netlify.toml`, installs the dependencies and
   deploys. No build command needed.

**3. Add your Anthropic API key.** In Netlify: *Site configuration → Environment
   variables → Add a variable*
   - Key: `ANTHROPIC_API_KEY`
   - Value: your key from https://console.anthropic.com
   (Optional: `CLAUDE_MODEL` to pin a specific model — defaults to a Haiku model,
   which is the cheapest and plenty for summaries.)

**4. Trigger the first run.** The job runs automatically every 5 minutes, but to
   populate it immediately go to *Site → Functions → refresh → Run/Trigger*
   (or just wait 5 minutes). Until it has run once, the screen shows its seed set.

**5. Point OptiSigns at the site.** Your Netlify URL (e.g.
   `https://your-site.netlify.app`) **is** the screen. In OptiSigns add a
   *Website/URL* item with that URL. Every screen then updates automatically
   whenever the backend refreshes.

That's it. Steps 1–3 are the only real work; 4–5 are one click each.

---

## Notes

- **Cost:** hosting is within Netlify's free tier at this volume. The only real
  cost is the Claude API — a handful of new articles each refresh, and results are
  cached per-article so nothing is ever summarised twice. Pennies a day.
- **Blobs:** the two stores (`newsroom`, `summaries`) are created automatically on
  first run — nothing to configure.
- **Artwork:** the 16 life-science images are embedded in the screen and applied
  50/50 with the line-icons on the Fierce cards, client-side. Nothing to host.
- **Changing sources / cadence:** edit the `SECTIONS` array or the `schedule` in
  `refresh.mjs` and redeploy.
