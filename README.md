# Preflight

**Check an image prompt before you spend the credit.**

You ask for an Instagram story. The shape is still set to square. You find out after you have paid for two images.

Preflight reads the prompt against the settings and shows what does not match, while it is still free to fix.

![Preflight showing a square print with a 9:16 pencil outline over it, and two things to fix](docs/preflight.png)

## Why I built it

AI image tools charge for each image, so a small mistake in the settings costs money. I tested one tool, [ImagineArt](https://www.imagine.art/image), on 26 December 2026.

I typed *9:16 poster for a coffee shop, with the words "Grand Opening, Friday 6 PM" at the top and three cups on a wooden table*, and left every setting alone.

![Two square images. One reads Grand Opening, the other reads Gramd Opening](public/evidence.jpg)

- The shape stayed on 1:1, with no warning. Both images came out square.
- Two images is the default, so it spent 0.51 credits on two.
- One of them says "Gramd Opening".

It is one test, so it shows the problem is real, not how often it happens. On [G2](https://www.g2.com/products/imagineart/reviews?qs=pros-and-cons), missed prompt details is the most mentioned complaint: 53 mentions across 412 reviews.

This is an independent demo. It is not made or approved by ImagineArt.

## What it checks

| Check | Example |
|---|---|
| Shape | The prompt says "story", the setting says 1:1 |
| Words in the image | Exact words are needed, but the model is not the one recommended for text |
| Clashes | "At midnight" and "bright sunlight" in one prompt |
| Privacy | "Unreleased product" with visibility set to Public |
| Price | Two images per run, a higher resolution, or a model that hides its price |
| Resolution | 4K is set, but the model does not list 4K |

It also shows the likely cost if you need a few tries, and a short list of what to check when the image arrives.

## How it works

```mermaid
flowchart LR
  P[Prompt + settings] --> C[Rules in the browser]
  C --> F[Findings, fixes, cost]
  P -->|only if you ask| A[Server function]
  A --> G[Gemini free tier]
  G -->|busy or fails the check| Q[Groq free tier]
  G --> V{Words, counts and shape kept?}
  Q --> V
  V -->|yes| N[New prompt]
  V -->|no| K[Your prompt stays]
```

Two choices worth explaining:

1. **The checks are rules, not AI.** The same prompt always gets the same answer. They are free, instant and work offline.
2. **The AI rewrite is checked.** If it changes your quoted words, loses a count like "three cups", or switches the shape, it is thrown away. If it passes, the page lists the main words it added or left out, and one click undoes it.

## Run it

Needs Node 22. There is nothing to install.

```bash
cp .env.example .env   # add a free Gemini or Groq key, or skip this
npm run dev            # http://localhost:3000
npm test
```

Without a key, everything works except the AI rewrite.

Or with Docker:

```bash
docker build -t preflight .
docker run -p 3000:3000 --env-file .env preflight
```

## Deploy it free

1. Import the repo on [Vercel](https://vercel.com/new). Keep the default settings.
2. Add `GEMINI_API_KEY` and `GROQ_API_KEY` under Environment Variables.
3. Deploy.
4. To count visits, open Analytics in the Vercel project, turn it on and deploy again. It counts page views only, never prompts. It is off everywhere except `vercel.app`.

## Where things are

| Path | What it is |
|---|---|
| `public/engine.js` | Every check, the cost sum and the rewrite check |
| `public/app.js` | The page |
| `api/rewrite.js` | The AI rewrite, with the backup provider |
| `vercel.json` | Tells Vercel where the site is and how long the rewrite may take |
| `server.js` | Runs the site outside Vercel, locally or in Docker |
| `.github/workflows/ci.yml` | Runs the tests and starts the Docker image on every pull request |
| `tests/` | Tests for the checks and the backup path |

## Limits

- Image prompts only, in English, for nine of ImagineArt's models.
- Prices are starting prices: base credits from their [help center](https://docs.imagine.art/image-tools/image-credits), read on 26 December 2026. They do not say which quality that assumes. A higher resolution, a larger shape or the prompt enhancer can cost more.
- The models, prices and shapes are copied by hand, so they go out of date when ImagineArt changes them.
- Clashes, private words and the 12 word limit are my own rules, not ImagineArt's.
- It only sees exact words in double quotes.
- It understands "no", "not" and "without" right before the thing, as in "not an Instagram story". It can miss longer ones, like "not the usual Instagram story".
- The rewrite check covers words, counts and shape. It does not judge whether the new prompt is better.
- The request limit is light. Vercel can run several copies of the function and each keeps its own count, so more than six a minute can get through.
- It has not been tested with real users yet. The number to measure is how many people keep the first image they generate, with and without the check.
