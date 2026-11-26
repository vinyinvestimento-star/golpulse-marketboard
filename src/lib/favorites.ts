const FAVORITES_KEY = "golbot:favorite-markets";

type ReadStorage = Pick<Storage, "getItem">;
type WriteStorage = Pick<Storage, "setItem">;

export function readFavorites(storage: ReadStorage): string[] {
  try {
    const value: unknown = JSON.parse(storage.getItem(FAVORITES_KEY) ?? "[]");
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((id): id is string => typeof id === "string" && id.length > 0))];
  } catch {
    return [];
  }
}

export function writeFavorites(ids: string[], storage: WriteStorage): void {
  try {
    storage.setItem(FAVORITES_KEY, JSON.stringify(ids));
  } catch {
    // The current view still works when browser storage is unavailable.
  }
}
