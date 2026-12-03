import { Box, Text, TextProps } from '@chakra-ui/react';
import { ReactElement } from 'react';
import { SearchMode, SEARCH_MODE_OPTIONS } from '@/utils/common/search-mode-constants';

export interface ICompatModeBadgeProps extends TextProps {
  isCompatMode: boolean;
}

const compatModeLabel = SEARCH_MODE_OPTIONS.find((option) => option.mode === SearchMode.ADS_COMPAT)?.label ?? '';

export const CompatModeBadge = ({ isCompatMode, ...textProps }: ICompatModeBadgeProps): ReactElement | null => {
  if (!isCompatMode) {
    return null;
  }

  return (
    <Text data-testid="compat-mode-badge" fontSize="xs" color="gray.600" fontWeight="medium" {...textProps}>
      <Box
        as="span"
        display="inline-block"
        boxSize="7px"
        borderRadius="full"
        bg="orange.400"
        mr={2}
        verticalAlign="middle"
      />
      {compatModeLabel}
    </Text>
  );
};
