import type { AutosuggestProps } from '@cloudscape-design/components/autosuggest';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { agentCoreKeys } from '../agentcore-queries';

interface NamedResource {
  name: string;
  arn: string;
}

export type HookTargetOptionsQuery = UseQueryResult<AutosuggestProps.Option[], ApiError>;

function toOption({ name, arn }: NamedResource): AutosuggestProps.Option {
  return { value: arn, label: name, description: arn };
}

/** The topics of the SNS service, kept under AgentCore's own keys. */
export function useTopicOptions(): HookTargetOptionsQuery {
  return useQuery<AutosuggestProps.Option[], ApiError>({
    queryKey: agentCoreKeys.topics,
    queryFn: async () =>
      (await request<{ topics: NamedResource[] }>('/sns/topics')).topics.map(toOption),
  });
}

/** The same for the event buses of the EventBridge service. */
export function useEventBusOptions(): HookTargetOptionsQuery {
  return useQuery<AutosuggestProps.Option[], ApiError>({
    queryKey: agentCoreKeys.eventBuses,
    queryFn: async () =>
      (await request<{ eventBuses: NamedResource[] }>('/eventbridge/buses')).eventBuses.map(
        toOption,
      ),
  });
}
