import AppLayoutToolbar from '@cloudscape-design/components/app-layout-toolbar';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mockApi, renderApp } from '../test/test-utils';
import {
  SplitPanelContext,
  type SplitPanelDefinition,
  useSplitPanel,
  useSplitPanelController,
} from './split-panel';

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
    <AppLayoutToolbar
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
    const WINDOW_WIDTH = 1500;
    const WINDOW_HEIGHT = 900;

    function PanelPage({ panel }: { panel: SplitPanelDefinition }) {
      const { setOpen } = useSplitPanel(panel);
      return <button onClick={() => setOpen(true)}>Open it</button>;
    }

    function PanelShell({ panel }: { panel?: SplitPanelDefinition }) {
      const { contextValue, layoutProps } = useSplitPanelController();
      const { splitPanelSize, onSplitPanelResize } = layoutProps;
      return (
        <SplitPanelContext.Provider value={contextValue}>
          <AppLayoutToolbar
            {...layoutProps}
            navigationHide
            toolsHide
            content={panel && <PanelPage panel={panel} />}
          />
          <output>{splitPanelSize}</output>
          <button
            onClick={() =>
              onSplitPanelResize?.(new CustomEvent('resize', { detail: { size: 640 } }) as never)
            }
          >
            Drag to 640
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

    beforeEach(() => {
      vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(WINDOW_WIDTH);
      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(WINDOW_HEIGHT);
    });

    it.each([
      ['half of the width for a side panel that asks for it', HALF, 750],
      ['a third of the width for another side panel', { ...HALF, size: undefined }, 500],
      ['half of the height at the bottom', { header: 'Volumes', content: '' }, 450],
    ])('should take %s', (_case, panel, expectedSize) => {
      // Act
      render(<PanelShell panel={panel} />);

      // Assert
      expect(screen.getByRole('status')).toHaveTextContent(String(expectedSize));
    });

    it('should keep the size that the user dragged the panel to when it comes back', async () => {
      // Arrange
      const user = userEvent.setup();
      const { rerender } = render(<PanelShell panel={HALF} />);

      // Act
      await user.click(screen.getByRole('button', { name: 'Drag to 640' }));
      rerender(<PanelShell />);
      rerender(<PanelShell panel={HALF} />);

      // Assert
      expect(screen.getByRole('status')).toHaveTextContent('640');
    });

    it('should tell the page when the user closes the panel, and not when it opens', async () => {
      // Arrange
      const user = userEvent.setup();
      const onClose = vi.fn();
      render(<PanelShell panel={{ ...HALF, onClose }} />);
      await user.click(screen.getByRole('button', { name: 'Open it' }));
      expect(onClose).not.toHaveBeenCalled();

      // Act
      await user.click(screen.getByRole('button', { name: 'Close panel', hidden: true }));

      // Assert
      expect(onClose).toHaveBeenCalledOnce();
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
