/** What a container needs to render the console's "Last updated" and refresh button. */
export interface TableRefresh {
  updatedAt: number;
  isRefreshing: boolean;
  onRefresh: () => void;
}
