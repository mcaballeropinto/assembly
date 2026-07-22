import { describe, expect, test } from "bun:test";
import type { ApiKanbanDoneResponse, KanbanCard } from "../../lib/api";
import {
  getDoneNextPageParam,
  getDoneSeedOffset,
  mergeDoneCards,
} from "./done-pagination";

function card(fileName: string, state = "done"): KanbanCard {
  return {
    id: fileName,
    fileName,
    title: fileName,
    state,
    column: "done",
    enteredColumnAt: null,
  };
}

describe("Done pagination", () => {
  test("does not count pinned failures toward the server offset", () => {
    expect(getDoneSeedOffset([card("failed.json", "failed"), card("done.json")])).toBe(1);
  });

  test("merges pages without duplicating seeded cards", () => {
    const page: ApiKanbanDoneResponse = {
      cards: [card("done.json"), card("older.json")],
      total: 2,
      offset: 1,
      limit: 20,
    };
    expect(mergeDoneCards([card("done.json")], [page]).map((item) => item.fileName)).toEqual([
      "done.json",
      "older.json",
    ]);
  });

  test("stops requesting pages when the total is reached", () => {
    expect(getDoneNextPageParam({ cards: [card("a.json")], total: 2, offset: 0, limit: 1 })).toBe(1);
    expect(getDoneNextPageParam({ cards: [card("b.json")], total: 2, offset: 1, limit: 1 })).toBeUndefined();
  });
});
