import { useState, type ReactNode } from 'react';

interface OpenedFormProps<State> {
  openedWith: State;
  children: (state: State) => ReactNode;
}

/**
 * Holds on to the state that a form starts from. A form that compared its fields with a later
 * state would take a change made elsewhere for one of the user.
 */
export function OpenedForm<State>({ openedWith, children }: OpenedFormProps<State>) {
  const [state] = useState(openedWith);
  return <>{children(state)}</>;
}
