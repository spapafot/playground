import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { mockApi, renderApp } from '../test/test-utils';
import {
  SplitPanelContext,
  type SplitPanelDefinition,
  useSplitPanel,
  useSplitPanelController,
} from './split-panel';
import { SplitPanelLayout } from './SplitPanelLayout';

function SelectionPage({ name }: { name: string }) {
  const [count, setCount] = useState(0);
  const { isOpen, setOpen } = useSplitPanel({
    header: `${name} details`,
    content: <p>{`${name} was clicked ${count} times`}</p>,
    position: name === 'Test' ? 'side' : undefined,
  });
  // A page that opens its panel right away, as a list with a selected row does
  useEffect(() => {
    if (name === 'Opened') setOpen(true);
  }, [name, setOpen]);
  return (
    <>
      <button onClick={() => setCount(count + 1)}>Click {name}</button>
      <button onClick={() => setOpen(!isOpen)}>Toggle from {name}</button>
      <span>{isOpen ? 'Panel open' : 'Panel closed'}</span>
    </>
  );
}

function PageWithoutPanel() {
  useSplitPanel(null);
  return <p>No panel here</p>;
}

/** The shell's wiring, without the rest of the shell. */
function Shell({ pages }: { pages: string[] }) {
  const splitPanel = useSplitPanelController();
  return (
    <SplitPanelLayout
      {...splitPanel.layoutProps}
      navigationHide
      toolsHide
      content={
        <SplitPanelContext.Provider value={splitPanel.contextValue}>
          {pages.map((name) =>
            name === 'none' ? (
              <PageWithoutPanel key={name} />
            ) : (
              <SelectionPage key={name} name={name} />
            ),
          )}
        </SplitPanelContext.Provider>
      }
    />
  );
}

describe('useSplitPanel', () => {
  it('should show the page panel and follow its content on every render', async () => {
    // Arrange
    const user = userEvent.setup();
    render(<Shell pages={['Instances']} />);
    await user.click(screen.getByRole('button', { name: 'Toggle from Instances' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Click Instances' }));

    // Assert
    expect(screen.getByText('Instances details')).toBeInTheDocument();
    expect(screen.getByText('Instances was clicked 1 times')).toBeInTheDocument();
    expect(screen.getByText('Panel open')).toBeInTheDocument();
  });

  it('should start closed and open from the panel own button', async () => {
    // Arrange
    const user = userEvent.setup();
    render(<Shell pages={['Volumes']} />);
    expect(screen.getByText('Panel closed')).toBeInTheDocument();
    // The toolbar trigger comes first; jsdom cannot tell that the layout shows it
    const [openButton] = screen.getAllByRole('button', { name: 'Open panel', hidden: true });

    // Act
    await user.click(openButton as HTMLElement);

    // Assert
    await waitFor(() => expect(screen.getByText('Panel open')).toBeInTheDocument());
    expect(screen.getAllByRole('button', { name: 'Close panel', hidden: true }).length).toBe(1);
  });

  it('should expand the panel when the page opens it on mount', async () => {
    // Act
    render(<Shell pages={['Opened']} />);

    // Assert: the layout only shows "Close panel" while the panel is expanded
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Close panel', hidden: true })).toHaveLength(1),
    );
    expect(screen.getByText('Panel open')).toBeInTheDocument();
  });

  it('should remove the panel when the page unmounts', () => {
    // Arrange
    const { rerender } = render(<Shell pages={['Volumes']} />);
    expect(screen.getByText('Volumes details')).toBeInTheDocument();

    // Act
    rerender(<Shell pages={['none']} />);

    // Assert
    expect(screen.queryByText('Volumes details')).not.toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: 'Open panel', hidden: true })).toHaveLength(0);
  });

  it('should keep the newer page panel when an older page unmounts after it', () => {
    // Arrange
    const { rerender } = render(<Shell pages={['Instances']} />);
    rerender(<Shell pages={['Instances', 'Snapshots']} />);

    // Act
    rerender(<Shell pages={['Snapshots']} />);

    // Assert
    expect(screen.getByText('Snapshots details')).toBeInTheDocument();
    expect(screen.queryByText('Instances details')).not.toBeInTheDocument();
  });

  it('should start where the page wants it and stay where the user moved it', async () => {
    // Arrange
    const user = userEvent.setup();
    async function readPosition(newPosition?: 'Bottom'): Promise<string> {
      await user.click(
        screen.getByRole('button', { name: 'Split panel preferences', hidden: true }),
      );
      const dialog = within(await screen.findByRole('dialog', { name: 'Split panel preferences' }));
      const isSide = dialog.getByRole<HTMLInputElement>('radio', { name: 'Side' }).checked;
      if (newPosition) await user.click(dialog.getByRole('radio', { name: newPosition }));
      await user.click(dialog.getByRole('button', { name: 'Confirm' }));
      return isSide ? 'side' : 'bottom';
    }
    const { rerender } = render(<Shell pages={['Test']} />);
    await user.click(screen.getByRole('button', { name: 'Toggle from Test' }));

    // Act
    const atStart = await readPosition('Bottom');
    const afterMove = await readPosition();
    rerender(<Shell pages={['none']} />);
    rerender(<Shell pages={['Test']} />);
    const onReturn = await readPosition();

    // Assert
    expect([atStart, afterMove, onReturn]).toEqual(['side', 'bottom', 'bottom']);
  });

  describe('when the page sets how the panel starts', () => {
    const PAGE_UP_KEY_CODE = 33;
    const onPageRender = vi.fn();

    function PanelPage({ panel }: { panel: SplitPanelDefinition }) {
      const { setOpen } = useSplitPanel(panel);
      onPageRender();
      return (
        <>
          <button onClick={() => setOpen(true)}>Open it</button>
          <button onClick={() => setOpen(false)}>Close it from the page</button>
        </>
      );
    }

    function PanelShell({ panel }: { panel?: SplitPanelDefinition }) {
      const { contextValue, layoutProps, closesNavigation } = useSplitPanelController();
      const { splitPanelPreferences, splitPanelShare, onSplitPanelPreferencesChange } = layoutProps;
      return (
        <SplitPanelContext.Provider value={contextValue}>
          <SplitPanelLayout
            {...layoutProps}
            navigationHide
            toolsHide
            content={panel && <PanelPage panel={panel} />}
          />
          <output>{`${splitPanelPreferences.position} ${splitPanelShare}`}</output>
          <p>{closesNavigation ? 'Navigation closed' : 'Navigation as chosen'}</p>
          <button
            onClick={() =>
              onSplitPanelPreferencesChange?.(
                new CustomEvent('change', { detail: { position: 'bottom' } }) as never,
              )
            }
          >
            Move to the bottom
          </button>
        </SplitPanelContext.Provider>
      );
    }

    const HALF: SplitPanelDefinition = {
      header: 'Rules',
      content: 'All rules',
      position: 'side',
      size: 0.5,
    };

    it.each([
      ['the part that it asks for', HALF, 'side 0.5'],
      ['a third of the width at the side', { ...HALF, size: undefined }, `side ${1 / 3}`],
      ['half of the height at the bottom', { header: 'Volumes', content: '' }, 'bottom 0.5'],
    ])('should give a panel %s', (_case, panel, expected) => {
      // Act
      render(<PanelShell panel={panel} />);

      // Assert
      expect(screen.getByRole('status')).toHaveTextContent(expected);
    });

    it('should keep a panel without the gear at the side when another one was moved', async () => {
      // Arrange
      const user = userEvent.setup();
      const { rerender } = render(<PanelShell panel={HALF} />);
      await user.click(screen.getByRole('button', { name: 'Move to the bottom' }));
      expect(screen.getByRole('status')).toHaveTextContent('bottom 0.5');

      // Act
      rerender(<PanelShell panel={{ ...HALF, hidesPreferences: true }} />);

      // Assert
      expect(screen.getByRole('status')).toHaveTextContent('side 0.5');
    });

    it('should not render the page again while the user drags the panel', async () => {
      // Arrange: at the bottom, because the panel can't grow to the side without a real layout
      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(900);
      const user = userEvent.setup();
      render(<PanelShell panel={{ header: 'Volumes', content: 'All volumes' }} />);
      await user.click(screen.getByRole('button', { name: 'Open it' }));
      const handle = screen.getByRole('slider', { name: 'Resize split panel', hidden: true });
      const sizeAtStart = handle.getAttribute('aria-valuenow');
      onPageRender.mockClear();

      // Act
      fireEvent.keyDown(handle, { keyCode: PAGE_UP_KEY_CODE });

      // Assert
      expect(handle.getAttribute('aria-valuenow')).not.toBe(sizeAtStart);
      expect(onPageRender).not.toHaveBeenCalled();
    });

    it('should tell the page only when the user closes the panel', async () => {
      // Arrange
      const user = userEvent.setup();
      const onClose = vi.fn();
      render(<PanelShell panel={{ ...HALF, onClose }} />);
      await user.click(screen.getByRole('button', { name: 'Open it' }));
      await user.click(screen.getByRole('button', { name: 'Close it from the page' }));
      await user.click(screen.getByRole('button', { name: 'Open it' }));
      expect(onClose).not.toHaveBeenCalled();

      // Act
      await user.click(screen.getByRole('button', { name: 'Close panel', hidden: true }));

      // Assert
      expect(onClose).toHaveBeenCalledOnce();
    });

    it('should want the side navigation closed only while a panel with that option is open', async () => {
      // Arrange
      const user = userEvent.setup();
      render(<PanelShell panel={{ ...HALF, closesNavigation: true }} />);
      expect(screen.getByText('Navigation as chosen')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Open it' }));

      // Assert
      expect(screen.getByText('Navigation closed')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Close it from the page' }));
      expect(screen.getByText('Navigation as chosen')).toBeInTheDocument();
    });

    it('should leave the side navigation alone for a panel without that option', async () => {
      // Arrange
      const user = userEvent.setup();
      render(<PanelShell panel={HALF} />);

      // Act
      await user.click(screen.getByRole('button', { name: 'Open it' }));

      // Assert
      expect(screen.getByText('Navigation as chosen')).toBeInTheDocument();
    });

    it('should not render the shell again when only the content of the panel changes', async () => {
      // Arrange
      const user = userEvent.setup();
      const onShellRender = vi.fn();
      function PageWithText() {
        const [text, setText] = useState('First text');
        const { setOpen } = useSplitPanel({ ...HALF, content: text, closesNavigation: true });
        useEffect(() => setOpen(true), [setOpen]);
        return <button onClick={() => setText('Second text')}>Change the text</button>;
      }
      function CountingShell() {
        const { contextValue, layoutProps } = useSplitPanelController();
        onShellRender();
        return (
          <SplitPanelContext.Provider value={contextValue}>
            <SplitPanelLayout
              {...layoutProps}
              navigationHide
              toolsHide
              content={<PageWithText />}
            />
          </SplitPanelContext.Provider>
        );
      }
      render(<CountingShell />);
      onShellRender.mockClear();

      // Act
      await user.click(screen.getByRole('button', { name: 'Change the text' }));

      // Assert
      expect(screen.getByText('Second text')).toBeInTheDocument();
      expect(onShellRender).not.toHaveBeenCalled();
    });

    it('should leave out the gear when the page asks for that', async () => {
      // Arrange
      const user = userEvent.setup();
      const { rerender } = render(<PanelShell panel={HALF} />);
      await user.click(screen.getByRole('button', { name: 'Open it' }));
      const gear = { name: 'Split panel preferences', hidden: true };
      expect(screen.getByRole('button', gear)).toBeInTheDocument();

      // Act
      rerender(<PanelShell panel={{ ...HALF, hidesPreferences: true }} />);

      // Assert
      expect(screen.queryByRole('button', gear)).not.toBeInTheDocument();
    });
  });

  it('should throw a clear error outside the shell', () => {
    // Arrange
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const renderOutside = () => render(<SelectionPage name="Orphan" />);

    // Act and assert
    expect(renderOutside).toThrow('A split panel must be used inside the AppShell.');
  });
});

describe('AppShell split panel', () => {
  it('should show no split panel on a page that does not register one', async () => {
    // Arrange
    mockApi({ '/api/sqs/queues': { body: { queues: [] } } });

    // Act
    renderApp('/sqs/queues');

    // Assert
    await screen.findByRole('heading', { name: /Queues/ });
    expect(screen.queryAllByRole('button', { name: 'Open panel', hidden: true })).toHaveLength(0);
    expect(screen.queryAllByRole('button', { name: 'Close panel', hidden: true })).toHaveLength(0);
  });
});
