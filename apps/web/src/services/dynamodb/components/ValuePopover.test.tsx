import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ValuePopover } from './ValuePopover';

/** Cloudscape reports misuse through console.warn with this prefix, once per message. */
const CLOUDSCAPE_WARNING_PREFIX = '[AwsUi]';

function cloudscapeWarnings(warn: { mock: { calls: unknown[][] } }): string[] {
  return warn.mock.calls
    .map((call) => call.map(String).join(' '))
    .filter((message) => message.includes(CLOUDSCAPE_WARNING_PREFIX));
}

describe('ValuePopover', () => {
  it('should render without a header and without Cloudscape warnings', async () => {
    // Arrange
    const user = userEvent.setup();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<ValuePopover content="Updated about every six hours.">0 bytes</ValuePopover>);

    // Act
    await user.click(screen.getByText('0 bytes'));

    // Assert
    expect(await screen.findByText('Updated about every six hours.')).toBeInTheDocument();
    expect(cloudscapeWarnings(warn)).toEqual([]);
    // Only the trigger: no dismiss button
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('should offer a dismiss button when it has a header', async () => {
    // Arrange
    const user = userEvent.setup();
    render(
      <ValuePopover header="Capacity mode" content="Charges for the reads and writes.">
        On-demand
      </ValuePopover>,
    );

    // Act
    await user.click(screen.getByText('On-demand'));

    // Assert
    const popover = await screen.findByRole('dialog', { name: 'Capacity mode' });
    expect(popover).toHaveTextContent('Charges for the reads and writes.');
    // The trigger and the dismiss button
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });
});
