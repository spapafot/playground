import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ChatScrollArea } from './ChatScrollArea';

const AREA_HEIGHT = 300;

describe('ChatScrollArea', () => {
  let notifyResize: () => void;

  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          notifyResize = callback;
        }
        observe(): void {}
        disconnect(): void {}
      },
    );
  });

  function renderChat() {
    let contentHeight = 1000;
    const chat = (turnCount: number) => (
      <ChatScrollArea ariaLabel="Chat" turnCount={turnCount}>
        text
      </ChatScrollArea>
    );
    const { rerender } = render(chat(1));
    const area = screen.getByRole('region', { name: 'Chat' });
    // jsdom has no layout
    Object.defineProperty(area, 'clientHeight', { value: AREA_HEIGHT });
    Object.defineProperty(area, 'scrollHeight', { get: () => contentHeight });
    const grow = (height: number) => {
      contentHeight += height;
      act(() => notifyResize());
    };
    grow(0);
    return {
      area,
      grow,
      scrollTo: (scrollTop: number) => fireEvent.scroll(area, { target: { scrollTop } }),
      addTurn: () => rerender(chat(2)),
    };
  }

  it('should follow the text that arrives', () => {
    // Arrange
    const { area, grow } = renderChat();

    // Act
    grow(500);

    // Assert
    expect(area.scrollTop).toBe(1500);
  });

  it('should stay where the user scrolled up to, until they are back at the end', () => {
    // Arrange
    const { area, grow, scrollTo } = renderChat();
    scrollTo(700);
    scrollTo(400);

    // Act
    grow(500);
    const whileReading = area.scrollTop;
    scrollTo(1200);
    grow(500);

    // Assert
    expect(whileReading).toBe(400);
    expect(area.scrollTop).toBe(2000);
  });

  it('should show a new prompt even when the user had scrolled up', () => {
    // Arrange
    const { area, scrollTo, addTurn } = renderChat();
    scrollTo(700);
    scrollTo(100);

    // Act
    addTurn();

    // Assert
    expect(area.scrollTop).toBe(1000);
  });
});
