import { useEffect, useState } from 'react';

import { useItemPage, type ItemOperation } from '../dynamodb-queries';

interface PageState {
  /** The token that fetches each known page; the first page has none. */
  tokens: (string | undefined)[];
  pageIndex: number;
  /** Pages the user has opened; a known token beyond them makes the pagination open-ended. */
  visitedCount: number;
}

const FIRST_PAGE: PageState = { tokens: [undefined], pageIndex: 0, visitedCount: 1 };

function isSameOperation(first: ItemOperation | null, second: ItemOperation | null): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

/**
 * Runs scans and queries page by page. DynamoDB only says whether a next page exists, so the
 * pages are numbered as they are opened and "Next" stays enabled while a next token is known.
 */
export function useItemPages(tableName: string, initialOperation: ItemOperation | null) {
  const [operation, setOperation] = useState(initialOperation);
  const [pages, setPages] = useState(FIRST_PAGE);
  const query = useItemPage(tableName, operation, pages.tokens[pages.pageIndex]);
  const { data, isPlaceholderData } = query;

  useEffect(() => {
    if (!data || isPlaceholderData) {
      return;
    }
    const nextToken = data.nextToken ?? undefined;
    setPages((current) => {
      const nextIndex = current.pageIndex + 1;
      const hasSameNext = current.tokens[nextIndex] === nextToken;
      const isLastKnown = current.tokens.length === nextIndex;
      if ((nextToken === undefined && isLastKnown) || (nextToken !== undefined && hasSameNext)) {
        return current;
      }
      // A different answer for this page makes every page after it unknown again
      const tokens = current.tokens.slice(0, nextIndex);
      return {
        pageIndex: current.pageIndex,
        tokens: nextToken === undefined ? tokens : [...tokens, nextToken],
        visitedCount: nextIndex,
      };
    });
  }, [data, isPlaceholderData]);

  function run(nextOperation: ItemOperation): void {
    const isRerun = isSameOperation(nextOperation, operation) && pages.pageIndex === 0;
    setOperation(nextOperation);
    setPages(FIRST_PAGE);
    if (isRerun) {
      void query.refetch();
    }
  }

  /** Opens a page by its 1-based number, as Cloudscape pagination reports it. */
  function goToPage(pageNumber: number): void {
    const pageIndex = pageNumber - 1;
    setPages((current) =>
      pageIndex < 0 || pageIndex >= current.tokens.length
        ? current
        : { ...current, pageIndex, visitedCount: Math.max(current.visitedCount, pageIndex + 1) },
    );
  }

  return {
    operation,
    query,
    run,
    goToPage,
    currentPageNumber: pages.pageIndex + 1,
    pagesCount: pages.visitedCount,
    hasMorePages: pages.tokens.length > pages.visitedCount,
  };
}
