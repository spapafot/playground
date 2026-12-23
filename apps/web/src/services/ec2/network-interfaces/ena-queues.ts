import type { InstanceTypeLaunchSupport } from '../shared/ec2-shared-types';

/** The select value for "as many queues as the instance type gives an interface". */
export const DEFAULT_ENA_QUEUES = 'default';

/** "Default (8)" and the powers of 2 up to what one interface of the type can have. */
export function enaQueueOptions(
  support: InstanceTypeLaunchSupport['enaQueues'],
): Array<{ value: string; label: string }> {
  const options = [
    {
      value: DEFAULT_ENA_QUEUES,
      label: support?.default ? `Default (${support.default})` : 'Default',
    },
  ];
  for (let count = 1; count <= (support?.maximum ?? 0); count *= 2) {
    options.push({ value: String(count), label: String(count) });
  }
  return options;
}
