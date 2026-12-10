// In-memory stand-in for the Firestore Admin API surface the store adapter uses.
type DocBody = Record<string, unknown>

interface FakeDocRef {
  id: string
  collectionName: string
}

export class FakeFirestore {
  readonly collections = new Map<string, Map<string, DocBody>>()
  commits = 0

  private table(name: string): Map<string, DocBody> {
    const existing = this.collections.get(name)
    if (existing) return existing
    const created = new Map<string, DocBody>()
    this.collections.set(name, created)
    return created
  }

  private snapshotOf(ref: FakeDocRef) {
    const body = this.table(ref.collectionName).get(ref.id)
    return { ref, exists: body !== undefined, data: () => (body ? { ...body } : undefined) }
  }

  private write(ref: FakeDocRef, body?: object): void {
    if (body) this.table(ref.collectionName).set(ref.id, { ...body })
    else this.table(ref.collectionName).delete(ref.id)
  }

  private querySnapshot(name: string, sortField?: string, limit?: number) {
    let ids = [...this.table(name).keys()]
    if (sortField) {
      const valueOf = (id: string) => String(this.table(name).get(id)?.[sortField] ?? '')
      ids = ids.sort((left, right) => valueOf(right).localeCompare(valueOf(left)))
    }
    const refs = ids.slice(0, limit).map((id) => ({ id, collectionName: name }))
    return { docs: refs.map((ref) => this.snapshotOf(ref)) }
  }

  collection(name: string) {
    return {
      doc: (id: string) => {
        const ref: FakeDocRef = { id, collectionName: name }
        return {
          ...ref,
          get: async () => this.snapshotOf(ref),
          set: async (body: object) => this.write(ref, body),
        }
      },
      get: async () => this.querySnapshot(name),
      orderBy: (field: string) => ({
        limit: (count: number) => ({ get: async () => this.querySnapshot(name, field, count) }),
      }),
    }
  }

  batch() {
    const pending: Array<() => void> = []
    return {
      set: (ref: FakeDocRef, body: object) => pending.push(() => this.write(ref, body)),
      delete: (ref: FakeDocRef) => pending.push(() => this.write(ref)),
      commit: async () => {
        this.commits += 1
        for (const apply of pending) apply()
      },
    }
  }

  async runTransaction(work: (tx: unknown) => Promise<void>): Promise<void> {
    await work({
      set: (ref: FakeDocRef, body: object) => this.write(ref, body),
      update: (ref: FakeDocRef, patch: object) =>
        this.write(ref, { ...this.table(ref.collectionName).get(ref.id), ...patch }),
    })
  }

  ids(name: string): string[] {
    return [...this.table(name).keys()].sort()
  }
}
