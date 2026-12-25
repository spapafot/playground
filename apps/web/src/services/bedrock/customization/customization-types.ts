/** Shapes the customization routes return (apps/api/src/services/bedrock/customization). */

export interface CustomModelSummary {
  arn: string;
  name: string;
  /** Active, Creating or Failed. */
  status: string | null;
  baseModelArn: string | null;
  baseModelId: string | null;
  customizationType: string | null;
  creationTime: string | null;
}

export interface CustomModel extends CustomModelSummary {
  jobArn: string | null;
  jobName: string | null;
  hyperParameters: Record<string, string>;
  trainingDataS3Uri: string | null;
  validationDataS3Uris: string[];
  outputDataS3Uri: string | null;
  failureMessage: string | null;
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

export interface CustomizationJob extends CustomizationJobSummary {
  roleArn: string | null;
  failureMessage: string | null;
  hyperParameters: Record<string, string>;
  trainingDataS3Uri: string | null;
  validationDataS3Uris: string[];
  outputDataS3Uri: string | null;
}

export interface CreateFineTuningJobInput {
  jobName: string;
  customModelName: string;
  baseModelIdentifier: string;
  roleArn: string;
  trainingDataS3Uri: string;
  validationDataS3Uri?: string;
  outputDataS3Uri: string;
  hyperParameters: Record<string, string>;
}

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

export interface LogGroup {
  name: string;
  arn: string | null;
  creationTime: string | null;
}
