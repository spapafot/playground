const ASN_RANGES = [
  [64_512, 65_534],
  [4_200_000_000, 4_294_967_294],
] as const;

export const AMAZON_SIDE_ASN_ERROR = `Enter a whole number from ${ASN_RANGES.map(
  ([first, last]) => `${first} to ${last}`,
).join(', or from ')}.`;

/** The private ASNs that a gateway on the Amazon side can have. Null for anything else. */
export function parseAmazonSideAsn(text: string): number | null {
  const asn = /^\d+$/.test(text.trim()) ? Number(text) : Number.NaN;
  return ASN_RANGES.some(([first, last]) => asn >= first && asn <= last) ? asn : null;
}
