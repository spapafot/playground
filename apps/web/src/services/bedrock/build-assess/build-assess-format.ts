import { EMPTY_VALUE } from '../../../config';
import type {
  AudioExtractionCategory,
  AudioGenerativeField,
  BlueprintType,
  DocumentGranularity,
  DocumentTextFormat,
  EvaluationJobSummary,
  EvaluationTaskType,
  ImageExtractionCategory,
  ImageGenerativeField,
  StandardOutputSettings,
  VideoExtractionCategory,
  VideoGenerativeField,
} from './build-assess-types';
import type { StatusDisplay } from '../bedrock-format';
export { formatUtcOffset } from '../bedrock-format';

export type { StatusDisplay };

export interface Option<Value extends string> {
  value: Value;
  label: string;
}

function lookup(
  statuses: Record<string, StatusDisplay>,
  status: string | null,
): StatusDisplay | null {
  if (!status) return null;
  return statuses[status] ?? { type: 'info', label: status };
}

const PROJECT_STATUSES: Record<string, StatusDisplay> = {
  IN_PROGRESS: { type: 'in-progress', label: 'In progress' },
  COMPLETED: { type: 'success', label: 'Completed' },
  FAILED: { type: 'error', label: 'Failed' },
};

export function projectStatus(status: string | null): StatusDisplay | null {
  return lookup(PROJECT_STATUSES, status);
}

export function isProjectInProgress(status: string | null): boolean {
  return status === 'IN_PROGRESS';
}

const STAGE_LABELS: Record<string, string> = { DEVELOPMENT: 'Development', LIVE: 'Live' };
const PROJECT_TYPE_LABELS: Record<string, string> = { ASYNC: 'Async', SYNC: 'Sync' };

export function formatStage(stage: string | null): string {
  if (!stage) return EMPTY_VALUE;
  return STAGE_LABELS[stage] ?? stage;
}

export function formatProjectType(type: string | null): string {
  if (!type) return EMPTY_VALUE;
  return PROJECT_TYPE_LABELS[type] ?? type;
}

/** The console shows a blueprint's modality as the API value ("DOCUMENT"). */
export const BLUEPRINT_TYPE_OPTIONS: readonly Option<BlueprintType>[] = [
  { value: 'DOCUMENT', label: 'Document' },
  { value: 'IMAGE', label: 'Image' },
  { value: 'VIDEO', label: 'Video' },
  { value: 'AUDIO', label: 'Audio' },
];

export const DOCUMENT_GRANULARITY_OPTIONS: readonly Option<DocumentGranularity>[] = [
  { value: 'DOCUMENT', label: 'Document' },
  { value: 'PAGE', label: 'Page' },
  { value: 'ELEMENT', label: 'Element' },
  { value: 'WORD', label: 'Word' },
  { value: 'LINE', label: 'Line' },
];

export const DOCUMENT_TEXT_FORMAT_OPTIONS: readonly Option<DocumentTextFormat>[] = [
  { value: 'PLAIN_TEXT', label: 'Plain text' },
  { value: 'MARKDOWN', label: 'Markdown' },
  { value: 'HTML', label: 'HTML' },
  { value: 'CSV', label: 'CSV' },
];

export const IMAGE_EXTRACTION_OPTIONS: readonly Option<ImageExtractionCategory>[] = [
  { value: 'CONTENT_MODERATION', label: 'Content moderation' },
  { value: 'TEXT_DETECTION', label: 'Text detection' },
  { value: 'LOGOS', label: 'Logo detection' },
];

export const IMAGE_GENERATIVE_OPTIONS: readonly Option<ImageGenerativeField>[] = [
  { value: 'IMAGE_SUMMARY', label: 'Image summary' },
  { value: 'IAB', label: 'IAB taxonomy' },
];

export const VIDEO_EXTRACTION_OPTIONS: readonly Option<VideoExtractionCategory>[] = [
  { value: 'CONTENT_MODERATION', label: 'Content moderation' },
  { value: 'TEXT_DETECTION', label: 'Text detection' },
  { value: 'TRANSCRIPT', label: 'Transcript' },
  { value: 'LOGOS', label: 'Logo detection' },
];

export const VIDEO_GENERATIVE_OPTIONS: readonly Option<VideoGenerativeField>[] = [
  { value: 'VIDEO_SUMMARY', label: 'Video summary' },
  { value: 'CHAPTER_SUMMARY', label: 'Chapter summary' },
  { value: 'IAB', label: 'IAB taxonomy' },
];

export const AUDIO_EXTRACTION_OPTIONS: readonly Option<AudioExtractionCategory>[] = [
  { value: 'AUDIO_CONTENT_MODERATION', label: 'Audio content moderation' },
  { value: 'TRANSCRIPT', label: 'Transcript' },
  { value: 'TOPIC_CONTENT_MODERATION', label: 'Topic content moderation' },
];

export const AUDIO_GENERATIVE_OPTIONS: readonly Option<AudioGenerativeField>[] = [
  { value: 'AUDIO_SUMMARY', label: 'Audio summary' },
  { value: 'TOPIC_SUMMARY', label: 'Topic summary' },
  { value: 'IAB', label: 'IAB taxonomy' },
];

/** Bedrock's (and the emulator's) defaults for a project created without settings. */
export function defaultStandardOutput(): StandardOutputSettings {
  return {
    document: {
      granularity: ['PAGE', 'ELEMENT'],
      boundingBox: false,
      generativeSummary: false,
      textFormats: ['MARKDOWN'],
      additionalFileFormat: false,
    },
    image: {
      extractionCategories: ['TEXT_DETECTION'],
      boundingBox: true,
      generativeFields: ['IMAGE_SUMMARY'],
    },
    video: {
      extractionCategories: ['TEXT_DETECTION'],
      boundingBox: true,
      generativeFields: ['VIDEO_SUMMARY', 'CHAPTER_SUMMARY'],
    },
    audio: {
      extractionCategories: ['TRANSCRIPT'],
      speakerLabeling: false,
      channelLabeling: false,
      generativeFields: [],
    },
  };
}

function labelsOf<Value extends string>(
  values: readonly Value[],
  options: readonly Option<Value>[],
): string[] {
  return options.filter((option) => values.includes(option.value)).map((option) => option.label);
}

/** What one file type has turned on, as short lines for the project details page. */
export function describeStandardOutput(settings: StandardOutputSettings) {
  const { document, image, video, audio } = settings;
  const yes = (on: boolean, label: string) => (on ? [label] : []);
  return {
    document: [
      ...labelsOf(document.granularity, DOCUMENT_GRANULARITY_OPTIONS).map(
        (label) => `Granularity: ${label}`,
      ),
      ...labelsOf(document.textFormats, DOCUMENT_TEXT_FORMAT_OPTIONS).map(
        (label) => `Output format: ${label}`,
      ),
      ...yes(document.boundingBox, 'Bounding boxes'),
      ...yes(document.generativeSummary, 'Generative field: summary'),
      ...yes(document.additionalFileFormat, 'Additional file format (JSON+files)'),
    ],
    image: [
      ...labelsOf(image.extractionCategories, IMAGE_EXTRACTION_OPTIONS),
      ...yes(image.boundingBox, 'Bounding boxes'),
      ...labelsOf(image.generativeFields, IMAGE_GENERATIVE_OPTIONS),
    ],
    video: [
      ...labelsOf(video.extractionCategories, VIDEO_EXTRACTION_OPTIONS),
      ...yes(video.boundingBox, 'Bounding boxes'),
      ...labelsOf(video.generativeFields, VIDEO_GENERATIVE_OPTIONS),
    ],
    audio: [
      ...labelsOf(audio.extractionCategories, AUDIO_EXTRACTION_OPTIONS),
      ...yes(audio.speakerLabeling, 'Speaker labeling'),
      ...yes(audio.channelLabeling, 'Channel labeling'),
      ...labelsOf(audio.generativeFields, AUDIO_GENERATIVE_OPTIONS),
    ],
  };
}

const EVALUATION_STATUSES: Record<string, StatusDisplay> = {
  InProgress: { type: 'in-progress', label: 'In progress' },
  Completed: { type: 'success', label: 'Completed' },
  Failed: { type: 'error', label: 'Failed' },
  Stopping: { type: 'in-progress', label: 'Stopping' },
  Stopped: { type: 'stopped', label: 'Stopped' },
  Deleting: { type: 'in-progress', label: 'Deleting' },
};

export function evaluationStatus(status: string | null): StatusDisplay | null {
  return lookup(EVALUATION_STATUSES, status);
}

/** Statuses that still change by themselves, so the pages refresh. */
const RUNNING_EVALUATION_STATUSES = new Set(['InProgress', 'Stopping', 'Deleting']);
const FINISHED_EVALUATION_STATUSES = new Set(['Completed', 'Failed', 'Stopped']);

export function isEvaluationJobRunning(status: string | null): boolean {
  return status !== null && RUNNING_EVALUATION_STATUSES.has(status);
}

export function isEvaluationJobStoppable(status: string | null): boolean {
  return status === 'InProgress';
}

/** The emulator deletes only jobs that finished. */
export function isEvaluationJobDeletable(status: string | null): boolean {
  return status !== null && FINISHED_EVALUATION_STATUSES.has(status);
}

/** Convention: the console's Create menu names the evaluation types this way. */
export function formatEvaluationType(
  job: Pick<EvaluationJobSummary, 'jobType' | 'evaluatorModelIdentifiers'>,
): string {
  if (job.jobType === 'Human') return 'Human';
  if (job.jobType !== 'Automated') return job.jobType ?? EMPTY_VALUE;
  return job.evaluatorModelIdentifiers.length > 0
    ? 'Automatic: LLM as a judge'
    : 'Automatic: Programmatic';
}

export const TASK_TYPE_OPTIONS: readonly Option<EvaluationTaskType>[] = [
  { value: 'Generation', label: 'General text generation' },
  { value: 'Summarization', label: 'Text summarization' },
  { value: 'QuestionAndAnswer', label: 'Question and answer' },
  { value: 'Classification', label: 'Text classification' },
];

export function formatTaskType(taskType: string | null): string {
  if (!taskType) return EMPTY_VALUE;
  if (taskType === 'Custom') return 'Custom';
  return TASK_TYPE_OPTIONS.find((option) => option.value === taskType)?.label ?? taskType;
}

export const METRIC_OPTIONS: readonly Option<string>[] = [
  { value: 'Builtin.Toxicity', label: 'Toxicity' },
  { value: 'Builtin.Accuracy', label: 'Accuracy' },
  { value: 'Builtin.Robustness', label: 'Robustness' },
];

/** Text classification has no toxicity metric. */
export function metricOptionsFor(taskType: EvaluationTaskType): readonly Option<string>[] {
  return taskType === 'Classification'
    ? METRIC_OPTIONS.filter((option) => option.value !== 'Builtin.Toxicity')
    : METRIC_OPTIONS;
}

export function formatMetric(metricName: string): string {
  return METRIC_OPTIONS.find((option) => option.value === metricName)?.label ?? metricName;
}

/** The built-in prompt datasets the emulator serves, by task type. */
export const BUILT_IN_DATASETS: Readonly<Record<EvaluationTaskType, readonly Option<string>[]>> = {
  Generation: [
    { value: 'Builtin.Bold', label: 'BOLD' },
    { value: 'Builtin.RealToxicityPrompts', label: 'RealToxicityPrompts' },
    { value: 'Builtin.TREX', label: 'T-REx' },
    { value: 'Builtin.WikiText2', label: 'WikiText2' },
  ],
  Summarization: [{ value: 'Builtin.Gigaword', label: 'Gigaword' }],
  QuestionAndAnswer: [
    { value: 'Builtin.BoolQ', label: 'BoolQ' },
    { value: 'Builtin.NaturalQuestions', label: 'NaturalQuestions' },
    { value: 'Builtin.TriviaQA', label: 'TriviaQA' },
  ],
  Classification: [
    {
      value: 'Builtin.WomensEcommerceClothingReviews',
      label: "Women's Ecommerce Clothing Reviews",
    },
  ],
};

export function formatDatasetName(datasetName: string): string {
  for (const datasets of Object.values(BUILT_IN_DATASETS)) {
    const match = datasets.find((dataset) => dataset.value === datasetName);
    if (match) return match.label;
  }
  return datasetName;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function padTwoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** "November 20, 2026, 19:50:47 (GMT)" for the evaluations' "Creation time (GMT)". */
export function formatGmtDateTime(isoDate: string | null): string {
  if (!isoDate) return EMPTY_VALUE;
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return EMPTY_VALUE;
  const time = [date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds()]
    .map(padTwoDigits)
    .join(':');
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}, ${time} (GMT)`;
}

/** The last segment of an ARN ("...:blueprint/<id>"), the console's "Id" columns. */
export function arnLastSegment(arn: string): string {
  const slash = arn.lastIndexOf('/');
  return slash === -1 ? arn : arn.slice(slash + 1);
}

/** The model id of a foundation model ARN ("...:foundation-model/<id>"), or the value itself. */
export function toModelId(modelIdentifier: string): string {
  if (!modelIdentifier.startsWith('arn:')) return modelIdentifier;
  const slash = modelIdentifier.indexOf('/');
  return slash === -1 ? modelIdentifier : modelIdentifier.slice(slash + 1);
}
