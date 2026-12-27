import { type ReactNode, useEffect, useRef } from 'react';

/** Scroll positions are fractions of a pixel, so the end is seldom hit exactly. */
const END_TOLERANCE_PX = 8;
/** While text arrives, the end moves away from a user who scrolls down to it. */
const NEAR_END_PX = 100;

interface ChatScrollAreaProps {
  ariaLabel: string;
  /** A new prompt brings the end of the chat back into view. */
  turnCount: number;
  children: ReactNode;
}

/**
 * The chat scrolls in its own area, so that the prompt stays in view. It follows the newest text
 * until the user scrolls up, and again once they are back at the end.
 */
export function ChatScrollArea({ ariaLabel, turnCount, children }: ChatScrollAreaProps) {
  const areaRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const isFollowing = useRef(true);
  const lastTop = useRef(0);

  function showEnd(): void {
    const area = areaRef.current;
    if (area && isFollowing.current) area.scrollTop = area.scrollHeight;
  }

  useEffect(() => {
    isFollowing.current = true;
    showEnd();
  }, [turnCount]);

  // More text, a wider window or a higher prompt field: each moves the end of the chat
  useEffect(() => {
    const observer = new ResizeObserver(showEnd);
    for (const element of [areaRef.current, contentRef.current]) {
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, []);

  function handleScroll({ scrollTop, scrollHeight, clientHeight }: HTMLDivElement): void {
    const distance = scrollHeight - clientHeight - scrollTop;
    // Only a move up ends it: the text can grow before the event of the last scroll comes
    if (scrollTop < lastTop.current) isFollowing.current = distance <= END_TOLERANCE_PX;
    else if (distance <= NEAR_END_PX) isFollowing.current = true;
    lastTop.current = scrollTop;
  }

  return (
    <div
      ref={areaRef}
      role="region"
      aria-label={ariaLabel}
      // Without this, the chat could not be scrolled with the keyboard in every browser
      tabIndex={0}
      className="bedrock-playground__chat"
      onScroll={({ currentTarget }) => handleScroll(currentTarget)}
    >
      <div ref={contentRef} className="bedrock-playground__chat-content">
        {children}
      </div>
    </div>
  );
}
