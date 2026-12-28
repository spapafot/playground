import { useRef, useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { type Question, useAskKnowledgeBase } from '../knowledge-bases-queries';
import { type Exchange, lastSessionId } from './exchange';

export interface KnowledgeBaseChat {
  exchanges: readonly Exchange[];
  isRunning: boolean;
  error: ApiError | null;
  /** The session that the next question goes on with. */
  sessionId: string | undefined;
  ask: (question: Question, onAnswer: () => void) => void;
  /** Also drops the answer to a question that is still running. */
  clear: () => void;
}

/** The questions to a Knowledge Base and their answers, for as long as the page is open. */
export function useKnowledgeBaseChat(knowledgeBaseId: string): KnowledgeBaseChat {
  const [exchanges, setExchanges] = useState<readonly Exchange[]>([]);
  // Goes on after a clear, so that no new answer takes the place of an old one in the details
  const nextId = useRef(0);
  const mutation = useAskKnowledgeBase(knowledgeBaseId);

  function ask(question: Question, onAnswer: () => void): void {
    mutation.mutate(question, {
      onSuccess: (answer) => {
        const { query, settings } = question;
        const exchange = { id: nextId.current, question: query, settings, answer };
        nextId.current += 1;
        setExchanges((current) => [...current, exchange]);
        onAnswer();
      },
    });
  }

  function clear(): void {
    // The callbacks of a mutation that was reset are not called
    mutation.reset();
    setExchanges([]);
  }

  return {
    exchanges,
    isRunning: mutation.isPending,
    error: mutation.error,
    sessionId: lastSessionId(exchanges),
    ask,
    clear,
  };
}
