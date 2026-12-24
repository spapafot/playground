import { request } from '../../api/client';

/** The calls every VPC area has under /api/vpc/<segment>. */
export interface ResourceApi<Resource, CreateInput> {
  /** The API path of one resource, for the calls only its area has. */
  pathOf: (id: string) => string;
  list: () => Promise<Resource[]>;
  get: (id: string) => Promise<Resource>;
  create: (input: CreateInput) => Promise<Resource>;
  delete: (id: string) => Promise<void>;
}

interface ResourceApiOptions {
  /** The path segment, for example "peering-connections". */
  segment: string;
  /** The keys the API answers under, for example "peeringConnection" and "peeringConnections". */
  singular: string;
  plural: string;
}

export function createResourceApi<Resource, CreateInput>({
  segment,
  singular,
  plural,
}: ResourceApiOptions): ResourceApi<Resource, CreateInput> {
  const basePath = `/vpc/${segment}`;
  const pathOf = (id: string) => `${basePath}/${encodeURIComponent(id)}`;
  const readOne = async (path: string, options?: Parameters<typeof request>[1]) =>
    (await request<Record<string, Resource>>(path, options))[singular] as Resource;
  return {
    pathOf,
    list: async () => (await request<Record<string, Resource[]>>(basePath))[plural] ?? [],
    get: (id) => readOne(pathOf(id)),
    create: (input) => readOne(basePath, { method: 'POST', body: input }),
    delete: (id) => request<void>(pathOf(id), { method: 'DELETE' }),
  };
}
