import { useMemo } from 'react';

import { useModelOptions } from '../../bedrock-queries';
import { toModelId } from '../build-assess-format';

/** "Nova Pro" for a model id or ARN from the shared model options; the id when it is unknown. */
export function useModelName(): (modelIdentifier: string) => string {
  const { data } = useModelOptions();
  return useMemo(() => {
    const names = new Map((data?.models ?? []).map((model) => [model.modelId, model.modelName]));
    return (modelIdentifier: string) => {
      const modelId = toModelId(modelIdentifier);
      return names.get(modelId) ?? modelId;
    };
  }, [data]);
}
