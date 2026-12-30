import { CreateSetPage } from './CreateSetPage';
import { EditSetPage } from './EditSetPage';
import { IP_SET_KIND } from './set-kinds';
import { SetPage } from './SetPage';
import { SetsPage } from './SetsPage';

export const IpSetsPage = () => <SetsPage kind={IP_SET_KIND} />;
export const CreateIpSetPage = () => <CreateSetPage kind={IP_SET_KIND} />;
export const IpSetPage = () => <SetPage kind={IP_SET_KIND} />;
export const EditIpSetPage = () => <EditSetPage kind={IP_SET_KIND} />;
