import { fireEvent, screen } from '@testing-library/react';

/** The policy editor opens in Visual mode; most form tests type JSON. */
export async function openJsonPolicyEditor(): Promise<HTMLTextAreaElement> {
  fireEvent.click(await screen.findByRole('button', { name: 'JSON' }));
  return (await screen.findByLabelText('Policy editor')) as HTMLTextAreaElement;
}
