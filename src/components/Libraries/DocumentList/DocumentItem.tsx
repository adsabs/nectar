import {
  Checkbox,
  CheckboxProps,
  Flex,
  Grid,
  GridItem,
  HStack,
  IconButton,
  Stack,
  Text,
  Tooltip,
  useDisclosure,
} from '@chakra-ui/react';
import { AuthorList } from '@/components/AllAuthorsModal';
import { ItemResourceDropdowns } from '@/components/ResultList/Item';
import { useAuthorsPerResult } from '@/lib/useAuthorsPerResult';
import { useIsClient } from '@/lib/useIsClient';
import { MathJax } from 'better-react-mathjax';
import { ChangeEvent, ReactElement } from 'react';
import { ItemAnnotation } from './ItemAnnotation';

import { PencilSquareIcon } from '@heroicons/react/24/outline';
import { SimpleLink } from '@/components/SimpleLink/SimpleLink';
import { useColorModeColors } from '@/lib/useColorModeColors';

import { getFormattedNumericPubdate, unwrapStringValue } from '@/utils/common/formatters';
import { noop } from '@/utils/common/noop';
import { IDocsEntity } from '@/api/search/types';
import { LibraryIdentifier } from '@/api/biblib/types';
import { ChevronDownIcon } from '@chakra-ui/icons';
import { usePreferredLayout } from '@/lib/usePreferredLayout';
import { containsMath } from '@/utils/common/mathjax';

export interface IItemProps {
  doc: IDocsEntity;
  library: LibraryIdentifier;
  canEdit: boolean;
  showNote: boolean;
  note?: string;
  onNoteUpdate: () => void;
  index: number;
  hideCheckbox: boolean;
  isChecked?: boolean;
  onSet?: (check: boolean) => void;
  useNormCite?: boolean;
  linkNewTab?: boolean;
  hideResources?: boolean;
}

export const DocumentItem = (props: IItemProps): ReactElement => {
  const {
    doc,
    library,
    canEdit,
    showNote,
    note = '',
    onNoteUpdate,
    index,
    hideCheckbox,
    isChecked = false,
    onSet = noop,
    useNormCite,
    hideResources = true,
  } = props;
  const { bibcode, pubdate, title = ['Untitled'], author = [], author_count, pub } = doc;
  const encodedCanonicalID = bibcode ? encodeURIComponent(bibcode) : '';
  const titleHtml = unwrapStringValue(title);
  const formattedPubDate = getFormattedNumericPubdate(pubdate);
  const isClient = useIsClient();
  const maxAuthors = useAuthorsPerResult();
  const colors = useColorModeColors();

  // annotation / abstract
  const { isOpen, onClose, onOpen, onToggle } = useDisclosure();

  const { isCompactMode } = usePreferredLayout();

  // citations
  const cite = useNormCite ? (
    typeof doc.citation_count_norm === 'number' && doc.citation_count_norm > 0 ? (
      <SimpleLink
        href={{
          pathname: `/abs/${encodedCanonicalID}/citations`,
          search: 'p=1',
        }}
      >
        <Text>cited(n): {doc.citation_count_norm.toFixed(2)}</Text>
      </SimpleLink>
    ) : null
  ) : typeof doc.citation_count === 'number' && doc.citation_count > 0 ? (
    <SimpleLink
      href={{
        pathname: `/abs/${encodedCanonicalID}/citations`,
        search: 'p=1',
      }}
    >
      cited: {doc.citation_count}
    </SimpleLink>
  ) : null;

  return (
    <Flex direction="row" as="article" border="1px" borderColor={colors.border} mb={1} borderRadius="md">
      <Flex
        direction="row"
        backgroundColor={isChecked ? colors.panelHighlight : colors.panel}
        justifyContent="center"
        alignItems="center"
        mr="2"
        px="2"
        borderLeftRadius="md"
        className="print-hidden"
      >
        <Text color={isChecked ? 'white' : 'initial'} display={{ base: 'none', md: 'initial' }} mr={1}>
          {index.toLocaleString()}
        </Text>
        {!hideCheckbox && <ItemCheckbox index={index} label={title} isChecked={isChecked} onSet={onSet} />}
      </Flex>
      <Stack direction="column" width="full" spacing={0} mx={3} mt={2}>
        <Flex justifyContent="space-between">
          <Tooltip label={titleHtml} aria-label="title tooltip" placement="bottom" isDisabled={!isCompactMode}>
            <SimpleLink href={`/abs/${encodedCanonicalID}/abstract`} fontWeight="semibold">
              {containsMath(titleHtml) ? (
                <Text
                  as={MathJax}
                  dangerouslySetInnerHTML={{ __html: titleHtml }}
                  noOfLines={isCompactMode ? 1 : undefined}
                />
              ) : (
                <Text dangerouslySetInnerHTML={{ __html: titleHtml }} noOfLines={isCompactMode ? 1 : undefined} />
              )}
            </SimpleLink>
          </Tooltip>
          {!isClient || hideResources ? null : (
            <Flex alignItems="start" ml={1}>
              <ItemResourceDropdowns doc={doc} />
              <Tooltip label={isOpen ? 'Hide annotation' : 'Show annotation'}>
                <IconButton
                  aria-label={isOpen ? 'Hide annotation' : 'Show annotation'}
                  aria-expanded={isOpen}
                  icon={
                    <HStack spacing="1px" align="center" mx="6px" my="2px">
                      <PencilSquareIcon width="20px" height="20px" />
                      <ChevronDownIcon
                        boxSize="14px"
                        transform={isOpen ? 'rotate(180deg)' : 'rotate(0deg)'}
                        transition="transform 0.2s ease"
                      />
                    </HStack>
                  }
                  variant="link"
                  size="sm"
                  onClick={onToggle}
                />
              </Tooltip>
            </Flex>
          )}
        </Flex>
        <Flex direction="column" width="100%">
          {author_count > 0 && (
            <AuthorList author={author} authorCount={author_count} bibcode={doc.bibcode} maxAuthors={maxAuthors} />
          )}
          <Grid
            templateRows={{ base: 'repeat(3, 1fr)', md: 'repeat(1, 1fr)' }}
            templateColumns={{ base: '1fr', md: '7ch minmax(0, 1fr) 16ch 13ch 16ch' }}
            fontSize="xs"
            mt={0.5}
          >
            <GridItem>
              <Text>{formattedPubDate}</Text>
            </GridItem>
            <GridItem noOfLines={1}>
              <Tooltip label={pub} aria-label="publication tooltip" placement="top">
                <Text>{pub}</Text>
              </Tooltip>
            </GridItem>
            <GridItem>{cite}</GridItem>
            <GridItem>{doc.volume && <Text>Volume: {doc.volume}</Text>}</GridItem>
            <GridItem>{doc.page && <Text>Page/ID: {doc.page}</Text>}</GridItem>
          </Grid>
          <ItemAnnotation
            library={library}
            bibcode={bibcode}
            note={note}
            onUpdate={onNoteUpdate}
            showNote={showNote}
            canEdit={canEdit}
            open={isOpen}
            onOpen={onOpen}
            onClose={onClose}
          />
        </Flex>
      </Stack>
    </Flex>
  );
};

interface IItemCheckboxProps extends CheckboxProps {
  index: number;
  label: string[];
  isChecked: boolean;
  onSet: (checked: boolean) => void;
}

const ItemCheckbox = (props: IItemCheckboxProps) => {
  const { index, label, isChecked, onSet, ...checkboxProps } = props;

  // on select, update the local state and appState
  const handleSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const checked = e.target.checked;
    onSet(checked);
  };

  return (
    <Checkbox
      name={`libdoc-checkbox-${index}`}
      id={`libdoc-checkbox-${index}`}
      onChange={handleSelect}
      isChecked={isChecked}
      aria-label={`${isChecked ? 'De-select' : 'Select'} item ${label[0]}`}
      size="md"
      {...checkboxProps}
      data-testid="document-checkbox"
    />
  );
};
