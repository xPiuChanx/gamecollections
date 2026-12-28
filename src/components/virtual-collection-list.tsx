import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef, useState, type ReactNode } from "react";

import type { Game } from "@/lib/games";

/** Keeps the page's normal scroll while only mounting nearby rows and their covers. */
export function VirtualCollectionList({
  items,
  renderItem,
}: {
  items: Game[];
  renderItem: (game: Game) => ReactNode;
}) {
  const list = useRef<HTMLUListElement>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  const virtual = useWindowVirtualizer<HTMLLIElement>({
    count: items.length,
    estimateSize: () => 90,
    overscan: 8,
    scrollMargin,
    getItemKey: (index) => items[index]?.id ?? index,
  });

  useEffect(() => {
    function measureOffset() {
      if (list.current) {
        setScrollMargin(list.current.getBoundingClientRect().top + window.scrollY);
      }
    }
    measureOffset();
    // The sidebar/header can move the list, particularly on a narrow screen.
    const observer = new ResizeObserver(measureOffset);
    observer.observe(document.body);
    window.addEventListener("resize", measureOffset);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measureOffset);
    };
  }, [items]);

  return (
    <ul
      ref={list}
      aria-label="Sammlungseinträge"
      style={{ height: virtual.getTotalSize(), position: "relative", overflowAnchor: "none" }}
    >
      {virtual.getVirtualItems().map((row) => {
        const game = items[row.index];
        if (!game) return null;
        return (
          <li
            key={row.key}
            ref={virtual.measureElement}
            data-index={row.index}
            data-testid="game-row"
            aria-posinset={row.index + 1}
            aria-setsize={items.length}
            className="absolute left-0 top-0 w-full pb-2"
            style={{ transform: `translateY(${row.start - scrollMargin}px)` }}
          >
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border bg-card p-2 pr-3">
              {renderItem(game)}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
