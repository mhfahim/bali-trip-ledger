# Trip Ledger

Split card spends on a trip, see who owes whom in BDT or USD, and pull EBL and City Bank card alerts straight from Gmail.

- **Ledger**: every expense with what, when, amount, card, who shares it (everyone, only some, everyone except) and equal or exact amounts.
- **Balances**: what each friend owes you (or you owe them), per person spend, trip total, payments received.
- **Two currencies**: enter in IDR, USD or BDT; type the exact USD charge (EBL) or BDT charge (City) when the statement arrives. Until then the trip's exchange rates are used and the figure is marked with ≈.
- **Card emails**: a Google Apps Script in your own Gmail sends only mails from `3Dsecure@ebl-bd.com`, `simple@ebl-bd.com` and `noreply@thecitybank.com`. They wait in **Card emails** until you add who it was for.
- **Logins**: one owner, plus friend logins that can view and add or edit expenses. Passwords are hashed with bcrypt (cost 12), sessions are signed httpOnly cookies, logins are rate limited.

## Deploy on Vercel

1. On vercel.com choose **Add New, Project**, import this GitHub repo. Framework preset: **Other**. Leave build settings empty.
2. Before the first deploy, add an environment variable **`SETUP_CODE`** with any secret phrase. You type it once to create the owner login.
3. Deploy. Then open the project's **Storage** tab, add **Upstash for Redis** (free tier) and connect it to the project. This sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
4. Redeploy (Deployments, three dots, Redeploy) so the database variables take effect.
5. Open the site, enter the setup code, your name, username and password.
6. In **Trip setup**: add friends, set rates, create a login for your friend, and press **Create the Gmail script**. Follow the three steps shown.

Optional: set `AUTH_SECRET` to a long random string. Without it a secret is generated once and kept in the database.

## Local development

```bash
npm install
npm run dev     # http://localhost:3000, in-memory database, setup code "dev"
npm test        # email parser tests
```
