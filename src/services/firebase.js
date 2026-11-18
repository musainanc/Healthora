import { initializeApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const missingFirebaseConfig = Object.entries(firebaseConfig)
  .filter(([, value]) => !value?.trim())
  .map(([key]) => key);

let app = null;
let auth = null;
let firebaseSetupError = "";

if (missingFirebaseConfig.length === 0) {
  try {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
  } catch (error) {
    firebaseSetupError = error.message;
  }
}

export { auth, firebaseSetupError };

export const registerWithEmail = (email, password) =>
  createUserWithEmailAndPassword(auth, email.trim(), password);

export const saveDisplayName = (user, displayName) =>
  updateProfile(user, { displayName: displayName.trim() });

export const loginWithEmail = (email, password) =>
  signInWithEmailAndPassword(auth, email.trim(), password);

export const logoutUser = () => signOut(auth);

export const resetPasswordWithEmail = (email) =>
  sendPasswordResetEmail(auth, email.trim());

export { onAuthStateChanged };
export default app;
