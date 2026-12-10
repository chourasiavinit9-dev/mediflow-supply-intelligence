// Server-only Firebase Admin SDK singleton using lazy dynamic imports when credentials exist.
import 'server-only'
import type { App } from 'firebase-admin/app'
import type { Auth } from 'firebase-admin/auth'
import type { Firestore } from 'firebase-admin/firestore'

let cachedDb: Firestore | null = null

function getFirebaseCredentials(): {
  projectId: string
  clientEmail: string
  privateKey: string
} | null {
  const projectId = process.env.FIREBASE_PROJECT_ID
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL
  const privateKey = process.env.FIREBASE_PRIVATE_KEY
  if (!projectId || !clientEmail || !privateKey) return null
  return { projectId, clientEmail, privateKey: privateKey.replace(/\\n/g, '\n') }
}

export function isFirebaseAdminConfigured(): boolean {
  return getFirebaseCredentials() !== null
}

async function getAdminApp(): Promise<App | null> {
  const creds = getFirebaseCredentials()
  if (!creds) return null
  const { cert, getApps, initializeApp } = await import('firebase-admin/app')
  return getApps()[0] ?? initializeApp({ credential: cert(creds) })
}

export async function getAdminAuth(): Promise<Auth | null> {
  const app = await getAdminApp()
  if (!app) return null
  const { getAuth } = await import('firebase-admin/auth')
  return getAuth(app)
}

export async function getAdminFirestore(): Promise<Firestore | null> {
  if (cachedDb) return cachedDb
  const app = await getAdminApp()
  if (!app) return null
  const { getFirestore, initializeFirestore } = await import('firebase-admin/firestore')
  try {
    cachedDb = initializeFirestore(app, { preferRest: true })
  } catch {
    cachedDb = getFirestore(app)
  }
  return cachedDb
}
