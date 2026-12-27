import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { ChangedFieldsAlert } from './ChangedFieldsAlert';

const LONG_TEXT = `${'x'.repeat(300)}\nadded elsewhere`;

describe('ChangedFieldsAlert', () => {
  it('should name the stored values that the next save replaces', async () => {
    const user = userEvent.setup();
    render(
      <ChangedFieldsAlert
        setting="The rule"
        replaced={[
          { label: 'Event pattern', text: '{\n  "source": ["orders"]\n}' },
          { label: 'Description', text: '' },
          { label: 'Input', text: LONG_TEXT },
        ]}
        notes={['The target orders was removed.']}
      />,
    );

    expect(screen.getByText('The rule changed since you opened this page')).toBeInTheDocument();
    const [pattern, description, input] = screen.getAllByRole('listitem') as [
      HTMLElement,
      HTMLElement,
      HTMLElement,
    ];
    expect(pattern).toHaveTextContent(/^Event pattern: { "source": \["orders"\] }$/);
    expect(description).toHaveTextContent(/^Description: none$/);
    expect(input).toHaveTextContent(/^Input: x{200}\.\.\./);
    expect(screen.getByText('The target orders was removed.')).toBeInTheDocument();

    // The end of a long value, where a list shows what was added, is one click away
    const wholeValue = within(input).getByRole('button', { name: 'Show the whole value' });
    expect(wholeValue).toHaveAttribute('aria-expanded', 'false');
    await user.click(wholeValue);
    expect(wholeValue).toHaveAttribute('aria-expanded', 'true');
    expect(within(input).getByText(/added elsewhere$/)).toBeInTheDocument();
  });

  it('should say that the form is saved as it is when nothing stored is replaced', () => {
    render(<ChangedFieldsAlert setting="The rule" replaced={[]} />);

    expect(screen.getByText(/Saving again stores the form as you see it\./)).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });
});
