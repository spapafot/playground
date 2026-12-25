/** Shapes the customization routes return (apps/api/src/services/bedrock/customization). */

export interface CustomModelSummary {
  arn: string;
  name: string;
  /** Active, Creating or Failed. */
  status: string | null;
  baseModelArn: string | null;
  baseModelId: string | null;
  /** The custom model this one is a copy of. */
  copiedFromArn: string | null;
  customizationType: string | null;
  creationTime: string | null;
}

export interface MetadataFilter {
  key: string;
  condition: 'equals' | 'notEquals';
  value: string;
}

/** The invocation logs that a distillation job reads instead of a dataset. */
export interface TrainingLogs {
  s3Uri: string | null;
  usesResponses: boolean;
  metadataFilters: MetadataFilter[];
  /** One matching filter is enough; only the API can make such a job. */
  matchesAnyFilter: boolean;
}

export interface Distillation {
  /** The id or ARN of a foundation model or an inference profile. */
  teacherModelIdentifier: string | null;
  maxResponseLength: number | null;
}

export interface CustomModel extends CustomModelSummary {
  /** Null for a copy. */
  jobArn: string | null;
  jobName: string | null;
  hyperParameters: Record<string, string>;
  trainingDataS3Uri: string | null;
  invocationLogs: TrainingLogs | null;
  distillation: Distillation | null;
  validationDataS3Uris: string[];
  outputDataS3Uri: string | null;
  kmsKeyArn: string | null;
  failureMessage: string | null;
}

export interface ModelCopyJob {
  arn: string;
  /** InProgress, Completed or Failed. */
  status: string | null;
  sourceModelArn: string | null;
  sourceModelName: string | null;
  /** Set from the start; the model exists once the job has completed. */
  targetModelArn: string | null;
  targetModelName: string | null;
  failureMessage: string | null;
  creationTime: string | null;
}

export interface CopyModelInput {
  targetModelName: string;
  kmsKeyArn?: string;
}

export interface CustomizationJobSummary {
  arn: string;
  name: string;
  status: string | null;
  customizationType: string | null;
  baseModelArn: string | null;
  baseModelId: string | null;
  customModelArn: string | null;
  customModelName: string | null;
  creationTime: string | null;
  lastModifiedTime: string | null;
  endTime: string | null;
}

export interface JobVpc {
  subnetIds: string[];
  securityGroupIds: string[];
}

export interface CustomizationJob extends CustomizationJobSummary {
  roleArn: string | null;
  failureMessage: string | null;
  hyperParameters: Record<string, string>;
  trainingDataS3Uri: string | null;
  invocationLogs: TrainingLogs | null;
  distillation: Distillation | null;
  validationDataS3Uris: string[];
  outputDataS3Uri: string | null;
  kmsKeyArn: string | null;
  vpc: JobVpc | null;
}

/** What the jobs of every customization type take. */
export interface CommonJobInput {
  jobName: string;
  customModelName: string;
  roleArn: string;
  outputDataS3Uri: string;
  kmsKeyArn?: string;
  vpc?: JobVpc;
}

export interface CreateFineTuningJobInput extends CommonJobInput {
  customizationType: 'FINE_TUNING';
  baseModelIdentifier: string;
  trainingDataS3Uri: string;
  validationDataS3Uri?: string;
  hyperParameters: Record<string, string>;
}

export interface CreateDistillationJobInput extends CommonJobInput {
  customizationType: 'DISTILLATION';
  /** The student. */
  baseModelIdentifier: string;
  teacherModelIdentifier: string;
  maxResponseLength: number;
  trainingData:
    | { s3Uri: string }
    | {
        invocationLogs: Pick<TrainingLogs, 'usesResponses' | 'metadataFilters'> & { s3Uri: string };
      };
}

export type CreateCustomizationJobInput = CreateFineTuningJobInput | CreateDistillationJobInput;

export interface InvocationLoggingDataTypes {
  text: boolean;
  image: boolean;
  embedding: boolean;
  video: boolean;
  /** Not in the console's form; a save keeps what was saved. */
  audio: boolean;
}

export interface CloudWatchLogging {
  logGroupName: string;
  roleArn: string;
  largeDataS3Uri: string | null;
}

/** S3 locations are s3://bucket/prefix URIs. */
export interface InvocationLogging {
  s3Uri: string | null;
  cloudWatch: CloudWatchLogging | null;
  dataTypes: InvocationLoggingDataTypes;
}

export interface SaveInvocationLoggingInput extends InvocationLogging {
  /** The settings that the form was opened with: only what the user changed in them is saved. */
  loaded: InvocationLogging | null;
}

export type DataRetentionMode =
  'inherit' | 'default' | 'provider_data_share' | 'aws_review' | 'none';

export interface DataRetention {
  /** A plain string: Bedrock may get modes that this console does not know. */
  mode: string | null;
}

export interface LogGroup {
  name: string;
  arn: string | null;
  creationTime: string | null;
}
