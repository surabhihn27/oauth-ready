# OAuth Ready

Type an app name and get a guide to setting up its OAuth app and getting it approved.

## Run it (free plans)
1. Get a Gemini API key at https://aistudio.google.com/apikey and a Tavily key at https://app.tavily.com
2. Put this folder in a GitHub repository.
3. Import the repository at https://vercel.com/new
4. Add `GEMINI_API_KEY` and `TAVILY_API_KEY` as environment variables, then deploy.

Tests: `npm test`. Local run: `npx vercel dev` with a `.env` file (see `.env.example`).

## Key decisions
- **Verdict first.** Developers need to know whether launch is quick or slow before they build.
- **Code decides the evidence label.** "Documented" requires a retrieved page and a quote found on it. The agent can never claim "Tested".
- **No database.** A shared link carries the guide. Links are long, and shared copies can never show "Tested".
- **A second check on every quote.** A separate request removes "Documented" where the quote does not support the claim. It doubles AI usage per guide.
- **Three audiences in one guide.** "Can I ship it?" differs for yourself, your team and the public.
- **Show the way around.** The guide names the permission that triggers review and any lighter one it found.
- **Publish the misses.** `/scorecard.html` lists what the live agent got right and wrong.
- **Few depth-first examples** instead of 100 shallow guides.

## What was tested by hand
GitHub OAuth app registration and Gmail setup up to creating a client (23 December 2026). No user sign-in or review submission.

## Limitations
- A matching quote shows the text is on the page. A second AI check then asks whether it supports the claim, but that check can be wrong too. Spot-check sources.
- The second check does not always run (the guide says so when it cannot), and some guides come out almost entirely Unverified.
- Search may return third-party or outdated pages. The code, not the model, decides which pages are official (the domain must carry the app's name, plus a short list of exceptions), so some real official pages may stay Unverified.
- Only claims are quote-checked. The verdict is not, and it can leave out a restriction: one LinkedIn run did not mention the API terms on automated posting.
- First live Slack guide said "Self-serve" and listed mention-only permissions for reading messages; the instructions were tightened.
- Verdict and effort are the model's judgment and are not quote-checked.
- The request limit is per server instance, and free plans can run out.
- The agent researches but does not attempt setup itself.

Built with AI assistance.
