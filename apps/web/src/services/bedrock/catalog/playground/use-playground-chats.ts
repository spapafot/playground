import { useEffect, useRef, useState } from 'react';

import type { ModelSelection } from '../../components/model-selection';
import {
  type ChatTurn,
  emptyChat,
  isChatRunning,
  type PlaygroundChat,
  readReply,
  RUNNING_REPLY,
  toConverseRequest,
} from './playground-chat';

export const FIRST_CHAT_ID = 1;
export const MIN_COMPARED_CHATS = 2;
export const MAX_COMPARED_CHATS = 3;

/** The chats of the playground and their running replies, which end when the page is left. */
export function usePlaygroundChats() {
  const [chats, setChats] = useState<PlaygroundChat[]>(() => [emptyChat(FIRST_CHAT_ID)]);
  const [isComparing, setIsComparing] = useState(false);
  const lastId = useRef(FIRST_CHAT_ID);
  const runs = useRef(new Set<AbortController>());

  function stop(): void {
    for (const controller of runs.current) controller.abort();
  }

  useEffect(() => stop, []);

  function nextId(): number {
    lastId.current += 1;
    return lastId.current;
  }

  function updateChat(chatId: number, update: (chat: PlaygroundChat) => PlaygroundChat): void {
    setChats((current) => current.map((chat) => (chat.id === chatId ? update(chat) : chat)));
  }

  function updateTurn(chatId: number, turnId: number, reply: Partial<ChatTurn['reply']>): void {
    updateChat(chatId, (chat) => ({
      ...chat,
      turns: chat.turns.map((turn) =>
        turn.id === turnId ? { ...turn, reply: { ...turn.reply, ...reply } } : turn,
      ),
    }));
  }

  /** Whether the prompt stays in the chat. One that got no text of a reply leaves it again. */
  async function run(
    chat: PlaygroundChat,
    selection: ModelSelection,
    prompt: string,
  ): Promise<boolean> {
    const controller = new AbortController();
    const turn: ChatTurn = {
      id: nextId(),
      prompt,
      modelName: selection.model.modelName,
      reply: RUNNING_REPLY,
    };
    runs.current.add(controller);
    updateChat(chat.id, (current) => ({
      ...current,
      runError: null,
      turns: [...current.turns, turn],
    }));
    const reply = await readReply(
      toConverseRequest(chat, selection, prompt),
      controller.signal,
      (text) => updateTurn(chat.id, turn.id, { text }),
    );
    runs.current.delete(controller);
    if (reply.status === 'complete' || reply.text !== '') {
      updateTurn(chat.id, turn.id, reply);
      return true;
    }
    updateChat(chat.id, (current) => ({
      ...current,
      runError: reply.errorMessage,
      turns: current.turns.filter(({ id }) => id !== turn.id),
    }));
    return false;
  }

  return {
    /** Compare mode shows every chat; the others wait hidden while it is off. */
    chats: isComparing ? chats : chats.slice(0, 1),
    isComparing,
    isRunning: chats.some(isChatRunning),
    setComparing: (isOn: boolean) => {
      setIsComparing(isOn);
      if (isOn && chats.length === 1) setChats([...chats, emptyChat(nextId())]);
    },
    addChat: () => setChats([...chats, emptyChat(nextId())]),
    removeChat: (chatId: number) => setChats(chats.filter(({ id }) => id !== chatId)),
    changeChat: (chatId: number, change: Partial<PlaygroundChat>) =>
      updateChat(chatId, (chat) => ({ ...chat, ...change })),
    run,
    stop,
  };
}
