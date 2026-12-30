import Input from '@cloudscape-design/components/input';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { ErrorOpenedSection } from './ErrorOpenedSection';

function NameForm() {
  const [name, setName] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  return (
    <>
      <ErrorOpenedSection headerText="Details" hasErrors={showErrors && name === ''}>
        <Input ariaLabel="Name" value={name} onChange={({ detail }) => setName(detail.value)} />
      </ErrorOpenedSection>
      <button onClick={() => setShowErrors(true)}>Save</button>
    </>
  );
}

describe('ErrorOpenedSection', () => {
  it('should open for an error and stay open while the user corrects it', async () => {
    const user = userEvent.setup();
    render(<NameForm />);
    const section = screen.getByRole('button', { name: 'Details' });
    expect(section).toHaveAttribute('aria-expanded', 'false');

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(section).toHaveAttribute('aria-expanded', 'true');

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'shop');
    expect(section).toHaveAttribute('aria-expanded', 'true');
  });

  it('should close again when the user closes it after the correction', async () => {
    const user = userEvent.setup();
    render(<NameForm />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'shop');
    const section = screen.getByRole('button', { name: 'Details' });

    await user.click(section);

    expect(section).toHaveAttribute('aria-expanded', 'false');
  });
});
