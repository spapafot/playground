import type { InferenceSettings } from '../catalog-types';

/** The Configurations panel as typed; numbers stay text until they are checked. */
export interface PlaygroundSettingsForm {
  systemPrompt: string;
  temperature: string;
  topP: string;
  maxTokens: string;
  stopSequences: string[];
}

export interface PlaygroundSettingsErrors {
  temperature?: string;
  topP?: string;
  maxTokens?: string;
}

/** Converse takes temperature and top P from 0 to 1. */
export const PROBABILITY_MIN = 0;
export const PROBABILITY_MAX = 1;
const MIN_MAX_TOKENS = 1;

// Console-like defaults (convention): the playground capture shows no settings panel
export const DEFAULT_PLAYGROUND_SETTINGS: PlaygroundSettingsForm = {
  systemPrompt: '',
  temperature: '0.7',
  topP: '0.9',
  maxTokens: '2048',
  stopSequences: [],
};

function parseNumber(text: string): number | null {
  if (text.trim() === '') return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

function probabilityError(text: string): string | undefined {
  const value = parseNumber(text);
  if (value === null || value < PROBABILITY_MIN || value > PROBABILITY_MAX) {
    return `Enter a number from ${PROBABILITY_MIN} to ${PROBABILITY_MAX}.`;
  }
  return undefined;
}

export function validatePlaygroundSettings(form: PlaygroundSettingsForm): PlaygroundSettingsErrors {
  const maxTokens = parseNumber(form.maxTokens);
  return {
    temperature: probabilityError(form.temperature),
    topP: probabilityError(form.topP),
    maxTokens:
      maxTokens === null || !Number.isInteger(maxTokens) || maxTokens < MIN_MAX_TOKENS
        ? `Enter a whole number of at least ${MIN_MAX_TOKENS}.`
        : undefined,
  };
}

export function hasSettingsErrors(errors: PlaygroundSettingsErrors): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

/** The inferenceConfig of a Converse call; call it only on a form without errors. */
export function toInferenceSettings(form: PlaygroundSettingsForm): InferenceSettings {
  return {
    temperature: Number(form.temperature),
    topP: Number(form.topP),
    maxTokens: Number(form.maxTokens),
    stopSequences: form.stopSequences,
  };
}

/** A slider shows 0 while its field holds text that is not a number. */
export function sliderValue(text: string): number {
  const value = parseNumber(text);
  if (value === null) return PROBABILITY_MIN;
  return Math.min(Math.max(value, PROBABILITY_MIN), PROBABILITY_MAX);
}
