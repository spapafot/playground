import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { SelectableCard, SelectableCardGroup } from './SelectableCard';

function SourceChoice() {
  const [source, setSource] = useState('');
  return (
    <SelectableCardGroup legend="Deployment method" columns={2}>
      <SelectableCard
        name="method"
        value="zip"
        label="Drag and drop"
        icon="upload"
        description="Upload a zip file."
        checked={source === 'zip'}
        onChange={setSource}
      />
      <SelectableCard
        name="method"
        value="s3"
        label="Amazon S3"
        checked={source === 's3'}
        onChange={setSource}
      />
    </SelectableCardGroup>
  );
}

describe('SelectableCard', () => {
  it('should select a card with the keyboard', async () => {
    // Arrange
    const user = userEvent.setup();
    render(<SourceChoice />);

    // Act
    await user.tab();
    await user.keyboard(' ');

    // Assert
    const dragAndDrop = screen.getByRole('radio', { name: 'Drag and drop' });
    expect(dragAndDrop).toHaveFocus();
    expect(dragAndDrop).toBeChecked();
    expect(dragAndDrop.closest('label')).toHaveClass('amplify-selectable-card--selected');
  });

  it('should move the selection with the arrow keys', async () => {
    // Arrange
    const user = userEvent.setup();
    render(<SourceChoice />);
    await user.click(screen.getByRole('radio', { name: 'Drag and drop' }));

    // Act
    await user.keyboard('{ArrowDown}');

    // Assert
    expect(screen.getByRole('radio', { name: 'Amazon S3' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Drag and drop' })).not.toBeChecked();
  });

  it('should select a card when its label is clicked', async () => {
    // Arrange
    const user = userEvent.setup();
    render(<SourceChoice />);

    // Act
    await user.click(screen.getByText('Amazon S3'));

    // Assert
    expect(screen.getByRole('radio', { name: 'Amazon S3' })).toBeChecked();
  });

  it('should describe the radio by an indented description too, as on Add firewall', () => {
    // Arrange / Act
    render(
      <SelectableCard
        name="firewallSource"
        value="NEW"
        label="Create new"
        description="Create a new configuration."
        indentDescription
        checked
        onChange={() => undefined}
      />,
    );

    // Assert
    const radio = screen.getByRole('radio', { name: 'Create new' });
    expect(radio).toHaveAccessibleDescription('Create a new configuration.');
    expect(screen.getByText('Create a new configuration.')).toHaveClass('amplify-text--tertiary');
  });

  it('should name the group and describe a card by its description', () => {
    // Arrange / Act
    render(<SourceChoice />);

    // Assert
    expect(screen.getByRole('group', { name: 'Deployment method' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Drag and drop' })).toHaveAccessibleDescription(
      'Upload a zip file.',
    );
  });
});
