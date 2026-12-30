export const TTL_FIELDS = ['minTtl', 'maxTtl', 'defaultTtl'] as const;

type TtlField = (typeof TTL_FIELDS)[number];

/** The three times to live of a cache policy, or of the legacy settings of a behavior. */
export function ttlErrors(values: Record<TtlField, string>): Partial<Record<TtlField, string>> {
  const invalid = TTL_FIELDS.filter(
    // CloudFront gives no maximum, but a longer number loses its last digits on the way
    (field) => !/^\d+$/.test(values[field].trim()) || !Number.isSafeInteger(Number(values[field])),
  );
  if (invalid.length > 0) {
    return Object.fromEntries(
      invalid.map((field) => [
        field,
        `Enter a whole number of seconds up to ${Number.MAX_SAFE_INTEGER}.`,
      ]),
    );
  }
  const [min, max, usual] = [values.minTtl, values.maxTtl, values.defaultTtl].map(Number) as [
    number,
    number,
    number,
  ];
  if (min > max) return { maxTtl: "The maximum TTL can't be less than the minimum TTL." };
  return usual < min || usual > max
    ? { defaultTtl: 'Enter a value from the minimum to the maximum TTL.' }
    : {};
}
