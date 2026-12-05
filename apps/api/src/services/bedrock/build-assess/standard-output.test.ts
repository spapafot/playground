import { describe, expect, it } from 'vitest';
import {
  fromStandardOutputConfiguration,
  type StandardOutputSettings,
  toStandardOutputConfiguration,
} from './standard-output.js';

const SETTINGS: StandardOutputSettings = {
  document: {
    granularity: ['PAGE', 'ELEMENT'],
    boundingBox: true,
    generativeSummary: false,
    textFormats: ['MARKDOWN'],
    additionalFileFormat: false,
  },
  image: { extractionCategories: [], boundingBox: false, generativeFields: ['IMAGE_SUMMARY'] },
  video: {
    extractionCategories: ['TEXT_DETECTION', 'LOGOS'],
    boundingBox: true,
    generativeFields: [],
  },
  audio: {
    extractionCategories: ['TRANSCRIPT'],
    speakerLabeling: true,
    channelLabeling: false,
    generativeFields: ['AUDIO_SUMMARY', 'TOPIC_SUMMARY'],
  },
};

describe('standard output settings', () => {
  it('should turn empty category lists into disabled states without types', () => {
    // Act
    const configuration = toStandardOutputConfiguration(SETTINGS);

    // Assert
    expect(configuration.image).toEqual({
      extraction: { category: { state: 'DISABLED' }, boundingBox: { state: 'DISABLED' } },
      generativeField: { state: 'ENABLED', types: ['IMAGE_SUMMARY'] },
    });
    expect(configuration.video?.generativeField).toEqual({ state: 'DISABLED' });
    expect(configuration.audio?.extraction?.category).toEqual({
      state: 'ENABLED',
      types: ['TRANSCRIPT'],
      typeConfiguration: {
        transcript: {
          speakerLabeling: { state: 'ENABLED' },
          channelLabeling: { state: 'DISABLED' },
        },
      },
    });
    expect(configuration.document).toEqual({
      extraction: {
        granularity: { types: ['PAGE', 'ELEMENT'] },
        boundingBox: { state: 'ENABLED' },
      },
      generativeField: { state: 'DISABLED' },
      outputFormat: {
        textFormat: { types: ['MARKDOWN'] },
        additionalFileFormat: { state: 'DISABLED' },
      },
    });
  });

  it('should read back the settings it wrote', () => {
    // Act
    const roundTrip = fromStandardOutputConfiguration(toStandardOutputConfiguration(SETTINGS));

    // Assert
    expect(roundTrip).toEqual(SETTINGS);
  });

  it('should ignore the types of a disabled category, as the emulator keeps them', () => {
    // Act
    const settings = fromStandardOutputConfiguration({
      image: {
        extraction: {
          category: { state: 'DISABLED', types: ['TEXT_DETECTION'] },
          boundingBox: { state: 'DISABLED' },
        },
        generativeField: { state: 'DISABLED', types: ['IMAGE_SUMMARY'] },
      },
    });

    // Assert
    expect(settings.image).toEqual({
      extractionCategories: [],
      boundingBox: false,
      generativeFields: [],
    });
    expect(settings.document.granularity).toEqual([]);
    expect(settings.audio.speakerLabeling).toBe(false);
  });
});
