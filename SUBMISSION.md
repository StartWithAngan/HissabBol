# Round 2 submission pack — Hisaab Bol

## 1. Pain point

Small labour contractors and workshop owners often track daily attendance, fractional workdays, advances and payments using notebooks, memory, loose slips or spreadsheets. These workflows can be slow and difficult to review. Workers may not receive a clear breakdown of days worked, earnings, advances, deductions and payments. A key problem to validate is whether a voice-first workflow is easier to adopt than existing bookkeeping and payroll products for a specific contractor segment.

## 2. Solution and intended impact

Hisaab Bol is a voice-first wage and workforce management prototype. A contractor can dictate an instruction in Hindi, Hinglish, Marathi or English using Wispr Flow, review the transcript, and send it to Groq for structured language interpretation. The application resolves worker identities, validates transaction details and previews the proposed attendance or financial events. Nothing is saved until the owner confirms. Wage balances are calculated by deterministic application code, not by the LLM. Worker-wise statements make the records easier to inspect and can be spoken aloud or shared through a WhatsApp compose link.

The intended impact is less manual bookkeeping and clearer wage breakdowns for both employers and workers. A proposed initial pilot is five contractors managing 10–20 workers each (50–100 workers). Suggested targets are to reduce daily record-keeping time by 30% and achieve at least 98% agreement between confirmed app calculations and independently rechecked calculations. These are proposed targets, not measured outcomes. The main risks are speech/transcript mistakes, ambiguous worker names, connectivity, and workers not having independent access to verify employer-controlled records. Uncertain entries require owner review. The current prototype stores data locally and does not provide cloud sync or a worker account portal.

## 3. How Wispr Flow was used — complete truthfully

Edit this section to match what the team actually did. Do not claim usage that did not happen.

- Used Wispr Flow to dictate development prompts or instructions to the coding assistant: [describe what was actually dictated].
- Used Wispr Flow to enter sample Hindi/Hinglish worker instructions into Hisaab Bol: [describe what was actually tested].
- In the application, Wispr Flow is an external dictation tool that types into the focused transcript field. Hisaab Bol does not call a Wispr API.
- Groq is used only for text-based LLM interpretation. It does not perform speech recognition in this build.
- Browser speech recognition is an optional experimental fallback and is dependent on browser/device/service availability.

## 4. Three-minute demo outline

Use real demo data and show only features that work on the machine used for recording.

- **0:00–0:25 — Problem:** Explain the effort of recording attendance, advances and part-payments manually.
- **0:25–1:05 — Voice input:** Open Voice Assistant, focus the transcript field, dictate a sample instruction with Wispr Flow, review the transcript and request interpretation. If Groq is not configured, say so and demonstrate the local parser fallback honestly.
- **1:05–1:40 — Verification:** Show the editable transaction preview, resolve any ambiguous worker/value and explicitly confirm. Show that a record is not saved before confirmation.
- **1:40–2:10 — Worker account:** Open a worker profile and show the actual ledger and calculated balance from the demo records.
- **2:10–2:40 — Wage slip:** Generate a worker statement, read it aloud if the device voice is available, and open WhatsApp compose without sending.
- **2:40–3:00 — Impact and limits:** Explain the intended benefit for contractors and workers, the proposed pilot targets, and the current local-first prototype limitations.

## 5. GitHub

Create a repository and push this folder. Check `.env` is not tracked and do not commit an API key, real worker data or personal records. `.env.example` contains placeholders only.

## 6. Submission checklist

- [ ] Verify all Round 1 requirements for every team member.
- [ ] Test Groq with a real key on the demo machine, or demonstrate the local fallback and label it honestly.
- [ ] Test Wispr Flow transcript insertion on the actual machine where Wispr is installed.
- [ ] Export a backup before testing reset/restore.
- [ ] Record a three-minute demo showing a real end-to-end workflow.
- [ ] Ensure the recording is accessible to judges.
- [ ] Create/push the GitHub repository without secrets.
- [ ] Edit the Wispr usage note to reflect actual use.
