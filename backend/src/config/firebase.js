import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export function createFirebaseIdTokenVerifier(projectId) {
  const auth = getAuth(initializeApp({ projectId }));
  return async (idToken) => {
    try {
      return await auth.verifyIdToken(idToken);
    } catch (error) {
      // The SDK also labels signing-certificate transport failures as auth/argument-error.
      if (error?.code === 'auth/argument-error' &&
          /^(Error fetching public keys for Google certs:|Error while making request:)/.test(error.message)) {
        throw new Error('Firebase signing certificates could not be retrieved.', { cause: error });
      }
      throw error;
    }
  };
}
