import {
  Box,
  Checkbox,
  CheckboxProps,
  CircularProgress,
  Fade,
  Flex,
  Stack,
  Text,
  Tooltip,
  useBreakpointValue,
  useTimeout,
} from '@chakra-ui/react';
import { AuthorList } from '@/components/AllAuthorsModal';
import { APP_DEFAULTS } from '@/config';
import { useAuthorsPerResult } from '@/lib/useAuthorsPerResult';
import { useIsClient } from '@/lib/useIsClient';
import { saveScrollPosition } from '@/lib/useScrollRestoration';
import { useStore } from '@/store';
import { MathJax } from 'better-react-mathjax';
import dynamic from 'next/dynamic';
import { ChangeEvent, ReactElement, useCallback, useEffect, useState } from 'react';
import shallow from 'zustand/shallow';
import { IAbstractPreviewProps } from './AbstractPreview';
import { ItemResourceDropdowns } from './ItemResourceDropdowns';

import { HideOnPrint } from '@/components/HideOnPrint';
import { SimpleLink } from '@/components/SimpleLink';
import { useColorModeColors } from '@/lib/useColorModeColors';

import { getFormattedNumericPubdate, unwrapStringValue } from '@/utils/common/formatters';
import { containsMath } from '@/utils/common/mathjax';
import { IDocsEntity } from '@/api/search/types';
import { keys, toPairs } from 'ramda';
import { track } from '@/lib/analytics';
import { usePreferredLayout } from '@/lib/usePreferredLayout';

const AbstractPreview = dynamic<IAbstractPreviewProps>(
  () =>
    import('./AbstractPreview').then((mod) => ({
      default: mod.AbstractPreview,
    })),
  { ssr: false },
);

const ROW_CONTAINMENT_SX = {
  contentVisibility: 'auto',
  containIntrinsicSize: 'auto 327px',
  '@media (min-width: 768px)': {
    containIntrinsicSize: 'auto 144px',
  },
  '@media print': {
    contentVisibility: 'visible',
  },
};

export interface IItemProps {
  doc: IDocsEntity;
  index: number;
  hideCheckbox: boolean;
  hideActions: boolean;
  set?: boolean;
  clear?: boolean;
  onSet?: (check: boolean) => void;
  useNormCite?: boolean;
  showHighlights?: boolean;
  isFetchingHighlights?: boolean;
  highlights?: Record<string, string[]>;
  extraInfo?: string;
  linkNewTab?: boolean;
  abstract?: string;
  isFetchingAbstract?: boolean;
  allowAbstracts?: boolean;
  containment?: boolean;
}

export const Item = (props: IItemProps): ReactElement => {
  const {
    doc,
    index,
    hideCheckbox = false,
    hideActions = false,
    useNormCite,
    showHighlights,
    isFetchingHighlights,
    highlights,
    linkNewTab = false,
    abstract,
    isFetchingAbstract,
    allowAbstracts = true,
    containment = true,
  } = props;
  const { bibcode, pubdate, title = ['Untitled'], author = [], author_count, pub } = doc;
  const encodedCanonicalID = bibcode ? encodeURIComponent(bibcode) : '';
  const titleHtml = unwrapStringValue(title);
  const formattedPubDate = getFormattedNumericPubdate(pubdate);
  const isClient = useIsClient();
  const maxAuthors = useAuthorsPerResult();
  const truncatedPub =
    pub?.length > APP_DEFAULTS.RESULT_ITEM_PUB_CUTOFF ? pub.slice(0, APP_DEFAULTS.RESULT_ITEM_PUB_CUTOFF) + '...' : pub;

  // memoize the isSelected callback on bibcode
  const isChecked = useStore(useCallback((state) => state.isDocSelected(bibcode), [bibcode]));

  const colors = useColorModeColors();

  const isMobile = useBreakpointValue({ base: true, md: false });

  const { isCompactMode } = usePreferredLayout();

  const handleAbstractClick = () => {
    saveScrollPosition();
    track('result_click', { rank: index, bibcode });
  };

  const cite = useNormCite ? (
    typeof doc.citation_count_norm === 'number' && doc.citation_count_norm > 0 ? (
      <SimpleLink
        href={{ pathname: `/abs/${encodedCanonicalID}/citations`, search: 'p=1' }}
        newTab={linkNewTab}
        onClick={saveScrollPosition}
      >
        <Text>cited(n): {doc.citation_count_norm.toFixed(2)}</Text>
      </SimpleLink>
    ) : null
  ) : typeof doc.citation_count === 'number' && doc.citation_count > 0 ? (
    <SimpleLink
      href={{ pathname: `/abs/${encodedCanonicalID}/citations`, search: 'p=1' }}
      newTab={linkNewTab}
      onClick={saveScrollPosition}
    >
      cited: {doc.citation_count}
    </SimpleLink>
  ) : null;

  // credited
  const credited =
    Array.isArray(doc.credit) && doc.credit.length > 0 ? (
      <SimpleLink
        href={{ pathname: `/abs/${encodedCanonicalID}/credits`, search: 'p=1' }}
        newTab={linkNewTab}
        onClick={saveScrollPosition}
      >
        credited: {doc.credit.length}
      </SimpleLink>
    ) : null;

  const divider = useBreakpointValue({ base: undefined, md: <Text px="2">·</Text> });

  return (
    <Flex
      direction="row"
      as="article"
      border="1px"
      borderColor={colors.border}
      mb={1}
      borderRadius="md"
      id={bibcode}
      sx={containment ? ROW_CONTAINMENT_SX : undefined}
      data-testid="result-item"
    >
      <Flex
        as={HideOnPrint}
        direction="row"
        backgroundColor={isChecked ? colors.panelHighlight : colors.panel}
        justifyContent="center"
        alignItems="center"
        mr="2"
        px="2"
        borderLeftRadius="md"
        w="64px"
      >
        <Text
          color={isChecked ? colors.background : 'initial'}
          display={{ base: 'none', md: 'initial' }}
          mr={1}
          data-testid="results-index"
        >
          {index.toLocaleString()}
        </Text>
        {hideCheckbox ? null : <ItemCheckbox index={index} bibcode={bibcode} label={title} isChecked={isChecked} />}
      </Flex>
      <Stack direction="column" width="full" spacing={0} mx={3} mt={2}>
        <Flex
          direction={isMobile ? 'column' : 'row'}
          justifyContent={isMobile ? 'flex-start' : 'space-between'}
          minH={isCompactMode ? undefined : '40px'}
        >
          <Tooltip label={titleHtml} aria-label="title tooltip" placement="bottom" isDisabled={!isCompactMode}>
            <SimpleLink
              href={`/abs/${encodedCanonicalID}/abstract`}
              fontWeight="semibold"
              className="article-title"
              data-testid="result-title"
              onClick={handleAbstractClick}
            >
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
          <Flex alignItems="start" ml={isMobile ? 0 : 1} order={isMobile ? -1 : 0} my={isMobile ? 2 : 0}>
            {!isClient || hideActions ? null : <ItemResourceDropdowns doc={doc} rank={index} />}
          </Flex>
        </Flex>
        <Flex direction="column" width="100%">
          {author_count > 0 && (
            <AuthorList author={author} authorCount={author_count} bibcode={doc.bibcode} maxAuthors={maxAuthors} />
          )}
          <Stack direction="row" fontSize="xs" mt={0.5} gap={{ base: 0.5, md: 0 }} flexWrap="wrap" divider={divider}>
            <Text>{formattedPubDate}</Text>
            <Tooltip
              label={pub}
              aria-label="publication tooltip"
              placement="top"
              isDisabled={!pub || pub.length <= APP_DEFAULTS.RESULT_ITEM_PUB_CUTOFF}
            >
              <Text>{truncatedPub}</Text>
            </Tooltip>
            {!!credited && <>{credited}</>}
            {cite}
            {isCompactMode && (
              <Stack
                direction="row"
                fontSize="xs"
                mt={0.5}
                gap={{ base: 0.5, md: 0 }}
                flexWrap="wrap"
                divider={divider}
              >
                {doc.volume && <Text>Volume: {doc.volume}</Text>}
                {doc.page && <Text>Page/ID: {doc.page}</Text>}
              </Stack>
            )}
          </Stack>
          {!isCompactMode && (
            <Stack direction="row" fontSize="xs" mt={0.5} gap={{ base: 0.5, md: 0 }} flexWrap="wrap" divider={divider}>
              {doc.volume && <Text>Volume: {doc.volume}</Text>}
              {doc.page && <Text>Page/ID: {doc.page}</Text>}
            </Stack>
          )}
          {showHighlights && <Highlights highlights={highlights} isFetchingHighlights={isFetchingHighlights} />}
          <AbstractPreview
            bibcode={bibcode}
            abstract={abstract}
            isFetchingAbstract={isFetchingAbstract}
            allowAbstracts={allowAbstracts}
          />
        </Flex>
      </Stack>
    </Flex>
  );
};

/**
 * Highlights view
 */
const Highlights = ({
  highlights,
  isFetchingHighlights,
}: Pick<IItemProps, 'highlights' | 'isFetchingHighlights'>): ReactElement => {
  const [showIndicator, setShowIndicator] = useState(false);

  // hide indicator for a period of time, in case the server respond quickly
  useTimeout(() => {
    if (isFetchingHighlights) {
      setShowIndicator(true);
    }
  }, 1000);

  // reset indicator state
  useEffect(() => {
    if (highlights) {
      setShowIndicator(false);
    }
  }, [highlights]);

  return (
    <Box as="section" aria-label="highlights" fontStyle="italics" my={2} data-testid="highlights-section">
      {isFetchingHighlights || !highlights ? (
        showIndicator && <CircularProgress mt={5} isIndeterminate size="20px" />
      ) : (
        <Fade in={!!highlights}>
          {keys(highlights).length > 0 ? (
            toPairs(highlights).map(([key, hls]) => (
              <>
                <Text fontSize="sm" fontWeight="semibold">
                  {key.toLocaleUpperCase()}
                </Text>
                {hls.map((hl) => (
                  <Text
                    ml={2}
                    my={1}
                    sx={{
                      // Apply a style to the <em> tag, which is included in the highlight string
                      '& em': {
                        backgroundColor: 'blue.100',
                        color: 'gray.800',
                        padding: 'var(--chakra-space-1)',
                        fontWeight: 'bold',
                      },
                    }}
                    key={hl}
                    dangerouslySetInnerHTML={{ __html: hl }}
                  ></Text>
                ))}
              </>
            ))
          ) : (
            <Text>No Highlights</Text>
          )}
        </Fade>
      )}
    </Box>
  );
};

interface IItemCheckboxProps extends CheckboxProps {
  index: number;
  bibcode: string;
  label: string[];
  isChecked: boolean;
}

const ItemCheckbox = (props: IItemCheckboxProps) => {
  const { index, bibcode, label, isChecked, ...checkboxProps } = props;

  const [selectDoc, unSelectDoc] = useStore((state) => [state.selectDoc, state.unSelectDoc], shallow);

  // on select, update the local state and appState
  const handleSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const checked = e.target.checked;
    checked ? selectDoc(bibcode) : unSelectDoc(bibcode);
  };

  return (
    <Checkbox
      name={`result-checkbox-${index}`}
      id={`result-checkbox-${index}`}
      onChange={handleSelect}
      isChecked={isChecked}
      aria-label={`${isChecked ? 'De-select' : 'Select'} item ${label[0]}`}
      size="md"
      data-testid="results-checkbox"
      {...checkboxProps}
    />
  );
};
