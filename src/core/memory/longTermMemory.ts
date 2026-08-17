import type { MemoryRepository } from "../../database/repositories.js";
import type { MemoryEntry } from "../../database/types.js";
import type { LongTermMemoryEntry, MemoryScope } from "./types.js";

function toDomain(row: MemoryEntry): LongTermMemoryEntry {
  return {
    id: row.id,
    scope: row.scope,
    scopeId: row.scope_id,
    key: row.key,
    value: row.value,
    source: row.source,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

// Thin adapter from the domain-shaped MemoryStore interface to the
// snake_case MemoryRepository (Supabase or in-memory fake). Capping at 500
// rows/scope and upsert-on-conflict both live in the repository
// implementations, not here.
export class LongTermMemory {
  constructor(private readonly repo: MemoryRepository) {}

  async remember(entry: Omit<LongTermMemoryEntry, "id" | "createdAt" | "updatedAt">): Promise<LongTermMemoryEntry> {
    const row = await this.repo.upsert({
      scope: entry.scope,
      scope_id: entry.scopeId,
      key: entry.key,
      value: entry.value,
      source: entry.source,
    });
    return toDomain(row);
  }

  async recall(scope: MemoryScope, scopeId: string | null, key?: string): Promise<LongTermMemoryEntry[]> {
    const rows = await this.repo.query(scope, scopeId, key);
    return rows.map(toDomain);
  }

  async forget(id: string): Promise<void> {
    await this.repo.delete(id);
  }
}
