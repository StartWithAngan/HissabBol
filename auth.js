// Firebase Authentication only (Email/Password). No Firestore is used.
// Firebase web configuration is public client configuration; Groq secrets remain server-only.
const SDK_VERSION = '13.4.0';
const SDK_ROOT = `https://www.gstatic.com/firebasejs/${SDK_VERSION}`;

export async function createAuthClient() {
  let config;
  try {
    const response = await fetch('/api/firebase-config', { cache: 'no-store' });
    config = await response.json();
  } catch {
    return { configured: false, reason: 'Could not load Firebase configuration.' };
  }
  if (!config?.configured) {
    return { configured: false, reason: config?.message || 'Email sign-in has not been configured yet.' };
  }

  try {
    const [appSdk, authSdk] = await Promise.all([
      import(`${SDK_ROOT}/firebase-app.js`),
      import(`${SDK_ROOT}/firebase-auth.js`),
    ]);
    const app = appSdk.getApps().length ? appSdk.getApp() : appSdk.initializeApp(config.firebase);
    const auth = authSdk.getAuth(app);
    await authSdk.setPersistence(auth, authSdk.browserLocalPersistence);

    return {
      configured: true,
      onChange(callback) { return authSdk.onAuthStateChanged(auth, callback); },
      async signIn(email, password) {
        const credential = await authSdk.signInWithEmailAndPassword(auth, email, password);
        return credential.user;
      },
      async signUp(name, email, password) {
        const credential = await authSdk.createUserWithEmailAndPassword(auth, email, password);
        if (name?.trim()) await authSdk.updateProfile(credential.user, { displayName: name.trim() });
        try { await authSdk.sendEmailVerification(credential.user); } catch { /* Verification can be enabled/configured later. */ }
        return credential.user;
      },
      async resetPassword(email) { return authSdk.sendPasswordResetEmail(auth, email); },
      async signOut() { return authSdk.signOut(auth); },
    };
  } catch (error) {
    return { configured: false, reason: `Firebase could not initialize: ${error.message}` };
  }
}

export function authErrorMessage(error) {
  const code = error?.code || '';
  const messages = {
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/invalid-credential': 'Email or password is incorrect.',
    'auth/user-not-found': 'No account was found for this email.',
    'auth/wrong-password': 'Email or password is incorrect.',
    'auth/email-already-in-use': 'An account already exists with this email.',
    'auth/weak-password': 'Choose a stronger password (at least 6 characters).',
    'auth/too-many-requests': 'Too many attempts. Please wait and try again.',
    'auth/network-request-failed': 'Network error. Check your internet connection.',
    'auth/operation-not-allowed': 'Email/password sign-in is not enabled in Firebase Authentication.',
    'auth/invalid-api-key': 'Firebase API key is invalid. Check your Firebase web configuration.',
  };
  return messages[code] || error?.message || 'Authentication failed. Please try again.';
}
