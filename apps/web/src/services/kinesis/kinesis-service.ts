import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { ServiceDefinition } from '../types';
import { KINESIS_BASE_PATH, kinesisPaths } from './kinesis-paths';

const DataStreamsPage = lazy(async () => ({
  default: (await import('./list/DataStreamsPage')).DataStreamsPage,
}));

const LIST_TITLE = 'Data streams';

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
  navItems: [{ type: 'link', text: LIST_TITLE, href: kinesisPaths.dataStreams }],
  routes: [
    {
      path: kinesisPaths.dataStreams,
      component: DataStreamsPage,
      pageTitle: () => LIST_TITLE,
      breadcrumbs: () => [{ text: LIST_TITLE, href: kinesisPaths.dataStreams }],
    },
  ],
};
