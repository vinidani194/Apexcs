import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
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

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email, password);
}

export async function registerWithEmail(
  email: string,
  password: string,
  managerName: string
) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(cred.user, { displayName: managerName });
  return cred;
}

export async function logOut() {
  return signOut(auth);
}

export async function authFetch(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  const headers = new Headers(init.headers);
  if (user) {
    const token = await user.getIdToken();
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}

export interface ManagerDoc {
  uid: string;
  managerName: string;
  teamId: string;
  teamName: string;
  teamTag: string;
}

export async function loadManagerAccount(
  uid: string
): Promise<ManagerDoc | null> {
  const path = `managers/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'managers', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: String(data.uid),
      managerName: String(data.managerName),
      teamId: String(data.teamId),
      teamName: String(data.teamName),
      teamTag: String(data.teamTag),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveManagerAndClubToFirestore(params: {
  uid: string;
  email: string;
  managerName: string;
  teamId: string;
  teamName: string;
  teamTag: string;
  primaryColor: string;
  emblemStyle: number;
  division: number;
}) {
  const cleanManagerName = params.managerName.trim().slice(0, 40);
  const cleanTeamName = params.teamName.trim().slice(0, 40);
  const cleanTag = params.teamTag
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 5);
  const cleanEmail = (params.email || 'manager@apexcs.gg').trim().slice(0, 160);

  const managerPath = `managers/${params.uid}`;
  try {
    await setDoc(doc(db, 'managers', params.uid), {
      uid: params.uid,
      managerName: cleanManagerName,
      teamId: params.teamId,
      teamName: cleanTeamName,
      teamTag: cleanTag,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, managerPath);
  }

  const privatePath = `managers/${params.uid}/private/info`;
  try {
    await setDoc(doc(db, 'managers', params.uid, 'private', 'info'), {
      uid: params.uid,
      email: cleanEmail,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }

  const clubPath = `clubs/${params.teamId}`;
  try {
    await setDoc(doc(db, 'clubs', params.teamId), {
      ownerUid: params.uid,
      teamId: params.teamId,
      teamName: cleanTeamName,
      teamTag: cleanTag,
      primaryColor: params.primaryColor.slice(0, 16),
      emblemStyle: Math.max(0, Math.min(12, Math.floor(params.emblemStyle))),
      division: Math.max(1, Math.min(5, Math.floor(params.division))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, clubPath);
  }
}
