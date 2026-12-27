import { useMemo } from 'react';

import { useModelOptions } from '../bedrock-queries';

const FOUNDATION_MODEL_ARN = /:foundation-model\/(.+)$/;

/** "Nova Pro" for the id or the ARN of a model or an inference profile; the id when unknown. */
export function useModelName(): (modelIdentifier: string) => string {
  const { data } = useModelOptions();
  return useMemo(() => {
    const names = new Map<string, string>();
    for (const model of data?.models ?? []) names.set(model.modelId, model.modelName);
    for (const profile of data?.inferenceProfiles ?? []) {
      names.set(profile.id, profile.name);
      names.set(profile.arn, profile.name);
    }
    return (modelIdentifier: string) => {
      const modelId = FOUNDATION_MODEL_ARN.exec(modelIdentifier)?.[1] ?? modelIdentifier;
      return names.get(modelId) ?? modelId;
    };
  }, [data]);
}
