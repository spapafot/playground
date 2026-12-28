import { request } from '../../../api/client';
import type { InstanceTypeList, InstanceTypeSearch } from './ec2-shared-types';

const INSTANCE_TYPES_PATH = '/ec2/instance-types';

export const instanceTypesApi = {
  /** Every type the emulator offers, with the console export's specs and prices where known. */
  listInstanceTypes: (): Promise<InstanceTypeList> =>
    request<InstanceTypeList>(INSTANCE_TYPES_PATH),

  /** The names of the current generation types with these attributes. */
  findInstanceTypes: async (search: InstanceTypeSearch): Promise<string[]> =>
    (
      await request<{ instanceTypes: string[] }>(`${INSTANCE_TYPES_PATH}/search`, {
        method: 'POST',
        body: search,
      })
    ).instanceTypes,
};
