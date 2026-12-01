# Hisaab Bol QA Report

## Automated checks

**77 tests passed, 0 failed.**

Commands:

```bash
npm run check
npm test
```

## Coverage

- Hindi/Roman Hindi/Hinglish parser and deterministic fallback.
- Worker aliases, phonetic matching, ambiguous and unknown names.
- Draft creation, spoken corrections, explicit confirmation and idempotent commit.
- Integer-paise wage calculations and date-range/opening-balance handling.
- Bonus, cash advance repayment and advance recovery from wages.
- Append-only corrections and reversal semantics.
- Backup export/import validation, including financial event types.
- Wage slip text, three-language wording, spoken output and WhatsApp compose URL.
- Browser speech recognition error classification and transcript accumulation.
- IndexedDB/memory-store batch writes and per-user database naming.
- Firebase config response behavior, email/password auth configuration fallback, auth error mapping and demo fallback support.
- Server static/API routes, Groq missing-key handling, request validation and `.env` blocking.
- Eight-item navigation and reference-specific UI features.

## Local HTTP smoke checks

- `GET /` returns the app shell.
- Frontend JavaScript and CSS files are served with expected content types.
- `GET /api/health` reports Groq configuration without exposing the key.
- `GET /api/firebase-config` returns only public Firebase Web config and reports when auth is not configured.
- `POST /api/interpret` returns clear setup guidance when no Groq key is configured.
- `.env` is not exposed by the static server.

## Not verified in this environment

- Live Groq inference (no personal API key was provided).
- Live Firebase Authentication (requires the user's Firebase project and Email/Password provider enabled).
- Real Wispr Flow dictation on the user's machine.
- Real microphone capture and browser speech recognition on the target OS/browser.
- Full visual screenshot automation: headless Chromium in this environment did not complete a render, so responsive visual QA must be performed in the user's browser.
- Hosted production deployment and cloud synchronization.

Automated tests do not establish payroll/legal compliance or prove device-specific speech support.
