import { lazy, Suspense } from 'react';

const IamSearch = lazy(async () => ({ default: (await import('./IamSearch')).IamSearch }));

/** Loads the search box with the IAM pages rather than with the shell. */
export function IamSearchSlot() {
  return (
    <Suspense fallback={null}>
      <IamSearch />
    </Suspense>
  );
}
