import { EMPTY_VALUE } from '../../../config';

const JSON_INDENT_SPACES = 2;

/** Returns the text unchanged when it is not valid JSON, so a broken policy is still visible. */
export function prettyPrintJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, JSON_INDENT_SPACES);
  } catch {
    return text;
  }
}

export interface DeliveryPolicyItem {
  label: string;
  value: string;
}

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as JsonObject)
    : {};
}

function parseJsonObject(text: string | null): JsonObject {
  if (!text) {
    return {};
  }
  try {
    return asObject(JSON.parse(text));
  } catch {
    return {};
  }
}

function formatCount(value: unknown): string {
  return typeof value === 'number' ? String(value) : EMPTY_VALUE;
}

function formatSeconds(value: unknown): string {
  return typeof value === 'number' ? `${value} seconds` : EMPTY_VALUE;
}

function capitalize(value: unknown): string {
  if (typeof value !== 'string' || value === '') {
    return EMPTY_VALUE;
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatFlag(value: unknown): string {
  if (typeof value !== 'boolean') {
    return EMPTY_VALUE;
  }
  return value ? 'True' : 'False';
}

/**
 * The label / value pairs of the "Delivery policy (HTTP/S)" tab, read from the HTTP part of a
 * delivery policy JSON string. Values the policy leaves out show as "-".
 */
export function describeDeliveryPolicy(policyText: string | null): DeliveryPolicyItem[] {
  const http = asObject(parseJsonObject(policyText).http);
  const retryPolicy = asObject(http.defaultHealthyRetryPolicy);
  const throttlePolicy = asObject(http.defaultThrottlePolicy);
  const requestPolicy = asObject(http.defaultRequestPolicy);

  return [
    { label: 'Number of retries', value: formatCount(retryPolicy.numRetries) },
    { label: 'Retries without delay', value: formatCount(retryPolicy.numNoDelayRetries) },
    { label: 'Minimum delay', value: formatSeconds(retryPolicy.minDelayTarget) },
    { label: 'Maximum delay', value: formatSeconds(retryPolicy.maxDelayTarget) },
    { label: 'Minimum delay retries', value: formatCount(retryPolicy.numMinDelayRetries) },
    { label: 'Maximum delay retries', value: formatCount(retryPolicy.numMaxDelayRetries) },
    { label: 'Maximum receive rate', value: formatCount(throttlePolicy.maxReceivesPerSecond) },
    {
      label: 'Content-Type',
      value:
        typeof requestPolicy.headerContentType === 'string'
          ? requestPolicy.headerContentType
          : EMPTY_VALUE,
    },
    { label: 'Retry-backoff function', value: capitalize(retryPolicy.backoffFunction) },
    {
      label: 'Override subscription policy',
      value: formatFlag(http.disableSubscriptionOverrides),
    },
  ];
}
