import { EMPTY_VALUE } from '../../../../config';
import type { ModelNames } from '../inference-format';
import type { PromptRouter } from '../inference-types';

/** "Response quality difference: 25%", as the console's routing criteria. */
export function formatRoutingCriteria(router: PromptRouter): string {
  return router.responseQualityDifference === null
    ? EMPTY_VALUE
    : `Response quality difference: ${router.responseQualityDifference}%`;
}

/** "Claude 3 Haiku, Claude 3.5 Sonnet": the models behind the router's inference profiles. */
export function formatRouterModels(router: PromptRouter, names: ModelNames): string {
  if (router.modelArns.length === 0) return EMPTY_VALUE;
  return router.modelArns.map((arn) => names.profileModelName(arn)).join(', ');
}
