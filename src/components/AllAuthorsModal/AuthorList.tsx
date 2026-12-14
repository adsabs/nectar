import { BoxProps, Box, Text } from '@chakra-ui/react';
import { ReactElement } from 'react';
import { AllAuthorsModal } from './AllAuthorsModal';
import { IDocsEntity } from '@/api/search/types';
import { usePreferredLayout } from '@/lib/usePreferredLayout';

export interface AuthorListProps extends BoxProps {
  author: IDocsEntity['author'];
  authorCount: IDocsEntity['author_count'];
  bibcode: IDocsEntity['bibcode'];
  maxAuthors: number;
}

/**
 * Displays a truncated author list with a modal to view all authors.
 */
export function AuthorList(props: AuthorListProps): ReactElement | null {
  const { author, authorCount, bibcode, maxAuthors, ...boxProps } = props;
  const { isCompactMode } = usePreferredLayout();

  if (authorCount === 0) {
    return null;
  }

  const showMoreLabel = authorCount > maxAuthors ? `and ${authorCount - maxAuthors} more` : 'show details';

  return isCompactMode ? (
    <Box
      display="grid"
      gridTemplateColumns="minmax(0, auto) auto auto"
      justifyContent="start"
      alignItems="baseline"
      gap={1}
      fontSize="sm"
      {...boxProps}
      minW={0}
    >
      <Text display="block" whiteSpace="nowrap" overflow="hidden" textOverflow="ellipsis">
        {author.slice(0, maxAuthors).join('; ')}
      </Text>
      <Text flexShrink={0}>;</Text>
      <Box flexShrink={0}>
        <AllAuthorsModal bibcode={bibcode} label={showMoreLabel} />
      </Box>
    </Box>
  ) : (
    <Box fontSize="sm" {...boxProps}>
      {author.slice(0, maxAuthors).join('; ')}
      {'; '}
      <AllAuthorsModal bibcode={bibcode} label={showMoreLabel} />
    </Box>
  );
}
