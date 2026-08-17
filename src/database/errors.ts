export class DuplicateLeadError extends Error {
  constructor(
    public readonly dedupeKey: string,
    public readonly existingLeadId: string,
  ) {
    super(`A lead with dedupe key "${dedupeKey}" already exists (id: ${existingLeadId}).`);
    this.name = "DuplicateLeadError";
  }
}
