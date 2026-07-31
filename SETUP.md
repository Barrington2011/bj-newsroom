# Simple setup — step by step

No coding needed. Every file in here is small now (the artwork is stored as normal
image files under `public/artwork/`), so nothing will freeze or glitch. About 10 minutes.

> **Starting over?** If you already made the `bj-newsroom` repo and it failed, the
> cleanest thing is to wipe it and re-upload fresh. Either delete the repo
> (GitHub repo → **Settings** → scroll to bottom → **Delete this repository**) and make
> a new one, or delete the files inside it. Then follow Part A below.

---

## Part A — Put the files on GitHub (all in the browser)

1. Go to **https://github.com** and sign in.
2. Click **+** (top‑right) → **New repository**. Name it `bj-newsroom`. Don't tick
   "Add a README". Click **Create repository**.
3. On the next page, click the **"uploading an existing file"** link.
4. **Unzip** the `bj-newsroom-backend` folder on your computer and open it so you can see
   what's inside: `public`, `netlify`, `package.json`, `netlify.toml`, `README.md`,
   `SETUP.md`, `.gitignore`.
5. Select **all of those items** (the things *inside* the folder) and **drag them into
   the GitHub upload box.** Drag the *contents*, not the outer folder — so `package.json`
   sits at the top level of the repo, not inside another folder.
6. Wait for everything to finish (you'll see `public/`, `netlify/` and the small files
   appear). Click **Commit changes**.

**Quick sanity check:** after committing, the top of your repo should show
`package.json`, `netlify.toml`, `public`, `netlify`, etc. Click `package.json` — it
should be short (about 10 lines) and start with `{ "name": "bj-newsroom-backend"`. If it
opens instantly and looks tiny, you're good. (If it's huge or looks like a web page, the
wrong file went in — delete it and re-upload.)

---

## Part B — Connect it to Netlify

7. Go to **https://app.netlify.com** and sign in.
8. **Add new site → Import an existing project → GitHub**, then pick **bj-newsroom**.
9. Don't change any settings. When prompted, add the environment variable:
   - **Key:** `ANTHROPIC_API_KEY`
   - **Value:** your key from **https://console.anthropic.com** (Account → API keys → create key)
     *(If it doesn't ask during setup, add it after under Site configuration →
     Environment variables → Add.)*
10. Click **Deploy** and wait ~1–2 minutes until it goes green.

---

## Part C — Switch it on and put it on the screens

11. In the site, go to **Functions → refresh → Run/Trigger** once (fills the first batch;
    after that it refreshes itself every 5 minutes).
12. Copy your site address (`https://your‑name.netlify.app`) and open it to check it looks right.
13. In **OptiSigns**, add a **Website / URL** item with that address and point the screens at it.

---

## If something looks wrong

- **Build fails on package.json:** the wrong file is in there. Open `package.json` in the
  repo — it must be the short version starting with `{ "name": "bj-newsroom-backend"`.
  Replace it if not.
- **Screen loads but no artwork photos on the Fierce pages:** make sure the
  `public/artwork` folder (with `01.jpg`…`16.jpg`) uploaded. The screen still works
  without them (it falls back to the line‑icons), but that folder is what supplies the images.
- **Anything else:** copy the red error text from **Functions → refresh → Logs** and send
  it to me — I'll fix it fast.
