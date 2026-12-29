import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { ServiceDefinition } from '../types';
import { FIREHOSE_BASE_PATH, firehosePaths } from './firehose-paths';

const FirehoseStreamsPage = lazy(async () => ({
  default: (await import('./list/FirehoseStreamsPage')).FirehoseStreamsPage,
}));

const LIST_TITLE = 'Firehose streams';

export const firehoseService: ServiceDefinition = {
  id: 'firehose',
  name: 'Amazon Data Firehose',
  fullName: 'Amazon Data Firehose',
  documentTitleName: 'Amazon Data Firehose',
  description: 'Deliver streaming data to Amazon S3, with an optional transformation on the way',
  category: 'Analytics',
  icon: SERVICE_ICONS.firehose,
  basePath: FIREHOSE_BASE_PATH,
  homePath: firehosePaths.streams,
  navItems: [{ type: 'link', text: LIST_TITLE, href: firehosePaths.streams }],
  routes: [
    {
      path: firehosePaths.streams,
      component: FirehoseStreamsPage,
      pageTitle: () => LIST_TITLE,
      breadcrumbs: () => [{ text: LIST_TITLE, href: firehosePaths.streams }],
    },
  ],
};
