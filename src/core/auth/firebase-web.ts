"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
} from "firebase/auth";

const firebaseConfig = {
  apiKey:
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY ??
    "AIzaSyBnB1n-wZv3YWDVzZg_GeoCnlsWcgGkWMc",
  authDomain:
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "ulvenik.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "ulvenik",
  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ??
    "ulvenik.firebasestorage.app",
  messagingSenderId:
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "903824431785",
  appId:
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID ??
    "1:903824431785:web:ulvenikweb",
};

function getFirebaseWebApp(): FirebaseApp {
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

export interface FirebaseOAuthResult {
  readonly idToken: string;
  readonly firstName?: string;
  readonly lastName?: string;
  readonly email?: string;
  readonly displayName?: string;
}

function splitName(displayName?: string | null): {
  firstName?: string;
  lastName?: string;
} {
  const clean = (displayName ?? "").trim();
  if (!clean) return {};
  const parts = clean.split(/\s+/);
  return {
    firstName: parts[0],
    lastName: parts.length > 1 ? parts.slice(1).join(" ") : undefined,
  };
}

export async function signInWithGooglePopup(): Promise<FirebaseOAuthResult> {
  const auth = getAuth(getFirebaseWebApp());
  const provider = new GoogleAuthProvider();
  provider.addScope("email");
  provider.addScope("profile");
  const cred = await signInWithPopup(auth, provider);
  const idToken = await cred.user.getIdToken();
  const { firstName, lastName } = splitName(cred.user.displayName);
  return {
    idToken,
    firstName,
    lastName,
    email: cred.user.email ?? undefined,
    displayName: cred.user.displayName ?? undefined,
  };
}

export async function signInWithApplePopup(): Promise<FirebaseOAuthResult> {
  const auth = getAuth(getFirebaseWebApp());
  const provider = new OAuthProvider("apple.com");
  provider.addScope("email");
  provider.addScope("name");
  const cred = await signInWithPopup(auth, provider);
  const idToken = await cred.user.getIdToken();
  const { firstName, lastName } = splitName(cred.user.displayName);
  return {
    idToken,
    firstName,
    lastName,
    email: cred.user.email ?? undefined,
    displayName: cred.user.displayName ?? undefined,
  };
}
