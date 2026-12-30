import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useLeavePageGuard } from './use-leave-page-guard';

const SAME_PATH = `${window.location.pathname}?tab=other`;

/** The click of a link that nobody holds reaches onFollow, which stands for the router. */
function renderPage(isActive: boolean) {
  const onHeld = vi.fn<(href: string) => void>();
  const onFollow = vi.fn<(event: React.MouseEvent) => void>((event) => event.preventDefault());
  function Page() {
    useLeavePageGuard(isActive, onHeld);
    return (
      <div onClick={onFollow}>
        <a href="/other?tab=tags">Other page</a>
        <a href="/other" target="_blank" rel="noreferrer">
          New tab
        </a>
        <a href={SAME_PATH}>Same page</a>
      </div>
    );
  }
  render(<Page />);
  return { onHeld, onFollow };
}

/** False when the page asks the browser to hold the reload. */
function reload(): boolean {
  return window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
}

describe('useLeavePageGuard', () => {
  it('should hold a link to another page and a reload', () => {
    const { onHeld, onFollow } = renderPage(true);

    fireEvent.click(screen.getByRole('link', { name: 'Other page' }));

    expect(onHeld).toHaveBeenCalledExactlyOnceWith('/other?tab=tags');
    expect(onFollow).not.toHaveBeenCalled();
    expect(reload()).toBe(false);
  });

  it.each([
    ['with Ctrl', 'Other page', { ctrlKey: true }],
    ['of a new tab', 'New tab', {}],
    ['to the same path', 'Same page', {}],
  ])('should not hold a link %s', (_case, name, init) => {
    const { onHeld, onFollow } = renderPage(true);

    fireEvent.click(screen.getByRole('link', { name }), init);

    expect(onHeld).not.toHaveBeenCalled();
    expect(onFollow).toHaveBeenCalledOnce();
  });

  it('should hold nothing when it is inactive', () => {
    const { onHeld, onFollow } = renderPage(false);

    fireEvent.click(screen.getByRole('link', { name: 'Other page' }));

    expect(onHeld).not.toHaveBeenCalled();
    expect(onFollow).toHaveBeenCalledOnce();
    expect(reload()).toBe(true);
  });
});
