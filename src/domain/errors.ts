/** Domain error thrown when an optimistic concurrency check (ETag) fails. */
export class ConcurrencyConflictError extends Error {
  public constructor(message = 'The resource was modified by another operation.') {
    super(message);
    this.name = 'ConcurrencyConflictError';
  }
}
