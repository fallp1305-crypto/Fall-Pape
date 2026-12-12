import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, type Auth } from 'firebase/auth';
import { doc, getDoc, getDocFromServer, getFirestore, serverTimestamp, setDoc, updateDoc, type Firestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { UserProfile } from './types';

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let auth: Auth | null = null;
let googleProvider: GoogleAuthProvider | null = null;

try {
  app = initializeApp(firebaseConfig);
  db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  auth = getAuth(app);
  googleProvider = new GoogleAuthProvider();
} catch (err) {
  console.warn('Firebase initialization skipped:', err);
}

export { db, auth, googleProvider };

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'publicProfiles', 'healthcheck'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Mode hors ligne : vérification Firestore différée.');
    }
  }
}

export async function signInWithGoogle() {
  if (!auth || !googleProvider) {
    throw new Error('Authentification Google indisponible sur cet environnement.');
  }
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase() {
  if (!auth) return;
  await signOut(auth);
}

export async function persistProfileToFirestore(profile: UserProfile) {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== profile.uid) return;
  const userRef = doc(db, 'users', profile.uid);
  const publicRef = doc(db, 'publicProfiles', profile.uid);
  const safeRole = profile.role === 'admin' ? 'client' : profile.role;
  try {
    const existingUser = await getDoc(userRef);
    if (!existingUser.exists()) {
      await setDoc(userRef, {
        uid: profile.uid,
        firstName: profile.firstName,
        lastName: profile.lastName,
        email: profile.email,
        phone: profile.phone,
        address: profile.address,
        city: profile.city,
        lat: profile.lat,
        lng: profile.lng,
        role: safeRole,
        photoUrl: profile.photoUrl,
        loyaltyPoints: 0,
        status: 'active',
        onboardingCompleted: profile.onboardingCompleted,
        preferredLanguage: profile.preferredLanguage,
        preferredCurrency: profile.preferredCurrency,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        firstName: profile.firstName,
        lastName: profile.lastName,
        phone: profile.phone,
        address: profile.address,
        city: profile.city,
        lat: profile.lat,
        lng: profile.lng,
        role: safeRole,
        photoUrl: profile.photoUrl,
        onboardingCompleted: profile.onboardingCompleted,
        preferredLanguage: profile.preferredLanguage,
        preferredCurrency: profile.preferredCurrency,
        updatedAt: serverTimestamp(),
      });
    }

    const existingPublic = await getDoc(publicRef);
    if (!existingPublic.exists()) {
      await setDoc(publicRef, {
        uid: profile.uid,
        displayName: `${profile.firstName} ${profile.lastName}`,
        photoUrl: profile.photoUrl,
        role: safeRole,
        city: profile.city,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(publicRef, {
        displayName: `${profile.firstName} ${profile.lastName}`,
        photoUrl: profile.photoUrl,
        role: safeRole,
        city: profile.city,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    console.warn('Firestore profile sync note:', error);
  }
}
