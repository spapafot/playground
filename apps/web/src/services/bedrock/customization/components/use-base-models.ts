import { useMemo } from 'react';

import { useModelOptions } from '../../bedrock-queries';
import { type BaseModelLookup, buildBaseModelLookup } from '../customization-format';

/** Base model names and providers from the shared model options (cached for minutes). */
export function useBaseModels(): BaseModelLookup {
  const { data } = useModelOptions();
  return useMemo(() => buildBaseModelLookup(data), [data]);
}
