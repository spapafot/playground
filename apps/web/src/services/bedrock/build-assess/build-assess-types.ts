import type { RetrievalSettings } from '../bedrock-types';

/** Shapes the build-assess routes return (apps/api/src/services/bedrock/build-assess). */

export type DocumentGranularity = 'DOCUMENT' | 'PAGE' | 'ELEMENT' | 'WORD' | 'LINE';
export type DocumentTextFormat = 'PLAIN_TEXT' | 'MARKDOWN' | 'HTML' | 'CSV';
export type ImageExtractionCategory = 'CONTENT_MODERATION' | 'TEXT_DETECTION' | 'LOGOS';
export type ImageGenerativeField = 'IMAGE_SUMMARY' | 'IAB';
export type VideoExtractionCategory =
  'CONTENT_MODERATION' | 'TEXT_DETECTION' | 'TRANSCRIPT' | 'LOGOS';
export type VideoGenerativeField = 'VIDEO_SUMMARY' | 'CHAPTER_SUMMARY' | 'IAB';
export type AudioExtractionCategory =
  'AUDIO_CONTENT_MODERATION' | 'TRANSCRIPT' | 'TOPIC_CONTENT_MODERATION';
export type AudioGenerativeField = 'AUDIO_SUMMARY' | 'TOPIC_SUMMARY' | 'IAB';

export interface DocumentOutputSettings {
  granularity: DocumentGranularity[];
  boundingBox: boolean;
  generativeSummary: boolean;
  textFormats: DocumentTextFormat[];
  additionalFileFormat: boolean;
}

export interface ImageOutputSettings {
  extractionCategories: ImageExtractionCategory[];
  boundingBox: boolean;
  generativeFields: ImageGenerativeField[];
}

export interface VideoOutputSettings {
  extractionCategories: VideoExtractionCategory[];
  boundingBox: boolean;
  generativeFields: VideoGenerativeField[];
}

export interface AudioOutputSettings {
  extractionCategories: AudioExtractionCategory[];
  speakerLabeling: boolean;
  channelLabeling: boolean;
  generativeFields: AudioGenerativeField[];
}

export interface StandardOutputSettings {
  document: DocumentOutputSettings;
  image: ImageOutputSettings;
  video: VideoOutputSettings;
  audio: AudioOutputSettings;
}

export interface ProjectBlueprint {
  arn: string;
  id: string;
  stage: string | null;
  version: string | null;
}

export interface ProjectSummary {
  arn: string;
  id: string;
  name: string;
  description: string | null;
  stage: string | null;
  type: string | null;
  status: string | null;
  /** A project can use one library. */
  libraryArn: string | null;
  createdAt: string | null;
  lastModifiedAt: string | null;
}

export interface Project extends ProjectSummary {
  standardOutput: StandardOutputSettings;
  blueprints: ProjectBlueprint[];
}

export interface ProjectInput {
  description?: string;
  standardOutput: StandardOutputSettings;
  blueprintArns: string[];
}

/** Only what the user changed. An empty description removes it. */
export interface UpdateProjectInput extends Partial<ProjectInput> {
  /** The settings that the form was opened with, for what the user changed in them. */
  loaded: Pick<ProjectInput, 'standardOutput' | 'blueprintArns'>;
}

export interface CreateProjectInput extends ProjectInput {
  name: string;
}

export type BlueprintType = 'DOCUMENT' | 'IMAGE' | 'VIDEO' | 'AUDIO';

export interface BlueprintSummary {
  arn: string;
  id: string;
  name: string;
  type: string | null;
  stage: string | null;
  latestVersion: string | null;
  description: string | null;
  className: string | null;
  createdAt: string | null;
  lastModifiedAt: string | null;
}

export type BlueprintStage = 'LIVE' | 'DEVELOPMENT';

/** What a copy to a stage replaces. */
export interface BlueprintStageContent {
  schema: string;
  kmsKeyId: string | null;
}

export interface BlueprintStageDetails extends BlueprintStageContent {
  stage: BlueprintStage;
  description: string | null;
  className: string | null;
  lastModifiedAt: string | null;
}

/** The summary is that of the stage that was changed last. */
export interface Blueprint extends BlueprintSummary {
  /** The stages that the blueprint has, each with a schema of its own. */
  stages: BlueprintStageDetails[];
}

export interface UpdateBlueprintInput {
  stage: BlueprintStage;
  schema: string;
  /** The schema that the form was opened with; a save from an older one is refused. */
  loaded: string;
}

export interface CopyBlueprintStageInput {
  sourceStage: BlueprintStage;
  targetStage: BlueprintStage;
  /** Both stages as the dialog showed them; a copy from older ones is refused. */
  loaded: { source: BlueprintStageContent; target: BlueprintStageContent | null };
}

/** The Data Automation resources with tags, by the segment of their API routes. */
export type TaggedResource = 'projects' | 'blueprints' | 'libraries';

export interface BlueprintVersion {
  version: string;
  stage: string | null;
  description: string | null;
  className: string | null;
  schema: string;
  lastModifiedAt: string | null;
}

export interface CreateBlueprintInput {
  name: string;
  type: BlueprintType;
  schema: string;
}

export type EvaluationTaskType =
  'Generation' | 'Summarization' | 'QuestionAndAnswer' | 'Classification';

export interface EvaluationJobSummary {
  arn: string;
  id: string;
  name: string;
  status: string | null;
  jobType: string | null;
  applicationType: EvaluationApplicationType;
  taskTypes: string[];
  modelIdentifiers: string[];
  knowledgeBaseIds: string[];
  /** The names given to responses that came with the dataset. */
  ownResponsesNames: string[];
  evaluatorModelIdentifiers: string[];
  createdAt: string | null;
}

export interface EvaluationModel {
  modelIdentifier: string;
  inferenceParams: string | null;
}

export interface EvaluationDatasetMetrics {
  taskType: string | null;
  datasetName: string;
  datasetS3Uri: string | null;
  metricNames: string[];
}

export interface CustomMetric {
  name: string;
  instructions: string;
  ratingScale: { definition: string; value: string | number }[];
}

export interface EvaluatedKnowledgeBase {
  knowledgeBaseId: string;
  /** Null when only the retrieval is evaluated. */
  responseModelIdentifier: string | null;
  numberOfResults: number | null;
  searchType: string | null;
  filter: Record<string, unknown> | null;
}

export type EvaluationApplicationType = 'ModelEvaluation' | 'RagEvaluation';

export interface EvaluationJob {
  arn: string;
  id: string;
  name: string;
  description: string | null;
  status: string | null;
  jobType: string | null;
  applicationType: EvaluationApplicationType;
  roleArn: string | null;
  createdAt: string | null;
  lastModifiedAt: string | null;
  failureMessages: string[];
  models: EvaluationModel[];
  knowledgeBase: EvaluatedKnowledgeBase | null;
  ownResponsesName: string | null;
  datasetMetricConfigs: EvaluationDatasetMetrics[];
  evaluatorModelIdentifiers: string[];
  customMetrics: CustomMetric[];
  customMetricsEvaluatorModelIdentifier: string | null;
  outputS3Uri: string | null;
  kmsKeyArn: string | null;
}

export interface RecordScore {
  metricName: string;
  /** Null when no score was computed; `message` then says why. */
  score: number | null;
  message: string | null;
}

export interface EvaluationRecord {
  prompt: string;
  referenceResponse: string | null;
  category: string | null;
  response: string | null;
  scores: RecordScore[];
  /** Why the model gave no response. */
  error: string | null;
}

export interface MetricSummary {
  metricName: string;
  average: number | null;
  scoredCount: number;
  unscoredMessage: string | null;
}

/** What one model answered to one dataset. */
export interface EvaluationResult {
  modelIdentifier: string;
  taskType: string;
  datasetName: string;
  recordCount: number;
  responseCount: number;
  /** Lines of the result file that are no result. */
  unreadableCount: number;
  metrics: MetricSummary[];
  /** Only the first ones of a long dataset. */
  records: EvaluationRecord[];
}

export interface EvaluationReport {
  results: EvaluationResult[];
}

export type EvaluationSource =
  | { type: 'model'; modelIdentifier: string }
  | { type: 'ownModelResponses'; name: string }
  | {
      type: 'knowledgeBase';
      knowledgeBaseId: string;
      responseModelIdentifier?: string;
      retrieval?: RetrievalSettings;
    }
  | { type: 'ownRagResponses'; name: string; retrievalOnly: boolean };

export interface EvaluationDatasetInput {
  taskType: EvaluationTaskType;
  name: string;
  s3Uri?: string;
  metricNames: string[];
}

export interface CreateEvaluationJobInput {
  jobName: string;
  description?: string;
  source: EvaluationSource;
  datasets: EvaluationDatasetInput[];
  evaluatorModelIdentifier?: string;
  customMetrics?: {
    evaluatorModelIdentifier: string;
    metrics: {
      name: string;
      instructions: string;
      ratingScale?: { definition: string; value: string | number }[];
    }[];
  };
  outputS3Uri: string;
  kmsKeyArn?: string;
  roleArn: string;
  tags?: Record<string, string>;
}

export interface DeleteEvaluationJobsResult {
  deleted: { arn: string; status: string | null }[];
  errors: { arn: string; code: string | null; message: string | null }[];
}
