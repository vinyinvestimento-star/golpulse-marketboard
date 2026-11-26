import { describe, expect, it } from "vitest";
import { readFavorites, writeFavorites } from "@/lib/favorites";

function memoryStorage(initial: string | null = null) {
  let value = initial;
  return {
    getItem: () => value,
    setItem: (_key: string, next: string) => { value = next; },
  };
}

describe("favorites", () => {
  it("keeps saved market ids available after a reload", () => {
    const storage = memoryStorage();
    writeFavorites(["market-a", "market-b"], storage);

    expect(readFavorites(storage)).toEqual(["market-a", "market-b"]);
  });

  it("removes an id when a favorite is toggled off", () => {
    const storage = memoryStorage();
    const saved = readFavorites(storage).concat("market-a");
    writeFavorites(saved, storage);
    writeFavorites(readFavorites(storage).filter((id) => id !== "market-a"), storage);

    expect(readFavorites(storage)).toEqual([]);
  });

  it("ignores invalid or duplicate stored values", () => {
    expect(readFavorites(memoryStorage("not-json"))).toEqual([]);
    expect(readFavorites(memoryStorage('["market-a","market-a",42,""]'))).toEqual(["market-a"]);
  });
});
