import { request } from '../../../api/client';
import type { InstanceTypeList } from './ec2-shared-types';

export const instanceTypesApi = {
  /** Every type the emulator offers, with the console export's specs and prices where known. */
  listInstanceTypes: (): Promise<InstanceTypeList> =>
    request<InstanceTypeList>('/ec2/instance-types'),
};
