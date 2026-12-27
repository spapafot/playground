import { fireEvent, screen } from '@testing-library/react';

/**
 * A double click on "Next" of a wizard. In the browser the second click goes to the button that is
 * at that place by then, which user.dblClick can't know, so the test names it.
 */
export async function doubleClickNext(buttonOfNextStep: string): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: 'Next' }), { detail: 1 });
  fireEvent.click(await screen.findByRole('button', { name: buttonOfNextStep }), { detail: 2 });
}
