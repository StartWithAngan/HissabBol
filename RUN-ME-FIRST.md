# Run Hisaab Bol

1. Extract the ZIP.
2. Install Node.js 20 or newer.
3. Open a terminal in the `hisaab-bol` folder.
4. Start the server:

   ```bash
   node serve.mjs
   ```

5. Open <http://localhost:5173>.

## Enable Groq AI

```bash
cp .env.example .env
```

Open `.env` and add your key from <https://console.groq.com/keys>:

```env
GROQ_API_KEY=your_actual_key
GROQ_MODEL=openai/gpt-oss-20b
PORT=5173
```

Stop and restart the server. Check **Settings → AI connection · Groq → Check connection**.

## Use Wispr Flow

Open **Voice Assistant** → click **Use Wispr Flow** → activate your Wispr shortcut → dictate → review the transcript → **Understand instruction**. Hisaab Bol has no Wispr API dependency.

## Run checks

```bash
npm run check
npm test
```

The demo data is stored in your browser. Export a JSON backup before clearing site data or testing a reset.

### Email sign-in setup (optional for demo)

To use real email/password accounts, create a Firebase Web app, enable **Authentication → Email/Password**, and copy the web configuration into `.env` using the `FIREBASE_*` fields from `.env.example`. No Firestore database is required or used. Without Firebase configuration, choose **Continue with demo workspace** on the sign-in screen.
