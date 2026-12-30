import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { Breadcrumb, RouteChromeProps } from '../../types';
import { cloudFrontPaths } from '../cloudfront-paths';
import { cloudFrontKeys } from '../cloudfront-queries';
import type { KeyGroupDetail, PublicKeyDetail } from '../cloudfront-types';

function withName(
  items: readonly Breadcrumb[],
  href: string,
  name: string | undefined,
): Breadcrumb[] {
  return items.map((item) => (item.href === href && name ? { ...item, text: name } : item));
}

// Breadcrumbs belong to the main chunk, the calls of the key pages don't

/** With the name of the key in place of its ID. */
export function PublicKeyBreadcrumbs({
  params: { publicKeyId = '' },
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const { data } = useQuery<PublicKeyDetail, ApiError>({
    queryKey: cloudFrontKeys.publicKey(publicKeyId),
    queryFn: async () => (await import('./key-queries')).readPublicKey(publicKeyId),
  });
  return render(withName(defaultItems, cloudFrontPaths.publicKey(publicKeyId), data?.name));
}

/** With the name of the group in place of its ID. */
export function KeyGroupBreadcrumbs({
  params: { keyGroupId = '' },
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const { data } = useQuery<KeyGroupDetail, ApiError>({
    queryKey: cloudFrontKeys.keyGroup(keyGroupId),
    queryFn: async () => (await import('./key-queries')).readKeyGroup(keyGroupId),
  });
  return render(withName(defaultItems, cloudFrontPaths.keyGroup(keyGroupId), data?.name));
}
