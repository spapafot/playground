import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ChangedFieldsAlert } from './ChangedFieldsAlert';

const LONG_TEXT = 'x'.repeat(300);

describe('ChangedFieldsAlert', () => {
  it('should name the stored values that the next save replaces', () => {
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
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Event pattern: { "source": ["orders"] }',
      'Description: none',
      `Input: ${'x'.repeat(200)}...`,
    ]);
    expect(screen.getByText('The target orders was removed.')).toBeInTheDocument();
  });

  it('should say that the form is saved as it is when nothing stored is replaced', () => {
    render(<ChangedFieldsAlert setting="The rule" replaced={[]} />);

    expect(screen.getByText(/Saving again stores the form as you see it\./)).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });
});
