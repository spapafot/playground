import { type ComponentType, lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition, ServiceRoute } from '../types';
import { EDIT_PAGES, type EditPageId, KINESIS_BASE_PATH, kinesisPaths } from './kinesis-paths';

const DataStreamsPage = lazy(async () => ({
  default: (await import('./list/DataStreamsPage')).DataStreamsPage,
}));
const CreateDataStreamPage = lazy(async () => ({
  default: (await import('./create/CreateDataStreamPage')).CreateDataStreamPage,
}));
const DataStreamPage = lazy(async () => ({
  default: (await import('./stream/DataStreamPage')).DataStreamPage,
}));
const SharingPolicyPage = lazy(async () => ({
  default: (await import('./sharing/SharingPolicyPage')).SharingPolicyPage,
}));

const EDIT_COMPONENTS: Readonly<Record<EditPageId, ComponentType>> = {
  'edit-capacity-mode': lazy(async () => ({
    default: (await import('./edit/EditCapacityModePage')).EditCapacityModePage,
  })),
  'edit-provisioned-shards': lazy(async () => ({
    default: (await import('./edit/EditProvisionedShardsPage')).EditProvisionedShardsPage,
  })),
  'edit-record-distribution-strategy': lazy(async () => ({
    default: (await import('./edit/EditRecordDistributionPage')).EditRecordDistributionPage,
  })),
  'edit-maximum-record-size': lazy(async () => ({
    default: (await import('./edit/EditMaxRecordSizePage')).EditMaxRecordSizePage,
  })),
  'edit-encryption': lazy(async () => ({
    default: (await import('./edit/EditEncryptionPage')).EditEncryptionPage,
  })),
  'edit-data-retention-period': lazy(async () => ({
    default: (await import('./edit/EditRetentionPage')).EditRetentionPage,
  })),
  'edit-enhanced-metrics': lazy(async () => ({
    default: (await import('./edit/EditEnhancedMetricsPage')).EditEnhancedMetricsPage,
  })),
  'manage-tags': lazy(async () => ({
    default: (await import('./edit/ManageTagsPage')).ManageTagsPage,
  })),
};

const LIST_CRUMB: Breadcrumb = { text: 'Data streams', href: kinesisPaths.dataStreams };
const CREATE_TITLE = 'Create data stream';
const SHARING_POLICY_TITLE = 'Sharing policy';

function streamCrumbs({ streamName = '' }: RouteParams): Breadcrumb[] {
  return [LIST_CRUMB, { text: streamName, href: kinesisPaths.stream(streamName) }];
}

const EDIT_ROUTES = (Object.keys(EDIT_PAGES) as EditPageId[]).map((page): ServiceRoute => ({
  path: kinesisPaths.editPattern(page),
  component: EDIT_COMPONENTS[page],
  closesNavigation: true,
  pageTitle: () => EDIT_PAGES[page],
  breadcrumbs: (params) => [
    ...streamCrumbs(params),
    { text: EDIT_PAGES[page], href: kinesisPaths.edit(params.streamName ?? '', page) },
  ],
}));

export const kinesisService: ServiceDefinition = {
  id: 'kinesis',
  name: 'Kinesis',
  fullName: 'Amazon Kinesis',
  documentTitleName: 'Kinesis',
  description: 'Collect and read ordered records in real time with data streams',
  category: 'Analytics',
  icon: SERVICE_ICONS.kinesis,
  basePath: KINESIS_BASE_PATH,
  homePath: kinesisPaths.dataStreams,
  navItems: [{ type: 'link', text: LIST_CRUMB.text, href: LIST_CRUMB.href }],
  routes: [
    {
      path: kinesisPaths.dataStreams,
      component: DataStreamsPage,
      pageTitle: () => LIST_CRUMB.text,
      breadcrumbs: () => [LIST_CRUMB],
    },
    {
      path: kinesisPaths.createDataStream,
      component: CreateDataStreamPage,
      closesNavigation: true,
      pageTitle: () => CREATE_TITLE,
      breadcrumbs: () => [LIST_CRUMB, { text: CREATE_TITLE, href: kinesisPaths.createDataStream }],
    },
    ...EDIT_ROUTES,
    {
      path: kinesisPaths.sharingPolicyPattern,
      component: SharingPolicyPage,
      closesNavigation: true,
      pageTitle: () => SHARING_POLICY_TITLE,
      breadcrumbs: (params) => [
        ...streamCrumbs(params),
        {
          text: SHARING_POLICY_TITLE,
          href: kinesisPaths.sharingPolicy(params.streamName ?? ''),
        },
      ],
    },
    {
      path: kinesisPaths.consumerPolicyPattern,
      component: SharingPolicyPage,
      closesNavigation: true,
      pageTitle: () => SHARING_POLICY_TITLE,
      breadcrumbs: (params) => [
        ...streamCrumbs(params),
        {
          text: SHARING_POLICY_TITLE,
          href: kinesisPaths.sharingPolicy(params.streamName ?? '', params.consumerId),
        },
      ],
    },
    {
      // After the edit pages: it takes any last part of the address
      path: kinesisPaths.streamPattern,
      component: DataStreamPage,
      innerParams: ['tab'],
      pageTitle: ({ streamName }) => streamName ?? LIST_CRUMB.text,
      breadcrumbs: streamCrumbs,
    },
  ],
};
