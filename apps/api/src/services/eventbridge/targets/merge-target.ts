interface SdkTarget {
  Arn: string | undefined;
  EcsParameters?: object;
}

/**
 * Keeps the target settings Playground has no field for, as long as the target is the same.
 * A setting that was cleared must be present in `changed` as undefined.
 */
export function mergeTarget<Target extends SdkTarget>(
  current: Target | undefined,
  changed: Target,
): Target {
  if (!current || current.Arn !== changed.Arn) return changed;
  return {
    ...current,
    ...changed,
    EcsParameters: changed.EcsParameters && { ...current.EcsParameters, ...changed.EcsParameters },
  };
}
