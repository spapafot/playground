import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import type { UserPoolDetail } from '../cognito-types';
import { PoolContent } from '../pools/PoolContent';

interface PoolSecurityPageLayoutProps {
  title: string;
  children: (pool: UserPoolDetail) => ReactNode;
}

/** The header and the loading states that the pages of the Security section share. */
export function PoolSecurityPageLayout({ title, children }: PoolSecurityPageLayoutProps) {
  const { poolId = '' } = useParams();
  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic={title} />}>
          {title}
        </Header>
      }
    >
      <PoolContent poolId={poolId}>{children}</PoolContent>
    </ContentLayout>
  );
}
