import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';

import type { RouteChromeProps } from '../types';
import { dynamodbPaths } from './dynamodb-paths';

/**
 * On the pages of one table, "Explore items" opens that table, as in the console. Table
 * routes name it :name, item editor routes :table.
 */
export function TableSideNavigation({
  params,
  defaultItems,
  render,
}: RouteChromeProps<SideNavigationProps.Item>) {
  const tableName = params.name ?? params.table ?? '';
  if (!tableName) {
    return <>{render(defaultItems)}</>;
  }
  const items = defaultItems.map((item) =>
    item.type === 'link' && item.href === dynamodbPaths.exploreItems
      ? { ...item, href: dynamodbPaths.exploreTable(tableName) }
      : item,
  );
  return <>{render(items)}</>;
}
