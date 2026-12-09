import { GetAppCommand, UpdateAppCommand, type CacheConfigType } from '@aws-sdk/client-amplify';
import type { AmplifyContext } from '../amplify-context.js';
import { toAppDto, type AppDto } from '../amplify-mappers.js';
import { renderCustomHeadersYaml } from './custom-headers-yaml.js';

/** "200" rewrite, "301" and "302" redirects, "404" and "404-200" (a rewrite for missing paths). */
export const CUSTOM_RULE_STATUSES = ['200', '301', '302', '404', '404-200'] as const;

export interface CustomRuleInput {
  source: string;
  target: string;
  status: (typeof CUSTOM_RULE_STATUSES)[number];
  /** A country code condition such as "<US>"; empty or null for none. */
  condition?: string | null;
}

export async function getCustomHeaders(context: AmplifyContext, appId: string): Promise<string> {
  const { app } = await context.amplify().send(new GetAppCommand({ appId }));
  return renderCustomHeadersYaml(app?.customHeaders);
}

/** Stores customHttp.yml text and answers it as the app now holds it. */
export async function updateCustomHeaders(
  context: AmplifyContext,
  appId: string,
  customHeaders: string,
): Promise<string> {
  const { app } = await context.amplify().send(new UpdateAppCommand({ appId, customHeaders }));
  return renderCustomHeadersYaml(app?.customHeaders);
}

/** Replaces the app's rewrites and redirects; they are evaluated in this order. */
export async function updateCustomRules(
  context: AmplifyContext,
  appId: string,
  customRules: CustomRuleInput[],
): Promise<AppDto> {
  const rules = customRules.map(({ condition, ...rule }) =>
    condition ? { ...rule, condition } : rule,
  );
  const { app } = await context.amplify().send(new UpdateAppCommand({ appId, customRules: rules }));
  return toAppDto(app ?? {});
}

/** "Keep cookies in cache key": AMPLIFY_MANAGED keeps them, AMPLIFY_MANAGED_NO_COOKIES does not. */
export async function updateCacheConfig(
  context: AmplifyContext,
  appId: string,
  cacheConfigType: CacheConfigType,
): Promise<AppDto> {
  const { app } = await context
    .amplify()
    .send(new UpdateAppCommand({ appId, cacheConfig: { type: cacheConfigType } }));
  return toAppDto(app ?? {});
}
