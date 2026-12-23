# Kori

<img src="public/icons/icon.svg" width="72" alt="Kori logo: a cowrie shell" />

Daily spending, trips and shared costs in one place. Named after the cowrie shell (কড়ি) that was once small change in Bengal. Pulls EBL and City Bank card alerts straight from Gmail.

- **Books**: one per kind of spending. A *Daily* book goes month by month (spent, today, daily average, a bar per day, where it went). A *Trip* or *Other* book shows everything at once and, with friends in it, who owes whom. Tap the name at the top to change book or start one. Friends see only the books they are in.
- **Installable**: add it to the home screen and it opens full screen, with the last data you saw available offline. Changes need a connection. Logging out removes the saved data.
- **Categories**: guessed from the text until you pick one.

- **Ledger**: every expense with what, when, amount, card, who shares it (everyone, only some, everyone except) and equal or exact amounts.
- **Balances**: what each friend owes you (or you owe them), per person spend, trip total, payments received.
- **Currencies**: 23 to choose from per book, in Settings (a new expense starts in the currency you used last in that book); type the exact USD charge (EBL) or BDT charge (City) when the statement arrives. Until then the book's exchange rates are used and the figure is marked with ≈.
- **Notifications**: after a one-time Gmail connect, every EBL and City Bank charge shows up by itself (within about 10 minutes) as a notification with the amount, merchant, card and time read from the email. Pick who shares it and press **Accept**, or **Edit** first, or **Dismiss**. The bell shows the count, the open page pops a "Review" alert, and the browser can notify you while the tab is in the background. Only mails from `3Dsecure@ebl-bd.com`, `simple@ebl-bd.com` and `noreply@thecitybank.com` are read; when EBL sends both an OTP mail and an alert for one charge, the duplicate is dismissed automatically.
- **Group**: like Splitwise. The owner sends an invite link from Settings; each friend picks their name, makes a login and adds what they paid. Everyone sees the same group balances (paid, share, balance) and a short **Settle up** list with the fewest transfers. Someone who joins later is not put into earlier expenses.
- **BDT charged**: type the BDT that actually left the account (City app, or your EBL bill) right in the ledger's **BDT charged** column, or in the expense form.
- **EBL exact BDT, automatically**: exact BDT = USD charged × bill rate. The USD charged is the drop in the card balance between two EBL alerts; it is only used when it fits the card's conversion rate for every other charge, so a missed or deleted alert leaves an estimate (≈) instead of a wrong figure. The server fills this in for everyone on load, no button needed. Each EBL expense saves its own bill rate (all charges up to 8 Dec 2026 got ৳124.99); the trip rate is only the starting value for new ones.
- **Fix BDT amounts** (owner, Ledger): lists EBL expenses the card balance can't confirm (type their USD), and takes a pasted list from the City app (`2026-12-08 11:23, MERCHANT, 12500.00`, one per line) to save the real BDT on City Amex expenses; any line it can't match gets a picker. Each step can be undone.
- **Payment statements** (Settings, or tap a person): a clean PDF per friend with every expense between you two, their share of each, what they paid for you and what they already sent, in BDT only, plus your bank details (typed once in the app, never stored in this repo). Tap **Make PDF**, then **Share** (phone) or **Download**.
- **Notifications**: **Delete** removes one for good (for example a card bill payment); the Gmail sync never brings it back.
- **Logins**: one owner, plus friend logins that can view and add or edit expenses. Card notifications are the owner's only. Passwords are hashed with bcrypt (cost 12), sessions are signed httpOnly cookies, logins are rate limited.

## Deploy on Vercel

1. On vercel.com choose **Add New, Project**, import this GitHub repo. Framework preset: **Other**. Build settings come from `vercel.json` (`npm run build`, output `dist`).
2. Before the first deploy, add an environment variable **`SETUP_CODE`** with any secret phrase. You type it once to create the owner login.
3. Deploy. Then open the project's **Storage** tab, add **Upstash for Redis** (free tier) and connect it to the project. This sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
4. Redeploy (Deployments, three dots, Redeploy) so the database variables take effect.
5. Open the site, enter the setup code, your name, username and password.
6. In **Settings**: add friends, set rates, create a login for your friend, and press **Create the Gmail script** under Connect Gmail. Follow the three steps shown. From then on charges arrive in Notifications by themselves.

Optional: set `AUTH_SECRET` to a long random string. Without it a secret is generated once and kept in the database.

## Local development

```bash
npm install
npm run build   # Vite bundle in dist/
npm run api     # serves dist/ and the API on http://localhost:3000, in-memory database, setup code "dev"
npm run dev     # optional: Vite hot reload on :5173, proxying /api to :3000 (keep `npm run api` running)
npm run typecheck
npm test        # parser and database tests
```

## Design

The interface is React 19 with [Untitled UI React](https://www.untitledui.com/react) components (MIT, copied into `src/components`, see `src/components/UNTITLED-UI-LICENSE`), Tailwind CSS v4 and React Aria. The brand colour is the Untitled UI purple, set in `src/styles/theme.css`. Light and dark mode follow the device unless you pick one with the sun/moon button or in Settings, Appearance.
