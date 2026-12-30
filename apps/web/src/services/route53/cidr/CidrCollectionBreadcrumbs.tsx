import type { Breadcrumb, RouteChromeProps } from '../../types';
import { route53Paths } from '../route53-paths';
import { useCidrCollections } from '../route53-queries';

/** The breadcrumbs of a CIDR collection, with its name in place of its ID. */
export function CidrCollectionBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const { collectionId = '' } = params;
  const { data: collections } = useCidrCollections();
  const name = collections?.find(({ id }) => id === collectionId)?.name;
  const path = route53Paths.cidrCollection(collectionId);
  return render(
    defaultItems.map((item) => (item.href === path && name ? { ...item, text: name } : item)),
  );
}
