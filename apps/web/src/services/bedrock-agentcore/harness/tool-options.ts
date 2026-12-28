import type { MultiselectProps } from '@cloudscape-design/components/multiselect';

import { useBrowsers, useGateways } from '../tools/tools-queries';
import { formatToolResource, formatToolType } from './harness-format';
import type { HarnessTool } from './harness-types';

/** The tools that can be added, then those of the harness that only another client can add. */
export function useToolOptions(storedTools: readonly HarnessTool[]): {
  options: MultiselectProps.OptionGroup[];
  isLoading: boolean;
  hasError: boolean;
} {
  const browsers = useBrowsers();
  const gateways = useGateways();
  const options: MultiselectProps.OptionGroup[] = [
    {
      label: 'Browsers',
      options: [
        { value: 'agentcore_browser:', label: 'Browser', description: 'AWS built-in' },
        ...(browsers.data ?? [])
          .filter(({ builtIn }) => !builtIn)
          .map(({ id, name }) => ({
            value: `agentcore_browser:${id}`,
            label: name,
            description: id,
          })),
      ],
    },
    {
      label: 'Code interpreters',
      options: [
        {
          value: 'agentcore_code_interpreter:',
          label: 'Code interpreter',
          description: 'AWS built-in',
        },
      ],
    },
    {
      label: 'Gateways',
      options: (gateways.data ?? []).map(({ id, name }) => ({
        value: `agentcore_gateway:${id}`,
        label: name,
        description: id,
      })),
    },
  ];
  const offeredKeys = new Set(
    options.flatMap((group) => group.options.map(({ value }) => value ?? '')),
  );
  const others = storedTools.filter(({ key }) => !offeredKeys.has(key));
  return {
    options: [
      ...options,
      ...(others.length > 0
        ? [
            {
              label: 'Other tools of this harness',
              options: others.map((tool) => ({
                value: tool.key,
                label: tool.name ?? formatToolResource(tool),
                description: formatToolType(tool.type),
              })),
            },
          ]
        : []),
    ],
    isLoading: browsers.isPending || gateways.isPending,
    hasError: Boolean(browsers.error ?? gateways.error),
  };
}
