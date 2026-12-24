/** Beside a search box: "1 match", "3 matches". */
export function matchCountText(count: number | undefined): string {
  return count === 1 ? '1 match' : `${count ?? 0} matches`;
}
