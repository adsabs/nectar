import { Tag, TagLabel } from '@chakra-ui/react';
import { ReactElement } from 'react';
import { SearchMode, SEARCH_MODE_OPTIONS } from '@/utils/common/search-mode-constants';

export interface ICompatModeBadgeProps {
  isCompatMode: boolean;
}

const compatModeLabel = SEARCH_MODE_OPTIONS.find((option) => option.mode === SearchMode.ADS_COMPAT)?.label ?? '';

export const CompatModeBadge = ({ isCompatMode }: ICompatModeBadgeProps): ReactElement | null => {
  if (!isCompatMode) {
    return null;
  }

  return (
    <Tag data-testid="compat-mode-badge" colorScheme="orange" size="sm">
      <TagLabel>{compatModeLabel}</TagLabel>
    </Tag>
  );
};
