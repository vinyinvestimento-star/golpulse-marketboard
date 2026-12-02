import { getRequest } from "@tanstack/react-start/server";

/** Pending I/O belongs to its originating request in the deployed runtime. */
export class RequestWork<T> {
  private pending = new WeakMap<Request, Map<string, Promise<T>>>();

  run(key: string, start: () => Promise<T>): Promise<T> {
    let scope: Request;
    try {
      scope = getRequest();
    } catch {
      // Scripts without an HTTP context must not share pending I/O either.
      return start();
    }
    let work = this.pending.get(scope);
    if (!work) {
      work = new Map();
      this.pending.set(scope, work);
    }
    const existing = work.get(key);
    if (existing) return existing;
    const pending = start().finally(() => work.delete(key));
    work.set(key, pending);
    return pending;
  }
}