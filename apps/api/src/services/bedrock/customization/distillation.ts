import type {
  CustomizationConfig,
  RequestMetadataBaseFilters,
  RequestMetadataFilters,
  TrainingDataConfig,
} from '@aws-sdk/client-bedrock';

export interface MetadataFilterDto {
  key: string;
  condition: 'equals' | 'notEquals';
  value: string;
}

/** Prompts, or prompts and responses, that a distillation job reads from invocation logs. */
export interface InvocationLogsDto {
  s3Uri: string | null;
  /** Takes the teacher's responses from the logs too, not only the prompts. */
  usesResponses: boolean;
  metadataFilters: MetadataFilterDto[];
  /** One matching filter is enough. The console only makes filters that all have to match. */
  matchesAnyFilter: boolean;
}

export type InvocationLogsInput = Omit<InvocationLogsDto, 's3Uri' | 'matchesAnyFilter'> & {
  s3Uri: string;
};

export interface DistillationDto {
  /** The id or ARN of a foundation model or an inference profile. */
  teacherModelIdentifier: string | null;
  maxResponseLength: number | null;
}

function toMetadataFilters(
  filters: Pick<RequestMetadataBaseFilters, 'equals' | 'notEquals'>,
): MetadataFilterDto[] {
  return (['equals', 'notEquals'] as const).flatMap((condition) =>
    Object.entries(filters[condition] ?? {}).map(([key, value]) => ({ key, condition, value })),
  );
}

export function toInvocationLogsDto(
  config: TrainingDataConfig | undefined,
): InvocationLogsDto | null {
  const logs = config?.invocationLogsConfig;
  if (!logs) return null;
  const filters = logs.requestMetadataFilters;
  const baseFilters = filters?.andAll ?? filters?.orAll ?? (filters ? [filters] : []);
  return {
    s3Uri: logs.invocationLogSource?.s3Uri ?? null,
    usesResponses: logs.usePromptResponse ?? false,
    metadataFilters: baseFilters.flatMap(toMetadataFilters),
    matchesAnyFilter: (filters?.orAll?.length ?? 0) > 1,
  };
}

export function toDistillationDto(config: CustomizationConfig | undefined): DistillationDto | null {
  const teacher = config?.distillationConfig?.teacherModelConfig;
  if (!teacher) return null;
  return {
    teacherModelIdentifier: teacher.teacherModelIdentifier ?? null,
    maxResponseLength: teacher.maxResponseLengthForInference ?? null,
  };
}

/** Bedrock wants a single filter on its own and several in a list. */
function toRequestMetadataFilters(
  filters: readonly MetadataFilterDto[],
): RequestMetadataFilters | undefined {
  const baseFilters = filters.map(({ key, condition, value }): RequestMetadataBaseFilters => ({
    [condition]: { [key]: value },
  }));
  return baseFilters.length > 1
    ? { andAll: baseFilters }
    : (baseFilters[0] as RequestMetadataFilters);
}

export function toInvocationLogsConfig({
  s3Uri,
  usesResponses,
  metadataFilters,
}: InvocationLogsInput): TrainingDataConfig {
  return {
    invocationLogsConfig: {
      usePromptResponse: usesResponses,
      invocationLogSource: { s3Uri },
      requestMetadataFilters: toRequestMetadataFilters(metadataFilters),
    },
  };
}
