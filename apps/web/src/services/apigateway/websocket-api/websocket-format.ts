import { EMPTY_VALUE } from '../../../config';
import { functionNameFromArn } from '../apigateway-format';
import type { WebSocketIntegration } from './websocket-types';

/** "my-function (Lambda)", "POST https://example.com (HTTP)" or "Mock". */
export function formatWebSocketIntegration(integration: WebSocketIntegration | null): string {
  if (!integration) return EMPTY_VALUE;
  if (integration.type === 'lambda') {
    return `${functionNameFromArn(integration.functionArn ?? '')} (Lambda)`;
  }
  if (integration.type === 'http') return `${integration.method} ${integration.url} (HTTP)`;
  if (integration.type === 'mock') return 'Mock';
  return 'Other';
}
