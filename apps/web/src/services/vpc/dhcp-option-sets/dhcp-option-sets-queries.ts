import { createResourceQueries } from '../resource-queries';
import { dhcpOptionSetsApi } from './dhcp-option-sets-api';

export const {
  useList: useDhcpOptionSets,
  useOne: useDhcpOptionSet,
  useCreate: useCreateDhcpOptionSet,
  useDelete: useDeleteDhcpOptionSet,
} = createResourceQueries({ area: 'dhcp-option-sets', api: dhcpOptionSetsApi });
