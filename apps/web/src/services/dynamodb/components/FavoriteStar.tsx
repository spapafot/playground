import Button from '@cloudscape-design/components/button';
import type { ReactNode } from 'react';

import { toggleFavoriteTable, useFavoriteTables } from './favorite-tables';

import '../dynamodb.css';

/** The star before a table name: filled for favorites, which are kept in this browser. */
export function FavoriteStar({ tableName }: { tableName: string }) {
  const isFavorite = useFavoriteTables().includes(tableName);
  return (
    <Button
      variant="inline-icon"
      formAction="none"
      iconName={isFavorite ? 'star-filled' : 'star'}
      ariaLabel={
        isFavorite ? `Remove ${tableName} from favorites` : `Add ${tableName} to favorites`
      }
      onClick={() => toggleFavoriteTable(tableName)}
    />
  );
}

/** A table name with its star before it, on one line. */
export function StarredTableName({
  tableName,
  children,
}: {
  tableName: string;
  children: ReactNode;
}) {
  return (
    <span className="lc-ddb-starred-name">
      <FavoriteStar tableName={tableName} />
      {children}
    </span>
  );
}
