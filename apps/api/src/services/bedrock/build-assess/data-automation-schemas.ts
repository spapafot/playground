import { z } from 'zod';

const MAX_NAME_LENGTH = 128;
const MAX_ARN_LENGTH = 2048;
// Bedrock Data Automation's pattern for the names of projects, blueprints and libraries and for
// the IDs of custom vocabulary lists
const NAME_PATTERN = /^[a-zA-Z0-9-_]+$/;

export const dataAutomationNameSchema = z
  .string()
  .min(1)
  .max(MAX_NAME_LENGTH)
  .regex(NAME_PATTERN, 'Use letters, numbers, hyphens and underscores');

export const arnSchema = z
  .string()
  .min(1)
  .max(MAX_ARN_LENGTH)
  .startsWith('arn:', 'Expected an ARN');
