import type { MultiselectProps } from '@cloudscape-design/components/multiselect';

import { useBrowsers, useGateways } from '../tools/tools-queries';
import { formatToolResource, formatToolType } from './harness-format';
import type { HarnessTool } from './harness-types';

export type ToolOption = MultiselectProps.Option & { value: string; label: string };

/** A type of tool that can be added to a harness, as the start of a tool key. */
export type AddableToolType =
  'agentcore_gateway' | 'agentcore_browser' | 'agentcore_code_interpreter';

export interface ToolGroup {
  type: AddableToolType;
  options: ToolOption[];
}

function toolOption(type: AddableToolType, id: string, label: string, description: string) {
  return { value: `${type}:${id}`, label, description };
}

/** The tools that can be added, then those of the harness that only another client can add. */
export function useToolOptions(storedTools: readonly HarnessTool[]): {
  groups: ToolGroup[];
  others: ToolOption[];
  isLoading: boolean;
  hasError: boolean;
} {
  const browsers = useBrowsers();
  const gateways = useGateways();
  const groups: ToolGroup[] = [
    {
      type: 'agentcore_gateway',
      options: (gateways.data ?? []).map(({ id, name }) =>
        toolOption('agentcore_gateway', id, name, id),
      ),
    },
    {
      type: 'agentcore_browser',
      options: [
        toolOption('agentcore_browser', '', 'Browser', 'AWS built-in'),
        ...(browsers.data ?? [])
          .filter(({ builtIn }) => !builtIn)
          .map(({ id, name }) => toolOption('agentcore_browser', id, name, id)),
      ],
    },
    {
      type: 'agentcore_code_interpreter',
      options: [toolOption('agentcore_code_interpreter', '', 'Code interpreter', 'AWS built-in')],
    },
  ];
  const offeredKeys = new Set(groups.flatMap(({ options }) => options.map(({ value }) => value)));
  const others = storedTools
    .filter(({ key }) => !offeredKeys.has(key))
    .map((tool) => ({
      value: tool.key,
      label: tool.name ?? formatToolResource(tool),
      description: formatToolType(tool.type),
    }));
  return {
    groups,
    others,
    isLoading: browsers.isPending || gateways.isPending,
    hasError: Boolean(browsers.error ?? gateways.error),
  };
}
