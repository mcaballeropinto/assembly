import type { ApiKanbanDoneResponse, KanbanCard } from "../../lib/api";

export function isPinnedFailure(card: KanbanCard): boolean {
  return card.outcome === "failed" || card.state === "failed";
}

export function getDoneSeedOffset(cards: KanbanCard[]): number {
  return cards.filter((card) => !isPinnedFailure(card)).length;
}

export function mergeDoneCards(
  seedCards: KanbanCard[],
  pages: ApiKanbanDoneResponse[] | undefined,
): KanbanCard[] {
  const seen = new Set<string>();
  const merged: KanbanCard[] = [];

  for (const card of seedCards) {
    if (seen.has(card.fileName)) continue;
    seen.add(card.fileName);
    merged.push(card);
  }

  for (const page of pages ?? []) {
    for (const card of page.cards) {
      if (seen.has(card.fileName)) continue;
      seen.add(card.fileName);
      merged.push(card);
    }
  }

  return merged;
}

export function getDoneNextPageParam(
  lastPage: ApiKanbanDoneResponse,
): number | undefined {
  if (lastPage.cards.length === 0) return undefined;
  const nextOffset = lastPage.offset + lastPage.cards.length;
  return nextOffset >= lastPage.total ? undefined : nextOffset;
}
