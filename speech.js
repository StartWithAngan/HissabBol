// Browser speech helpers. Wispr Flow is an external dictation app that types into the focused text box;
// it is NOT called from here. The in-app mic uses the browser's SpeechRecognition (needs internet in most browsers).
const BCP = { hi: 'hi-IN', en: 'en-IN', mr: 'mr-IN' };

export function ttsSupported() { return typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined'; }
export function asrSupported() { return typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition); }

/** Detect Brave without relying on the user-agent string (Brave intentionally
 * keeps a Chromium-like UA). */
export async function isBraveBrowser() {
  try {
    if (typeof navigator !== 'undefined' && navigator.brave && typeof navigator.brave.isBrave === 'function') {
      return !!(await navigator.brave.isBrave());
    }
  } catch {}
  return typeof navigator !== 'undefined' && /Brave\//i.test(navigator.userAgent || '');
}

/** Ask for actual microphone access before starting browser speech recognition.
 * This separates a hardware/permission problem from a remote ASR service error. */
export async function checkMicrophoneAccess() {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    return { ok: false, error: 'microphone-unavailable' };
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    return { ok: true };
  } catch (error) {
    const name = error && error.name;
    const code = name === 'NotAllowedError' || name === 'PermissionDeniedError' ? 'not-allowed'
      : name === 'NotFoundError' || name === 'DevicesNotFoundError' ? 'audio-capture'
      : name === 'NotReadableError' || name === 'TrackStartError' ? 'microphone-busy'
      : name === 'OverconstrainedError' ? 'microphone-configuration'
      : 'microphone-unavailable';
    return { ok: false, error: code };
  } finally {
    if (stream) stream.getTracks().forEach((track) => track.stop());
  }
}

/** Map the Chromium speech service's network failure to a more useful message. */
export function recognitionErrorKey(error, isBrave = false) {
  return error === 'network' && isBrave ? 'network-brave' : error;
}

let voices = [];
function loadVoices() { if (ttsSupported()) voices = speechSynthesis.getVoices(); }
if (ttsSupported()) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }

export function pickVoice(lang) {
  const tag = BCP[lang] || 'hi-IN';
  const base = tag.slice(0, 2);
  return voices.find((v) => v.lang === tag) || voices.find((v) => v.lang && v.lang.replace('_', '-').startsWith(base)) || null;
}
export function hasVoiceFor(lang) { return !!pickVoice(lang); }

export function speak(text, lang = 'hi', { onend } = {}) {
  if (!ttsSupported() || !text) { onend && onend(false); return false; }
  stopSpeaking();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = BCP[lang] || 'hi-IN';
  const v = pickVoice(lang);
  if (v) u.voice = v;
  u.rate = 0.92;
  let done = false;
  const fin = (ok) => { if (!done) { done = true; onend && onend(ok); } };
  u.onend = () => fin(true);
  u.onerror = () => fin(false);
  speechSynthesis.speak(u);
  setTimeout(() => fin(false), Math.max(8000, text.length * 120)); // never hang
  return true;
}
export function stopSpeaking() { if (ttsSupported()) speechSynthesis.cancel(); }

/** Build the complete recognition transcript, including earlier final segments.
 * SpeechRecognition.resultIndex points to the first changed segment, not the start
 * of the utterance. Iterating from resultIndex can silently drop earlier words.
 */
export function recognitionSnapshot(results) {
  const chunks = [];
  let allFinal = true;
  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    const transcript = result && result[0] && result[0].transcript;
    if (transcript) chunks.push(transcript.trim());
    if (!result || !result.isFinal) allFinal = false;
  }
  return { text: chunks.join(' ').replace(/\s+/g, ' ').trim(), final: results.length > 0 && allFinal };
}

/** Start recognition. Calls onResult(text, final) and onEnd(error|null). Returns { stop } or null if unsupported. */
export function listen(lang, { onStart, onResult, onEnd }) {
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  if (!SR) return null;
  let r;
  try { r = new SR(); }
  catch (e) { onEnd && onEnd('start-failed'); return null; }
  r.lang = BCP[lang] || 'hi-IN';
  r.interimResults = true;
  r.continuous = false;
  r.maxAlternatives = 1;
  let finished = false;
  const end = (err) => { if (!finished) { finished = true; clearTimeout(t); onEnd && onEnd(err || null); } };
  const t = setTimeout(() => { try { r.stop(); } catch {} end('timeout'); }, 30000);
  r.onstart = () => { onStart && onStart(); };
  r.onresult = (ev) => {
    const snapshot = recognitionSnapshot(ev.results);
    if (snapshot.text) onResult && onResult(snapshot.text, snapshot.final);
  };
  r.onnomatch = () => end('no-speech');
  r.onerror = (e) => end(e.error || 'error');
  r.onend = () => end(null);
  try { r.start(); } catch (e) { end('start-failed'); return null; }
  return { stop() { try { r.stop(); } catch {} } };
}
