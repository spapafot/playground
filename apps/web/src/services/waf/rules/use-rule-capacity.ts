import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { useDebouncedValue } from '../../cognito/users-groups/components/use-debounced-value';
import { wafApi } from '../waf-api';
import type { RuleJson, Scope } from '../waf-types';

const TYPING_PAUSE_MS = 500;

/**
 * Asks WAF how much capacity a rule needs, once the user stops typing. Null for a rule that is not
 * complete. WAF also refuses here what it would refuse in a save.
 */
export function useRuleCapacity(
  scope: Scope,
  rule: RuleJson | null,
): UseQueryResult<number, ApiError> {
  const checkedRule = useDebouncedValue(rule && JSON.stringify(rule), TYPING_PAUSE_MS);
  return useQuery<number, ApiError>({
    queryKey: ['waf-capacity', scope, checkedRule],
    enabled: checkedRule !== null,
    queryFn: () => wafApi.checkCapacity(scope, [JSON.parse(checkedRule ?? '') as RuleJson]),
  });
}
