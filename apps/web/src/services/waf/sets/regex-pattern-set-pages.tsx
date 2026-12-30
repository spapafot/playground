import { CreateSetPage } from './CreateSetPage';
import { EditSetPage } from './EditSetPage';
import { REGEX_PATTERN_SET_KIND } from './set-kinds';
import { SetPage } from './SetPage';
import { SetsPage } from './SetsPage';

export const RegexPatternSetsPage = () => <SetsPage kind={REGEX_PATTERN_SET_KIND} />;
export const CreateRegexPatternSetPage = () => <CreateSetPage kind={REGEX_PATTERN_SET_KIND} />;
export const RegexPatternSetPage = () => <SetPage kind={REGEX_PATTERN_SET_KIND} />;
export const EditRegexPatternSetPage = () => <EditSetPage kind={REGEX_PATTERN_SET_KIND} />;
