// Store selector routing to Firestore Admin SDK when configured or in-memory default.
import 'server-only'
import { isFirebaseAdminConfigured } from '../firebase/admin'
import { firestoreDataStore } from './firestoreStore'
import { memoryDataStore } from './memoryStore'
import type { SupplyDataStore } from './storeTypes'

export function getSupplyStore(): SupplyDataStore {
  if (process.env.MEDIFLOW_STORAGE_MODE === 'memory') return memoryDataStore
  return isFirebaseAdminConfigured() ? firestoreDataStore : memoryDataStore
}
