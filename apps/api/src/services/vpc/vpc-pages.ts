import type { Filter } from '@aws-sdk/client-ec2';

/** A filter on one VPC. Most describe calls name it "vpc-id". */
export function vpcFilter(vpcId: string, name = 'vpc-id'): Filter[] {
  return [{ Name: name, Values: [vpcId] }];
}

/** Every item of a paginated describe call. */
export async function collect<Page, Item>(
  pages: AsyncIterable<Page>,
  itemsOf: (page: Page) => Item[] | undefined,
): Promise<Item[]> {
  const items: Item[] = [];
  for await (const page of pages) items.push(...(itemsOf(page) ?? []));
  return items;
}
