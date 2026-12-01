# हिसाब बोल · Hisaab Bol

**A voice-first wage and workforce management application for India's informal workforce.**

Hisaab Bol helps small contractors and workshop owners record attendance, advances, deductions, bonuses, payments and repayments; review worker-wise balances; and create understandable wage statements. The UI follows the supplied references: a dark fixed sidebar, warm ivory workspace, emerald actions, saffron brand details, a data-led dashboard and a dedicated Hindi-first voice assistant.

> **Project status:** Local-first hackathon application. Firebase Authentication supports email/password sign-in, but business records remain in the current browser's IndexedDB. No Firestore, cloud database or cross-device sync is used. The local Groq proxy is intended for development/demo use and is not a hardened public production service.

## Features

- Reference-aligned responsive dashboard and Hindi-first voice assistant.
- Dashboard, Voice Assistant, Workers, Worker Profile, Attendance, Transactions, Payroll, Wage Slips, Reports and Settings.
- Email/password authentication through Firebase Authentication (optional configuration); no Firestore.
- Separate IndexedDB database namespaces for each Firebase UID. Demo data remains isolated in the `hisaab-bol` demo database.
- Worker profiles, daily wage rates, aliases, language preferences and individual financial ledgers.
- Integer-paise calculations, append-only financial events and correction/reversal records.
- Work/attendance, overtime, advance given, cash advance repayment, advance recovery from wages, deduction, bonus and payout/payment events.
- Groq LLM integration for transcript interpretation through a server-side API proxy.
- Strict structured JSON output when supported by the selected Groq model; configurable model.
- Wispr Flow dictation through normal focused-text-field insertion. No assumed Wispr API.
- Optional browser SpeechRecognition fallback; this depends on browser/OS/service support and is not required for Wispr or manual text input.
- Hindi, English and Marathi wage-slip wording, browser speech synthesis and WhatsApp compose links.
- IndexedDB backup/restore, CSV export and an offline application shell.
- A deterministic local parser remains available when Groq is not configured or cannot be reached.

## Requirements

- Node.js 20 or newer.
- A modern browser. Chrome or Edge is recommended for optional browser speech recognition. Wispr Flow insertion is independent of browser speech recognition.
- Optional Groq API key for AI interpretation.
- Optional Firebase web configuration for real email/password accounts. Without Firebase configuration, use the isolated local demo workspace.

No `npm install` is required for the local build. The Node server and static frontend use built-in Node modules. Firebase Authentication's modular browser SDK is loaded from Google's CDN when Firebase config is enabled.

## Run locally

```bash
cd hisaab-bol
cp .env.example .env
node serve.mjs
```

Open <http://localhost:5173>.

You can select another local port with `PORT` in `.env` or run `node serve.mjs 5180`.

## Configure Groq (optional, recommended)

1. Create an API key at <https://console.groq.com/keys>.
2. Add it to `.env`:

```env
GROQ_API_KEY=your_actual_key
GROQ_MODEL=openai/gpt-oss-20b
PORT=5173
```

3. Restart the server and use **Settings → AI connection · Groq → Check configuration**.

The default model is `openai/gpt-oss-20b`, which Groq currently documents as supporting strict JSON Schema structured outputs. Model availability, billing and rate limits can change; verify your account's current access in the Groq Console. References: <https://console.groq.com/docs/models> and <https://console.groq.com/docs/structured-outputs>.

The app sends the transcript and a minimal worker directory (names and aliases only) to Groq. It does not send worker phone numbers, wage rates or the full ledger. Groq interprets language; TypeScript validates and calculates. The server never returns the API key to the browser, and `.env` is blocked from static file access.

If Groq is unavailable, the deterministic local parser may handle supported phrases. The UI must indicate that the local parser is being used; it does not fabricate an AI response.

## Email/password sign-in (Firebase Authentication only)

Hisaab Bol uses Firebase Authentication only for optional email/password sign-in. **Do not configure Firestore.**

1. Create a Firebase project at <https://console.firebase.google.com/>.
2. Register a Web app and copy its web configuration.
3. Open **Authentication → Sign-in method** and enable **Email/Password**.
4. Add the public Firebase Web app values to `.env`:

```env
FIREBASE_API_KEY=your_firebase_web_api_key
FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_APP_ID=your_firebase_app_id
```

5. Restart `node serve.mjs`, then create an account from the Hisaab Bol sign-in screen.

The values above are Firebase's public Web app configuration, not an admin/service-account credential. The server exposes only those public values through `GET /api/firebase-config`. Never add a service-account key. Email verification is attempted when a user registers; ensure the Firebase project's email templates/settings are configured if you want to require verified email before sensitive actions.

If Firebase is not configured, the app offers **Continue with demo workspace**. Demo data is local and is not a real authenticated account.

### Important data limitation

Authentication is cloud-based, but worker and financial records are stored locally in IndexedDB and are namespaced by Firebase UID. Signing into the same account on another device does not bring those records across. Use **Settings → Data & backups → Export JSON backup** on the original device, then restore it on the other device. Cloud synchronisation is intentionally not included in this version.

## Use Wispr Flow

Wispr Flow is an external desktop dictation tool, not an API called by Hisaab Bol.

1. Open **Voice Assistant**.
2. Click the green button or **Focus for Wispr Flow** to focus the transcript field.
3. Activate your Wispr Flow shortcut and dictate.
4. Review or edit the inserted text.
5. Choose **Understand instruction**.
6. Review the structured transaction draft and explicitly confirm before anything is saved.

For better recognition, choose Hindi/English (Hinglish) in Wispr Flow and add worker names and local terms to its personal dictionary.

The optional **Browser mic** uses the browser's Web Speech Recognition API. It is separate from Groq's text LLM API and is not guaranteed to work in every browser. A browser `network` recognition error does not by itself indicate a faulty microphone. Manual typing and Wispr Flow remain available if browser recognition fails.

## Financial safety model

The flow is:

`Wispr/manual transcript → Groq interpretation → JSON validation → worker resolution → transaction preview → owner confirmation → deterministic ledger`.

The model cannot write ledger records, invent wage rates or calculate final balances. All money uses integer paise.

Two related balances are tracked:

- **Wages payable** = earned wages + priced overtime + bonuses − deductions − wage payments − advance recoveries from wages.
- **Outstanding advance** = advances given − cash repayments − recoveries from wages.

The combined net worker balance is wages payable minus outstanding advance. An `advance_recovery` reclassifies part of the outstanding advance against wages payable; it does not change the combined net balance by itself. A cash `advance_repayment` is a separate transaction and increases the net amount owed to the worker. Overtime without a configured rate is never priced automatically.

Every confirmed event is append-only. Corrections are separate events referencing the original record. Uncertain entries require review and confirmation before save.

## Data and backups

- Worker records and confirmed events are stored in IndexedDB in this browser, separated by Firebase UID when signed in.
- Use **Settings → Data & backups → Export JSON backup** before clearing browser data or changing devices.
- Restore validates the complete backup before replacing the current workspace.
- CSV export is available for the ledger/payroll.
- The demo workspace is clearly labelled and separate from authenticated users.
- There is no cloud database or automatic multi-device sync in this version.

## Tests and checks

```bash
npm run check
npm test
```

The tests cover dialog flows, parser/name matching, wage arithmetic, advance recovery/repayment, append-only corrections, safe backup import, wage slips, speech error classification, Firebase email/password auth configuration and error handling, and server endpoints. Automated tests use mock data and do not make a live Groq request.

## API endpoints

- `GET /api/health` — provider, model and configured status; never returns the API key.
- `GET /api/firebase-config` — public Firebase Web config only; no Firestore credentials or service-account data.
- `POST /api/interpret` — validates transcript input, calls Groq server-side and returns structured interpretation plus usage metadata.

The local proxy applies a request-size cap and a small per-IP request limit. It binds to `127.0.0.1` by default and is intended for local development/demo use. **Do not expose it publicly as-is.** A real hosted product needs reviewed auth/session protection on every server route, server-side business-data persistence, tenant isolation, per-user quotas, abuse protection, monitoring, secure secrets management and legal/privacy review.

## Main files

| File | Purpose |
|---|---|
| `index.html`, `modern.css`, `modern-app.js` | UI, screens and interactions |
| `auth.js` | Firebase Email/Password auth client; no Firestore |
| `serve.mjs` | Static server, Groq proxy and public Firebase config endpoint |
| `store.js` | UID-scoped IndexedDB, validation and backups |
| `ledger.js` | Append-only ledger and deterministic calculations |
| `parser.js`, `lexicon.js`, `dialog.js`, `names.js`, `text.js` | Local parsing, name matching and confirmation fallback |
| `slip.js`, `phrases.js` | Wage slips, readbacks and WhatsApp compose links |
| `sw.js`, `manifest.webmanifest` | PWA shell and offline asset cache |
| `test/` | Automated tests |

## Known limitations

- Records are local to the current browser/device. No cloud sync or multi-device persistence.
- Firebase email/password requires the user's own Firebase project and Email/Password provider configuration.
- No live Groq request was made in this environment because no API key was supplied; configure your key and test the selected model.
- Wispr Flow insertion must be tested on the actual desktop where Wispr is installed.
- Browser speech recognition, microphone permissions and speech output depend on the target OS/browser and available speech voices.
- Full visual browser automation was not available in this environment; open the app in your target browser for final responsive/device QA.
- This has not been certified for statutory payroll compliance, PF/ESI, tax or DPDP obligations. It is a local-first hackathon application, not a substitute for reviewed payroll/accounting software.
