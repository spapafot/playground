/** Minimum widths that keep common values on one line in lists with many columns. */
export const COLUMN_WIDTHS = {
  /** A resource ID such as "vpc-0123456789abcdef0". */
  id: 230,
  /** An endpoint service ID, which has a longer prefix: "vpce-svc-0123456789abcdef0". */
  endpointServiceId: 260,
  accountId: 150,
  state: 150,
  date: 200,
  address: 170,
} as const;
