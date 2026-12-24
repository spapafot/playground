import { createResourceQueries } from '../resource-queries';
import { customerGatewaysApi } from './customer-gateways-api';

export const {
  useList: useCustomerGateways,
  useOne: useCustomerGateway,
  useCreate: useCreateCustomerGateway,
  useDelete: useDeleteCustomerGateway,
} = createResourceQueries({
  area: 'customer-gateways',
  api: customerGatewaysApi,
  isChanging: (gateway) => gateway.state === 'pending' || gateway.state === 'deleting',
});
