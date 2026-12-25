import { useModelOptions } from '../../bedrock-queries';

/** The name of a model or an inference profile by its id or ARN; the id itself when unknown. */
export function useModelName(): (modelId: string) => string {
  const { data } = useModelOptions();
  return (modelId) => {
    const model = data?.models.find((item) => [item.modelId, item.modelArn].includes(modelId));
    const profile = data?.inferenceProfiles.find((item) => [item.id, item.arn].includes(modelId));
    return model?.modelName ?? profile?.name ?? modelId;
  };
}
