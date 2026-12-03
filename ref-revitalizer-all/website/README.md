# Ref Revitalizer

The AI film room for high school basketball refs. Created by Noah H and Emanuel K.

- **Make the call**: record, upload (several at once) or paste a clip. The AI finds the play in long clips and calls it: **Defensive foul**, **Offensive foul**, **Travel**, **Shouldn't be a foul** or **Good no-call**, under NFHS rules.
- **Refs**: each ref adds their name and gets a folder. Inside it is their schedule of games, and inside each game are the calls saved from it, each with a frame-by-frame replay.
- **Intramural Review System**: a replay booth page for the lunch league, with team names and one challenge each.
- **Training mode**: grade the AI's calls, and it uses your corrections as lessons.

You can run this website yourself, for free, in about 15 minutes. You need three free accounts: **GitHub** (holds the code), **Vercel** (runs the website) and **Anthropic** (the AI). The AI is the only part that costs money. You pay a small amount per clip from credits you add, and the current prices are at https://www.anthropic.com/pricing.

---

## 1. Put the code on GitHub
1. Make a free account at https://github.com.
2. Click **+ → New repository**. Name it `ref-revitalizer` and click **Create repository**.
3. On the new repo page, click **uploading an existing file**. Drag in **everything inside** the unzipped `ref-revitalizer` folder (`api`, `lib`, `public`, `package.json`, `vercel.json`, `README.md`). Then click **Commit changes**.

## 2. Put the website online with Vercel
1. Go to https://vercel.com and choose **Sign up with GitHub**.
2. Click **Add New → Project**. Pick `ref-revitalizer` and click **Import**, then **Deploy**. You don't need to change any settings.
3. Vercel gives you a link like `ref-revitalizer.vercel.app`. The site is live, but it can't make calls until you finish steps 3 and 4.

## 3. Add the AI key
1. Go to https://console.anthropic.com, sign up, and add some credits under **Billing**.
2. Go to **API Keys → Create Key** and copy the key. It starts with `sk-ant-`. Keep it secret.
3. In Vercel, open your project and go to **Settings → Environment Variables**. Add:
   - Name `ANTHROPIC_API_KEY`, Value: your key

## 4. Turn on training storage (free)
1. In Vercel, open your project and go to the **Storage** tab. Click **Create Database**, choose **Upstash for Redis** and pick the free plan.
2. Connect it to the `ref-revitalizer` project. This adds the storage settings for you automatically.

## 5. Set a coach code (recommended)
This stops other visitors from deleting refs, games and calls, or changing the training. In **Settings → Environment Variables**, add:
- Name `COACH_CODE`, Value: any password you like

The first time someone deletes something or saves training, the site asks for this code and remembers it on that device.

## 6. Redeploy
Go to **Deployments**, click **⋯** on the newest one, then click **Redeploy**. Your site is ready. Open the link and try a clip.

### Optional
- **Your own web address:** go to **Settings → Domains**. You can use a domain you buy, like `refrevitalizer.com`.
- **Different AI model:** add `ANTHROPIC_MODEL`, for example `claude-opus-5-5` for the strongest model, which costs more per clip. The default is `claude-sonnet-5-5`.

---

## How it works
- `public/index.html` is the whole website. The video stays on the person's phone. The page takes 12 still frames from the clip and sends only those.
- `api/call.js` sends the frames and your training lessons to the AI, then returns the call. Your API key stays on the server and never reaches visitors.
- `api/training.js` saves, lists and deletes graded clips.
- `api/data.js` handles the ref folders: refs, their games, and the saved calls with replay frames.
- `lib/store.js` handles storage, and `lib/seed-training.js` holds your first 4 examples.

**Heads up:** anyone who has your link can make calls, and each call uses your AI credits. To limit spending, set a monthly limit in the Anthropic console under **Limits**.
