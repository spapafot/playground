import { type ComponentType, lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition, ServiceRoute } from '../types';
import { EDIT_PAGES, type EditPageId, FIREHOSE_BASE_PATH, firehosePaths } from './firehose-paths';

const FirehoseStreamsPage = lazy(async () => ({
  default: (await import('./list/FirehoseStreamsPage')).FirehoseStreamsPage,
}));
const CreateFirehoseStreamPage = lazy(async () => ({
  default: (await import('./create/CreateFirehoseStreamPage')).CreateFirehoseStreamPage,
}));
const FirehoseStreamPage = lazy(async () => ({
  default: (await import('./stream/FirehoseStreamPage')).FirehoseStreamPage,
}));

const EDIT_COMPONENTS: Readonly<Record<EditPageId, ComponentType>> = {
  'edit-transformation': lazy(async () => ({
    default: (await import('./edit/EditTransformationPage')).EditTransformationPage,
  })),
  'edit-destination': lazy(async () => ({
    default: (await import('./edit/EditDestinationPage')).EditDestinationPage,
  })),
  'edit-backup': lazy(async () => ({
    default: (await import('./edit/EditBackupPage')).EditBackupPage,
  })),
  'edit-encryption': lazy(async () => ({
    default: (await import('./edit/EditEncryptionPage')).EditEncryptionPage,
  })),
  'edit-error-logging': lazy(async () => ({
    default: (await import('./edit/EditErrorLoggingPage')).EditErrorLoggingPage,
  })),
  'edit-service-access': lazy(async () => ({
    default: (await import('./edit/EditServiceAccessPage')).EditServiceAccessPage,
  })),
  'manage-tags': lazy(async () => ({
    default: (await import('./edit/ManageTagsPage')).ManageTagsPage,
  })),
};

const LIST_CRUMB: Breadcrumb = { text: 'Firehose streams', href: firehosePaths.streams };
const CREATE_TITLE = 'Create Firehose stream';

function streamCrumbs({ streamName = '' }: RouteParams): Breadcrumb[] {
  return [LIST_CRUMB, { text: streamName, href: firehosePaths.stream(streamName) }];
}

const EDIT_ROUTES = (Object.keys(EDIT_PAGES) as EditPageId[]).map((page): ServiceRoute => ({
  path: firehosePaths.editPattern(page),
  component: EDIT_COMPONENTS[page],
  closesNavigation: true,
  pageTitle: () => EDIT_PAGES[page],
  breadcrumbs: (params) => [
    ...streamCrumbs(params),
    { text: EDIT_PAGES[page], href: firehosePaths.edit(params.streamName ?? '', page) },
  ],
}));

export const firehoseService: ServiceDefinition = {
  id: 'firehose',
  name: 'Amazon Data Firehose',
  fullName: 'Amazon Data Firehose',
  documentTitleName: 'Amazon Data Firehose',
  description:
    'Deliver streaming data to Amazon S3 or an HTTP endpoint, with an optional transformation',
  category: 'Analytics',
  icon: SERVICE_ICONS.firehose,
  basePath: FIREHOSE_BASE_PATH,
  homePath: firehosePaths.streams,
  navItems: [{ type: 'link', text: LIST_CRUMB.text, href: LIST_CRUMB.href }],
  routes: [
    {
      path: firehosePaths.streams,
      component: FirehoseStreamsPage,
      pageTitle: () => LIST_CRUMB.text,
      breadcrumbs: () => [LIST_CRUMB],
    },
    {
      path: firehosePaths.createStream,
      component: CreateFirehoseStreamPage,
      closesNavigation: true,
      pageTitle: () => CREATE_TITLE,
      breadcrumbs: () => [LIST_CRUMB, { text: CREATE_TITLE, href: firehosePaths.createStream }],
    },
    ...EDIT_ROUTES,
    {
      // After the edit pages: it takes any last part of the address
      path: firehosePaths.streamPattern,
      component: FirehoseStreamPage,
      innerParams: ['tab'],
      pageTitle: ({ streamName }) => streamName ?? LIST_CRUMB.text,
      breadcrumbs: streamCrumbs,
    },
  ],
};
