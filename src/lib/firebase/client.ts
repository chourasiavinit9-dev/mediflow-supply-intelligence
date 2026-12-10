// Optional Firebase Web SDK client helper for Google Sign-In when configured.
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'firebase/auth'

interface PublicFirebaseConfig {
  apiKey: string
  authDomain: string
  projectId: string
  appId: string
}

function readPublicConfig(): PublicFirebaseConfig | null {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID
  if (!apiKey || !authDomain || !projectId || !appId) return null
  return { apiKey, authDomain, projectId, appId }
}

export function isFirebaseClientEnabled(): boolean {
  return readPublicConfig() !== null
}

function getClientApp(): FirebaseApp | null {
  const existing = getApps()[0]
  if (existing) return existing
  const config = readPublicConfig()
  return config ? initializeApp(config) : null
}

export async function signInWithGoogleForToken(): Promise<string> {
  const app = getClientApp()
  if (!app) throw new Error('Firebase client authentication is not configured')
  const auth = getAuth(app)
  const provider = new GoogleAuthProvider()
  const result = await signInWithPopup(auth, provider)
  return result.user.getIdToken()
}
