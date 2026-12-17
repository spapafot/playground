import type { TransitionMinimumSize } from '../management-types';

export const TRANSITION_SIZE_LABEL = 'Default minimum object size for transitions';

export const TRANSITION_SIZE_OPTIONS: {
  value: TransitionMinimumSize;
  label: string;
  description: string;
}[] = [
  {
    value: 'all_storage_classes_128K',
    label: 'All storage classes 128K',
    description: 'Objects smaller than 128 KB will not transition to any storage class by default.',
  },
  {
    value: 'varies_by_storage_class',
    label: 'Varies by storage class',
    description:
      'Objects smaller than 128 KB will transition to the Glacier Flexible Retrieval or Glacier ' +
      'Deep Archive storage classes. By default, all other storage classes will prevent ' +
      'transitions smaller than 128 KB.',
  },
];

export function formatTransitionSize(size: string): string {
  return TRANSITION_SIZE_OPTIONS.find((option) => option.value === size)?.label ?? size;
}
