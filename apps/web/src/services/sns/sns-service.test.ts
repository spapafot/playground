import { describe, expect, it } from 'vitest';

import { findActiveRoute } from '../../shell/active-route';
import { snsPaths } from './sns-paths';
import { subscriptionArnFor, topicArnFor } from './sns-test-data';

const TOPIC_ARN = topicArnFor('orders');
const SUBSCRIPTION_ARN = subscriptionArnFor('orders', '5d24d5c4-0250-4ecf-8f92-0f9b06a33ef9');

/** Resolves the route the way the shell does, from the raw, still encoded pathname. */
function findRoute(pathname: string) {
  const activeRoute = findActiveRoute(pathname);
  if (activeRoute?.service.id !== 'sns') {
    throw new Error(`No SNS route for ${pathname}`);
  }
  return activeRoute;
}

describe('snsService routes', () => {
  it('should name the topic in the title and breadcrumbs of an encoded topic path', () => {
    // Arrange
    const { route, params } = findRoute(snsPaths.publish(TOPIC_ARN));

    // Act
    const title = route.pageTitle(params, new URLSearchParams());
    const breadcrumbs = route.breadcrumbs(params, new URLSearchParams());

    // Assert
    expect(title).toBe('Publish message | orders | Topics');
    expect(breadcrumbs).toEqual([
      { text: 'Topics', href: snsPaths.topics },
      { text: 'orders', href: snsPaths.topic(TOPIC_ARN) },
      { text: 'Publish message', href: snsPaths.publish(TOPIC_ARN) },
    ]);
  });

  it('should name the subscription by its ID on an encoded subscription path', () => {
    const { route, params } = findRoute(snsPaths.subscription(SUBSCRIPTION_ARN));

    const breadcrumbs = route.breadcrumbs(params, new URLSearchParams());

    expect(breadcrumbs).toEqual([
      { text: 'Subscriptions', href: snsPaths.subscriptions },
      {
        text: '5d24d5c4-0250-4ecf-8f92-0f9b06a33ef9',
        href: snsPaths.subscription(SUBSCRIPTION_ARN),
      },
    ]);
  });

  it('should match the create pages before the ARN pages', () => {
    expect(findRoute(snsPaths.createTopic).route.pageTitle({}, new URLSearchParams())).toBe(
      'Create topic | Topics',
    );
    expect(
      findRoute(snsPaths.createSubscriptionPattern).route.pageTitle({}, new URLSearchParams()),
    ).toBe('Create subscription | Subscriptions');
  });
});
