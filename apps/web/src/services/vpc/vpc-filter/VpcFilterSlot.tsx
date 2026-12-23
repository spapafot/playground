import { lazy, Suspense } from 'react';

const VpcFilterSelect = lazy(async () => ({
  default: (await import('./VpcFilterSelect')).VpcFilterSelect,
}));

/** Loads the filter with the VPC pages rather than with the shell. */
export function VpcFilterSlot() {
  return (
    <Suspense fallback={null}>
      <VpcFilterSelect />
    </Suspense>
  );
}
