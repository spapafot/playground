import { GetAppCommand, UpdateAppCommand, type CacheConfigType } from '@aws-sdk/client-amplify';
import type { AmplifyContext } from '../amplify-context.js';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { toAppDto, type AppDto } from '../amplify-mappers.js';
import { areHeadersReadable, renderCustomHeadersYaml } from './custom-headers-yaml.js';

/** "200" rewrite, "301" and "302" redirects, "404" and "404-200" (a rewrite for missing paths). */
export const CUSTOM_RULE_STATUSES = ['200', '301', '302', '404', '404-200'] as const;

export interface CustomRuleInput {
  source: string;
  target: string;
  /** Null for a stored rule without one: Amplify does not ask for it. */
  status?: string | null;
  /** A country code condition such as "<US>"; empty or null for none. */
  condition?: string | null;
}

export interface CustomHeadersDto {
  /** The text of customHttp.yml. */
  customHeaders: string;
  /** False for text that is no list of rules: Amplify stores it, and the site ignores it. */
  isReadable: boolean;
}

function toCustomHeadersDto(stored: string | undefined): CustomHeadersDto {
  return {
    customHeaders: renderCustomHeadersYaml(stored),
    isReadable: areHeadersReadable(stored),
  };
}

export async function getCustomHeaders(
  context: AmplifyContext,
  appId: string,
): Promise<CustomHeadersDto> {
  const { app } = await context.amplify().send(new GetAppCommand({ appId }));
  return toCustomHeadersDto(app?.customHeaders);
}

export interface CustomHeadersInput {
  customHeaders: string;
  /** What the editor was opened with. A save over newer headers is refused. */
  loaded?: { customHeaders: string };
}

/** Stores customHttp.yml text and answers it as the app now holds it. */
export async function updateCustomHeaders(
  context: AmplifyContext,
  appId: string,
  { customHeaders, loaded }: CustomHeadersInput,
): Promise<CustomHeadersDto> {
  if (loaded) {
    const current = await getCustomHeaders(context, appId);
    assertLoadedState('The custom headers', loaded.customHeaders, current.customHeaders);
  }
  const { app } = await context.amplify().send(new UpdateAppCommand({ appId, customHeaders }));
  return toCustomHeadersDto(app?.customHeaders);
}

export interface CustomRulesInput {
  customRules: CustomRuleInput[];
  /** What the editor was opened with. The order counts, so a save over newer rules is refused. */
  loaded?: { customRules: CustomRuleInput[] };
}

/** Replaces the app's rewrites and redirects; they are evaluated in this order. */
export async function updateCustomRules(
  context: AmplifyContext,
  appId: string,
  { customRules, loaded }: CustomRulesInput,
): Promise<AppDto> {
  if (loaded) {
    const { app: current } = await context.amplify().send(new GetAppCommand({ appId }));
    const currentRules = toAppDto(current ?? {}).customRules;
    assertLoadedState('The rewrites and redirects', loaded.customRules, currentRules);
  }
  const rules = customRules.map(({ source, target, status, condition }) => ({
    source,
    target,
    ...(status ? { status } : {}),
    ...(condition ? { condition } : {}),
  }));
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
