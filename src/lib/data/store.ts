// Store selector routing to Firestore Admin SDK when configured or in-memory default.
import 'server-only'
import { isFirebaseAdminConfigured } from '../firebase/admin'
import { firestoreDataStore } from './firestoreStore'
import { memoryDataStore } from './memoryStore'
import type { SupplyDataStore } from './storeTypes'

export function getSupplyStore(): SupplyDataStore {
  return isFirebaseAdminConfigured() ? firestoreDataStore : memoryDataStore
}
