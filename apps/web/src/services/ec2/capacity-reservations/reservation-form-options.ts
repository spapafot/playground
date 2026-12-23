import type { RadioGroupProps } from '@cloudscape-design/components/radio-group';

/** EC2's EndDateType. */
export type EndChoice = 'unlimited' | 'limited';

export const END_ITEMS: RadioGroupProps.RadioButtonDefinition[] = [
  { value: 'unlimited', label: 'Manually', description: 'Until you cancel it.' },
  { value: 'limited', label: 'At a specific time' },
];

export const ELIGIBILITY_ITEMS: RadioGroupProps.RadioButtonDefinition[] = [
  {
    value: 'open',
    label: 'Open',
    description: 'Any instance with matching details runs in the reservation.',
  },
  {
    value: 'targeted',
    label: 'Targeted',
    description: 'Only instances that specify this reservation run in it.',
  },
];
