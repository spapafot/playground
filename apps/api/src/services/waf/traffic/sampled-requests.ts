import { GetSampledRequestsCommand, type SampledHTTPRequest } from '@aws-sdk/client-wafv2';
import { readEach } from '../../shared/read-each.js';
import type { GetWafClient, WafKey } from '../waf-common.js';

/** WAF keeps samples for this long, and takes no longer time window. */
const SAMPLES_AGE_MS = 3 * 60 * 60 * 1000;
/** Of one rule. */
const MAX_SAMPLES = 100;

export interface SampledRequestDto {
  /** Of the rule that sampled it, or of the web ACL for a request that got its default action. */
  metricName: string;
  /** As ISO text. */
  timestamp: string;
  action: string;
  clientIp: string;
  country: string | null;
  method: string;
  uri: string;
  httpVersion: string;
  headers: { name: string; value: string }[];
  labels: string[];
  ruleWithinRuleGroup: string | null;
  /** Of an own response, or of a CAPTCHA or challenge. */
  responseCode: number | null;
}

function toSampledRequest(sample: SampledHTTPRequest, metricName: string): SampledRequestDto {
  const { Request: request = {} } = sample;
  return {
    metricName,
    timestamp: sample.Timestamp?.toISOString() ?? '',
    action: sample.Action ?? '',
    clientIp: request.ClientIP ?? '',
    country: request.Country ?? null,
    method: request.Method ?? '',
    uri: request.URI ?? '',
    httpVersion: request.HTTPVersion ?? '',
    headers: (request.Headers ?? []).map(({ Name: name = '', Value: value = '' }) => ({
      name,
      value,
    })),
    labels: (sample.Labels ?? []).map(({ Name: name = '' }) => name),
    ruleWithinRuleGroup: sample.RuleNameWithinRuleGroup ?? null,
    responseCode: sample.ResponseCodeSent ?? null,
  };
}

/** The samples of the last 3 hours, the newest first. WAF gives them for one metric at a time. */
export async function readSampledRequests(
  getClient: GetWafClient,
  { scope, arn }: Pick<WafKey, 'scope'> & { arn: string },
  metricNames: readonly string[],
): Promise<SampledRequestDto[]> {
  const endTime = new Date();
  const timeWindow = {
    StartTime: new Date(endTime.getTime() - SAMPLES_AGE_MS),
    EndTime: endTime,
  };
  const samples = await readEach(metricNames, async (metricName) => {
    const { SampledRequests: requests = [] } = await getClient().send(
      new GetSampledRequestsCommand({
        WebAclArn: arn,
        RuleMetricName: metricName,
        Scope: scope,
        MaxItems: MAX_SAMPLES,
        TimeWindow: timeWindow,
      }),
    );
    return requests.map((request) => toSampledRequest(request, metricName));
  });
  return samples.flat().sort((first, second) => second.timestamp.localeCompare(first.timestamp));
}
