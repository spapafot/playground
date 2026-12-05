import { useMemo } from 'react';

import { useModelOptions } from '../../bedrock-queries';
import { buildModelNames, type ModelNames } from '../inference-format';

/** Model and inference profile names from the shared model options (cached for minutes). */
export function useModelNames(): ModelNames {
  const { data } = useModelOptions();
  return useMemo(() => buildModelNames(data), [data]);
}
