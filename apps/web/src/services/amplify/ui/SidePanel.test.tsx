import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { SidePanel } from './SidePanel';

function PanelHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        See examples
      </button>
      <SidePanel
        open={open}
        onClose={() => setOpen(false)}
        heading="Examples"
        closeLabel="Close editor"
      >
        <p>Redirect example</p>
      </SidePanel>
    </>
  );
}

async function openPanel() {
  const user = userEvent.setup();
  render(<PanelHarness />);
  await user.click(screen.getByRole('button', { name: 'See examples' }));
  return user;
}

describe('SidePanel', () => {
  it('should render a region named by its heading and move focus into it', async () => {
    // Arrange / Act
    await openPanel();

    // Assert
    const panel = screen.getByRole('region', { name: 'Examples' });
    expect(panel).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'Examples' })).toBeInTheDocument();
  });

  it('should close on Escape and return focus to the opener', async () => {
    // Arrange
    const user = await openPanel();

    // Act
    await user.keyboard('{Escape}');

    // Assert
    expect(screen.queryByRole('region', { name: 'Examples' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'See examples' })).toHaveFocus();
  });

  it('should return focus to the opener when the close button is used', async () => {
    // Arrange
    const user = await openPanel();

    // Act
    await user.click(screen.getByRole('button', { name: 'Close editor' }));

    // Assert
    expect(screen.queryByRole('region', { name: 'Examples' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'See examples' })).toHaveFocus();
  });
});
