import { fireEvent, screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

/** Fills a text field in one step: these forms are slow to type into. */
export function fill(name: string | RegExp, value: string): void {
  fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
}

/** Opens a "Select model" dialog with this button and takes Nova Pro. */
export async function selectNovaPro(user: UserEvent, buttonName: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: buttonName }));
  const dialog = await screen.findByRole('dialog', { name: 'Select model' });
  await user.click(await within(dialog).findByRole('option', { name: 'Amazon' }));
  await user.click(within(dialog).getByRole('option', { name: /Nova Pro/ }));
  await user.click(within(dialog).getByRole('button', { name: 'Apply' }));
}
