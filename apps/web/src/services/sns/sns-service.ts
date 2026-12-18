import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import { platformApplicationName } from './mobile-push/platform-application-name';
import { subscriptionIdFromArn, topicNameFromArn } from './sns-format';
import { SNS_BASE_PATH, snsPaths } from './sns-paths';

const SnsDashboardPage = lazy(async () => ({
  default: (await import('./dashboard/SnsDashboardPage')).SnsDashboardPage,
}));
const PlatformApplicationsPage = lazy(async () => ({
  default: (await import('./mobile-push/PlatformApplicationsPage')).PlatformApplicationsPage,
}));
const CreatePlatformApplicationPage = lazy(async () => ({
  default: (await import('./mobile-push/CreatePlatformApplicationPage'))
    .CreatePlatformApplicationPage,
}));
const PlatformApplicationPage = lazy(async () => ({
  default: (await import('./mobile-push/PlatformApplicationPage')).PlatformApplicationPage,
}));
const EditPlatformApplicationPage = lazy(async () => ({
  default: (await import('./mobile-push/EditPlatformApplicationPage')).EditPlatformApplicationPage,
}));
const TextMessagingPage = lazy(async () => ({
  default: (await import('./sms/TextMessagingPage')).TextMessagingPage,
}));
const EditSmsPreferencesPage = lazy(async () => ({
  default: (await import('./sms/EditSmsPreferencesPage')).EditSmsPreferencesPage,
}));
const TopicListPage = lazy(async () => ({
  default: (await import('./topics/TopicListPage')).TopicListPage,
}));
const TopicDetailPage = lazy(async () => ({
  default: (await import('./topics/TopicDetailPage')).TopicDetailPage,
}));
const CreateTopicPage = lazy(async () => ({
  default: (await import('./topic-form/CreateTopicPage')).CreateTopicPage,
}));
const EditTopicPage = lazy(async () => ({
  default: (await import('./topic-form/EditTopicPage')).EditTopicPage,
}));
const PublishMessagePage = lazy(async () => ({
  default: (await import('./publish/PublishMessagePage')).PublishMessagePage,
}));
const SubscriptionListPage = lazy(async () => ({
  default: (await import('./subscriptions/SubscriptionListPage')).SubscriptionListPage,
}));
const SubscriptionDetailPage = lazy(async () => ({
  default: (await import('./subscriptions/SubscriptionDetailPage')).SubscriptionDetailPage,
}));
const CreateSubscriptionPage = lazy(async () => ({
  default: (await import('./subscription-form/CreateSubscriptionPage')).CreateSubscriptionPage,
}));
const EditSubscriptionPage = lazy(async () => ({
  default: (await import('./subscription-form/EditSubscriptionPage')).EditSubscriptionPage,
}));

const TOPICS_TITLE = 'Topics';
const SUBSCRIPTIONS_TITLE = 'Subscriptions';
const DASHBOARD_TITLE = 'Dashboard';
const PUSH_TITLE = 'Push notifications';
const TEXT_MESSAGING_TITLE = 'Text messaging (SMS)';
const TOPICS_BREADCRUMB: Breadcrumb = { text: TOPICS_TITLE, href: snsPaths.topics };
const SUBSCRIPTIONS_BREADCRUMB: Breadcrumb = {
  text: SUBSCRIPTIONS_TITLE,
  href: snsPaths.subscriptions,
};

const PUSH_BREADCRUMB: Breadcrumb = { text: PUSH_TITLE, href: snsPaths.platformApplications };
const TEXT_MESSAGING_BREADCRUMB: Breadcrumb = {
  text: TEXT_MESSAGING_TITLE,
  href: snsPaths.textMessaging,
};

function routeArn(params: RouteParams): string {
  return params.arn ?? '';
}

function topicName(params: RouteParams): string {
  return topicNameFromArn(routeArn(params));
}

function subscriptionId(params: RouteParams): string {
  return subscriptionIdFromArn(routeArn(params));
}

function applicationName(params: RouteParams): string {
  return platformApplicationName(routeArn(params));
}

function applicationBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    PUSH_BREADCRUMB,
    { text: applicationName(params), href: snsPaths.platformApplication(routeArn(params)) },
  ];
}

function topicBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [TOPICS_BREADCRUMB, { text: topicName(params), href: snsPaths.topic(routeArn(params)) }];
}

function subscriptionBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    SUBSCRIPTIONS_BREADCRUMB,
    { text: subscriptionId(params), href: snsPaths.subscription(routeArn(params)) },
  ];
}

export const snsService: ServiceDefinition = {
  id: 'sns',
  name: 'SNS',
  fullName: 'Amazon SNS',
  documentTitleName: 'Simple Notification Service',
  description: 'Managed message topics for Pub/Sub',
  category: 'Application Integration',
  icon: SERVICE_ICONS.sns,
  basePath: SNS_BASE_PATH,
  homePath: snsPaths.topics,
  navItems: [
    { type: 'divider' },
    { type: 'link', text: DASHBOARD_TITLE, href: snsPaths.dashboard },
    { type: 'link', text: TOPICS_TITLE, href: snsPaths.topics },
    { type: 'link', text: SUBSCRIPTIONS_TITLE, href: snsPaths.subscriptions },
    {
      type: 'section',
      text: 'Mobile',
      items: [
        { type: 'link', text: PUSH_TITLE, href: snsPaths.platformApplications },
        { type: 'link', text: TEXT_MESSAGING_TITLE, href: snsPaths.textMessaging },
      ],
    },
  ],
  routes: [
    {
      path: snsPaths.dashboard,
      component: SnsDashboardPage,
      pageTitle: () => DASHBOARD_TITLE,
      breadcrumbs: () => [{ text: DASHBOARD_TITLE, href: snsPaths.dashboard }],
    },
    {
      path: snsPaths.platformApplications,
      component: PlatformApplicationsPage,
      pageTitle: () => PUSH_TITLE,
      breadcrumbs: () => [PUSH_BREADCRUMB],
    },
    {
      path: snsPaths.createPlatformApplication,
      component: CreatePlatformApplicationPage,
      pageTitle: () => `Create platform application | ${PUSH_TITLE}`,
      breadcrumbs: () => [
        PUSH_BREADCRUMB,
        { text: 'Create platform application', href: snsPaths.createPlatformApplication },
      ],
      closesNavigation: true,
    },
    {
      path: snsPaths.platformApplicationPattern,
      component: PlatformApplicationPage,
      pageTitle: (params) => `${applicationName(params)} | ${PUSH_TITLE}`,
      breadcrumbs: applicationBreadcrumbs,
    },
    {
      path: snsPaths.editPlatformApplicationPattern,
      component: EditPlatformApplicationPage,
      pageTitle: (params) =>
        `Edit platform application | ${applicationName(params)} | ${PUSH_TITLE}`,
      breadcrumbs: (params) => [
        ...applicationBreadcrumbs(params),
        { text: 'Edit', href: snsPaths.editPlatformApplication(routeArn(params)) },
      ],
      closesNavigation: true,
    },
    {
      path: snsPaths.textMessaging,
      component: TextMessagingPage,
      pageTitle: () => TEXT_MESSAGING_TITLE,
      breadcrumbs: () => [TEXT_MESSAGING_BREADCRUMB],
    },
    {
      path: snsPaths.editSmsPreferences,
      component: EditSmsPreferencesPage,
      pageTitle: () => `Edit text messaging preferences | ${TEXT_MESSAGING_TITLE}`,
      breadcrumbs: () => [
        TEXT_MESSAGING_BREADCRUMB,
        { text: 'Edit', href: snsPaths.editSmsPreferences },
      ],
      closesNavigation: true,
    },
    {
      path: snsPaths.topics,
      component: TopicListPage,
      pageTitle: () => TOPICS_TITLE,
      breadcrumbs: () => [TOPICS_BREADCRUMB],
    },
    {
      path: snsPaths.createTopic,
      component: CreateTopicPage,
      pageTitle: () => `Create topic | ${TOPICS_TITLE}`,
      breadcrumbs: () => [TOPICS_BREADCRUMB, { text: 'Create topic', href: snsPaths.createTopic }],
      closesNavigation: true,
    },
    {
      path: snsPaths.topicPattern,
      component: TopicDetailPage,
      pageTitle: (params) => `${topicName(params)} | ${TOPICS_TITLE}`,
      breadcrumbs: topicBreadcrumbs,
    },
    {
      path: snsPaths.editTopicPattern,
      component: EditTopicPage,
      pageTitle: (params) => `Edit topic | ${topicName(params)} | ${TOPICS_TITLE}`,
      breadcrumbs: (params) => [
        ...topicBreadcrumbs(params),
        { text: 'Edit', href: snsPaths.editTopic(routeArn(params)) },
      ],
      closesNavigation: true,
    },
    {
      path: snsPaths.publishPattern,
      component: PublishMessagePage,
      pageTitle: (params) => `Publish message | ${topicName(params)} | ${TOPICS_TITLE}`,
      breadcrumbs: (params) => [
        ...topicBreadcrumbs(params),
        { text: 'Publish message', href: snsPaths.publish(routeArn(params)) },
      ],
      closesNavigation: true,
    },
    {
      path: snsPaths.subscriptions,
      component: SubscriptionListPage,
      pageTitle: () => SUBSCRIPTIONS_TITLE,
      breadcrumbs: () => [SUBSCRIPTIONS_BREADCRUMB],
    },
    {
      path: snsPaths.createSubscriptionPattern,
      component: CreateSubscriptionPage,
      pageTitle: () => `Create subscription | ${SUBSCRIPTIONS_TITLE}`,
      breadcrumbs: () => [
        SUBSCRIPTIONS_BREADCRUMB,
        { text: 'Create subscription', href: snsPaths.createSubscription() },
      ],
      closesNavigation: true,
    },
    {
      path: snsPaths.subscriptionPattern,
      component: SubscriptionDetailPage,
      pageTitle: (params) => `${subscriptionId(params)} | ${SUBSCRIPTIONS_TITLE}`,
      breadcrumbs: subscriptionBreadcrumbs,
    },
    {
      path: snsPaths.editSubscriptionPattern,
      component: EditSubscriptionPage,
      pageTitle: (params) =>
        `Edit subscription | ${subscriptionId(params)} | ${SUBSCRIPTIONS_TITLE}`,
      breadcrumbs: (params) => [
        ...subscriptionBreadcrumbs(params),
        { text: 'Edit', href: snsPaths.editSubscription(routeArn(params)) },
      ],
      closesNavigation: true,
    },
  ],
};
