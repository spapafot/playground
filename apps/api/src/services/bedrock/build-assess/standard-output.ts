import type {
  AudioExtractionCategoryType,
  AudioStandardGenerativeFieldType,
  DocumentExtractionGranularityType,
  DocumentOutputTextFormatType,
  ImageExtractionCategoryType,
  ImageStandardGenerativeFieldType,
  StandardOutputConfiguration,
  State,
  VideoExtractionCategoryType,
  VideoStandardGenerativeFieldType,
} from '@aws-sdk/client-bedrock-data-automation';

/** The values each standard output setting takes, in the order the form lists them. */
export const DOCUMENT_GRANULARITIES = [
  'DOCUMENT',
  'PAGE',
  'ELEMENT',
  'WORD',
  'LINE',
] as const satisfies readonly DocumentExtractionGranularityType[];
export const DOCUMENT_TEXT_FORMATS = [
  'PLAIN_TEXT',
  'MARKDOWN',
  'HTML',
  'CSV',
] as const satisfies readonly DocumentOutputTextFormatType[];
export const IMAGE_EXTRACTION_CATEGORIES = [
  'CONTENT_MODERATION',
  'TEXT_DETECTION',
  'LOGOS',
] as const satisfies readonly ImageExtractionCategoryType[];
export const IMAGE_GENERATIVE_FIELDS = [
  'IMAGE_SUMMARY',
  'IAB',
] as const satisfies readonly ImageStandardGenerativeFieldType[];
export const VIDEO_EXTRACTION_CATEGORIES = [
  'CONTENT_MODERATION',
  'TEXT_DETECTION',
  'TRANSCRIPT',
  'LOGOS',
] as const satisfies readonly VideoExtractionCategoryType[];
export const VIDEO_GENERATIVE_FIELDS = [
  'VIDEO_SUMMARY',
  'CHAPTER_SUMMARY',
  'IAB',
] as const satisfies readonly VideoStandardGenerativeFieldType[];
export const AUDIO_EXTRACTION_CATEGORIES = [
  'AUDIO_CONTENT_MODERATION',
  'TRANSCRIPT',
  'TOPIC_CONTENT_MODERATION',
] as const satisfies readonly AudioExtractionCategoryType[];
export const AUDIO_GENERATIVE_FIELDS = [
  'AUDIO_SUMMARY',
  'TOPIC_SUMMARY',
  'IAB',
] as const satisfies readonly AudioStandardGenerativeFieldType[];

export interface DocumentOutputSettings {
  granularity: DocumentExtractionGranularityType[];
  boundingBox: boolean;
  generativeSummary: boolean;
  textFormats: DocumentOutputTextFormatType[];
  additionalFileFormat: boolean;
}

export interface ImageOutputSettings {
  extractionCategories: ImageExtractionCategoryType[];
  boundingBox: boolean;
  generativeFields: ImageStandardGenerativeFieldType[];
}

export interface VideoOutputSettings {
  extractionCategories: VideoExtractionCategoryType[];
  boundingBox: boolean;
  generativeFields: VideoStandardGenerativeFieldType[];
}

export interface AudioOutputSettings {
  extractionCategories: AudioExtractionCategoryType[];
  speakerLabeling: boolean;
  channelLabeling: boolean;
  generativeFields: AudioStandardGenerativeFieldType[];
}

/**
 * A flat view of StandardOutputConfiguration for the project form: every "state" becomes a
 * boolean and every category list holds only what is turned on.
 */
export interface StandardOutputSettings {
  document: DocumentOutputSettings;
  image: ImageOutputSettings;
  video: VideoOutputSettings;
  audio: AudioOutputSettings;
}

interface ToggledTypes<Value> {
  state: State | undefined;
  types?: Value[] | undefined;
}

function isEnabled(state: State | undefined): boolean {
  return state === 'ENABLED';
}

/** A disabled category keeps its types in the emulator's answer; they are not in effect. */
function enabledTypes<Value>(category: ToggledTypes<Value> | undefined): Value[] {
  return isEnabled(category?.state) ? [...(category?.types ?? [])] : [];
}

function toState(enabled: boolean): State {
  return enabled ? 'ENABLED' : 'DISABLED';
}

function toToggledTypes<Value>(types: readonly Value[]): { state: State; types?: Value[] } {
  return types.length > 0 ? { state: 'ENABLED', types: [...types] } : { state: 'DISABLED' };
}

export function fromStandardOutputConfiguration(
  configuration: StandardOutputConfiguration | undefined,
): StandardOutputSettings {
  const document = configuration?.document;
  const image = configuration?.image;
  const video = configuration?.video;
  const audio = configuration?.audio;
  const transcript = audio?.extraction?.category?.typeConfiguration?.transcript;
  return {
    document: {
      granularity: [...(document?.extraction?.granularity?.types ?? [])],
      boundingBox: isEnabled(document?.extraction?.boundingBox?.state),
      generativeSummary: isEnabled(document?.generativeField?.state),
      textFormats: [...(document?.outputFormat?.textFormat?.types ?? [])],
      additionalFileFormat: isEnabled(document?.outputFormat?.additionalFileFormat?.state),
    },
    image: {
      extractionCategories: enabledTypes(image?.extraction?.category),
      boundingBox: isEnabled(image?.extraction?.boundingBox?.state),
      generativeFields: enabledTypes(image?.generativeField),
    },
    video: {
      extractionCategories: enabledTypes(video?.extraction?.category),
      boundingBox: isEnabled(video?.extraction?.boundingBox?.state),
      generativeFields: enabledTypes(video?.generativeField),
    },
    audio: {
      extractionCategories: enabledTypes(audio?.extraction?.category),
      speakerLabeling: isEnabled(transcript?.speakerLabeling?.state),
      channelLabeling: isEnabled(transcript?.channelLabeling?.state),
      generativeFields: enabledTypes(audio?.generativeField),
    },
  };
}

export function toStandardOutputConfiguration(
  settings: StandardOutputSettings,
): StandardOutputConfiguration {
  const { document, image, video, audio } = settings;
  return {
    document: {
      extraction: {
        granularity: { types: [...document.granularity] },
        boundingBox: { state: toState(document.boundingBox) },
      },
      generativeField: { state: toState(document.generativeSummary) },
      outputFormat: {
        textFormat: { types: [...document.textFormats] },
        additionalFileFormat: { state: toState(document.additionalFileFormat) },
      },
    },
    image: {
      extraction: {
        category: toToggledTypes(image.extractionCategories),
        boundingBox: { state: toState(image.boundingBox) },
      },
      generativeField: toToggledTypes(image.generativeFields),
    },
    video: {
      extraction: {
        category: toToggledTypes(video.extractionCategories),
        boundingBox: { state: toState(video.boundingBox) },
      },
      generativeField: toToggledTypes(video.generativeFields),
    },
    audio: {
      extraction: {
        category: {
          ...toToggledTypes(audio.extractionCategories),
          typeConfiguration: {
            transcript: {
              speakerLabeling: { state: toState(audio.speakerLabeling) },
              channelLabeling: { state: toState(audio.channelLabeling) },
            },
          },
        },
      },
      generativeField: toToggledTypes(audio.generativeFields),
    },
  };
}
