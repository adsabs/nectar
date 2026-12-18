import { useGetSearchFacetJSON } from '@/api/search/search';
import { bibgroupDetails } from '@/components/Explorer/data/bibgroup_data';
import { databases, explorerCollections } from '@/components/Explorer/data/data';
import { dataDetails } from '@/components/Explorer/data/data_data';
import { doctypeDetails } from '@/components/Explorer/data/doctype_data';
import { allRecordsQuery, searchFacetDefaultParams } from '@/components/Explorer/helpers';
import { ExplorerCollectionID, IExplorerCollection, isExplorerCollection } from '@/components/Explorer/types';
import { CustomInfoMessage } from '@/components/Feedbacks';
import { parseTitleFromKey } from '@/components/SearchFacet/helpers';
import { getSearchFacetParams } from '@/components/SearchFacet/useGetFacetData';
import { SimpleLink } from '@/components/SimpleLink';
import { BRAND_NAME_FULL } from '@/config';
import { useColorModeColors } from '@/lib/useColorModeColors';
import { kFormatNumber } from '@/utils/common/formatters';
import { parseAPIError } from '@/utils/common/parseAPIError';
import { ArrowBackIcon, CloseIcon } from '@chakra-ui/icons';
import {
  CardBody,
  Flex,
  Heading,
  Text,
  Card,
  Container,
  Skeleton,
  Box,
  Center,
  Input,
  InputGroup,
  InputRightElement,
  IconButton,
  SimpleGrid,
} from '@chakra-ui/react';
import { GetServerSideProps, NextPage } from 'next';
import Head from 'next/head';

import { useRouter } from 'next/router';
import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import { useDebounce } from '@/lib/useDebounce';
import { ControlledPaginationControls } from '@/components/Pagination/ControlledPaginationControls';
import { NumPerPageType } from '@/types';
import { composeNextGSSP } from '@/ssr-utils';
import { RadioCard } from '@/components/Explorer/RadioCard';

interface ICollectionPageProps {
  collection: Exclude<ExplorerCollectionID, 'database'>;
}

const databaseFacetIds = ['astronomy', 'physics', 'earthscience', 'general'];

const databaseFacets = databaseFacetIds.map((id) => databases[id]);

const CollectionPage: NextPage<ICollectionPageProps> = ({ collection }) => {
  const router = useRouter();

  const colors = useColorModeColors();

  const [pageIndex, setPageIndex] = useState(0);

  const [pageSize, setPageSize] = useState<number>(25);

  const [searchTerm, setSearchTerm] = useState<string>('');

  const [selectedDatabase, setSelectedDatabase] = useState<string>(null);

  const [selectedSecondaryDatabase, setSelectedSecondaryDatabase] = useState<string>(null);

  const debouncedSearchTerm = useDebounce(searchTerm, 300);

  const searchParams = useMemo(() => {
    const { facetSearchParams } = explorerCollections[collection];
    return {
      ...allRecordsQuery,
      ...(selectedDatabase !== null && {
        q: `collection: ${selectedDatabase}`,
      }),
      ...(selectedSecondaryDatabase !== null && {
        q: `collection: ${selectedSecondaryDatabase}`,
      }),
      filter: [] as string[],
      field: facetSearchParams.field,
      ['json.facet']: getSearchFacetParams({ ...searchFacetDefaultParams, ...facetSearchParams }),
    };
  }, [collection, selectedDatabase, selectedSecondaryDatabase]);

  // fetch collection (facet) data
  const { data, isError, isLoading, error } = useGetSearchFacetJSON(searchParams);

  const getFacetValue = (val: string) => {
    const regex = /^[01]\/(.*)/;
    return regex.test(val) ? parseTitleFromKey(val) : val;
  };

  // clean up collection data
  const collectionData = useMemo(() => {
    return (
      (collection === 'doctype'
        ? data?.doctype_facet_hier.buckets.filter(
            (t) => !explorerCollections.doctype.ignoreFacetKeys.includes(t.val as string),
          )
        : collection === 'bibgroup'
        ? data?.bibgroup_facet.buckets.filter((t) => Object.hasOwn(bibgroupDetails, t.val as string))
        : data?.data_facet.buckets.filter((t) => explorerCollections.data.filterFacetKeys.includes(t.val as string))) ??
      []
    );
  }, [data, collection]);

  const facetDetails = useMemo(() => {
    return collection === 'doctype' ? doctypeDetails : collection === 'bibgroup' ? bibgroupDetails : dataDetails;
  }, [collection]);

  const filteredData = useMemo(() => {
    if (!debouncedSearchTerm) {
      return collectionData;
    }
    return collectionData.filter((d) => {
      const facetKey = getFacetValue(d.val as string).toLowerCase();
      const search = debouncedSearchTerm.toLowerCase();
      const title = facetDetails[d.val as string]?.title?.toLowerCase();
      const desc = facetDetails[d.val as string]?.desc?.toLowerCase();
      return facetKey.includes(search) || title?.includes(search) || desc?.includes(search);
    });
  }, [collectionData, debouncedSearchTerm, facetDetails]);

  const pageData = useMemo(() => {
    const start = pageIndex * pageSize;
    return filteredData.slice(start, start + pageSize);
  }, [filteredData, pageIndex, pageSize]);

  useEffect(() => {
    setPageIndex(0);
  }, [debouncedSearchTerm, selectedDatabase, selectedSecondaryDatabase]);

  const onChangePageIndex = (newPageIndex: number) => {
    setPageIndex(newPageIndex);
  };

  const onChangePageSize = (newPageSize: number) => {
    setPageSize(newPageSize);
    setPageIndex(0); // Reset to first page when page size changes
  };

  const handleSearchChange = (e: ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
  };

  const handleSelectFacet = (collection: IExplorerCollection['id'], facet: string) => {
    const database = selectedSecondaryDatabase
      ? [selectedDatabase, selectedSecondaryDatabase]
      : selectedDatabase
      ? [selectedDatabase]
      : null;
    router.push({
      pathname: '/browse',
      query: database ? { collection: collection, facet: facet, database } : { collection: collection, facet: facet },
    });
  };

  const handleSelectDatabase = (value: string) => {
    if (selectedDatabase === value) {
      setSelectedDatabase(null);
    } else {
      setSelectedDatabase(value);
    }
  };

  const handleSelectSecondaryDatabase = (value: string) => {
    if (selectedSecondaryDatabase === value) {
      setSelectedSecondaryDatabase(null);
    } else {
      setSelectedSecondaryDatabase(value);
    }
  };

  // clear secondry database selection when primary database changes
  useEffect(() => {
    setSelectedSecondaryDatabase(null);
  }, [selectedDatabase]);

  return (
    <Container maxW="container.xl" my={4} minH="container.sm">
      <Head>
        <title>{`${BRAND_NAME_FULL} - Explorer - ${explorerCollections[collection].label}`}</title>
      </Head>
      <Flex direction="column" gap={6}>
        <SimpleLink href="/browse">
          <ArrowBackIcon boxSize={5} mr={2} />
          Back to Explore
        </SimpleLink>
        <Heading as="h2">{explorerCollections[collection].label}</Heading>
        <InputGroup>
          <Input
            placeholder={`Search within ${explorerCollections[collection].label}`}
            value={searchTerm}
            onChange={handleSearchChange}
            autoFocus
          />
          <InputRightElement>
            <IconButton
              aria-label="clear search"
              icon={<CloseIcon />}
              size="sm"
              onClick={() => setSearchTerm('')}
              visibility={searchTerm ? 'visible' : 'hidden'}
              variant="ghost"
            />
          </InputRightElement>
        </InputGroup>
        <Heading as="h3" size="md">
          Limit to Collection:
        </Heading>
        <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} spacing={{ base: 2, md: 3 }}>
          {Object.values(databaseFacets).map((db) => (
            <RadioCard
              key={db.id}
              facet={db}
              onSelect={handleSelectDatabase}
              selected={selectedDatabase === db.facetKey}
              useBackgroundImage
            />
          ))}
        </SimpleGrid>
        {selectedDatabase && databases[selectedDatabase]?.subset.length > 0 && (
          <Flex flexWrap="wrap" gap={4} alignItems="center">
            <Text fontSize="md" fontWeight="medium">
              {`${databases[selectedDatabase].label} > `}
            </Text>
            {databases[selectedDatabase].subset.map((subdb) => (
              <RadioCard
                key={databases[subdb].id}
                facet={databases[subdb]}
                onSelect={handleSelectSecondaryDatabase}
                selected={selectedSecondaryDatabase === databases[subdb].facetKey}
                useBackgroundImage={false}
                size="md"
              />
            ))}
          </Flex>
        )}
        <Flex as="section" gap={4} width="full" flexWrap="wrap" mt={6}>
          {isLoading ? (
            <LoadingSkeleton />
          ) : isError ? (
            <Center>
              <CustomInfoMessage
                status="error"
                alertTitle="An error has occurred"
                description={parseAPIError(error) ?? 'An error occurred'}
                width="full"
              />
            </Center>
          ) : (
            <>
              {pageData.map((facetKey) => (
                <Card
                  key={`recordType-${facetKey.val}`}
                  minW={280}
                  minH={100}
                  flex={1}
                  cursor="pointer"
                  transition="all 0.3s ease-in-out"
                  position="relative"
                  overflow="hidden"
                  _before={{
                    content: '""',
                    position: 'absolute',
                    inset: 0,
                    transition: 'opacity 0.2s ease-in-out',
                  }}
                  _hover={{
                    transform: 'scale(1.05)',
                    zIndex: 1,
                    boxShadow: 'xl',
                  }}
                  tabIndex={0}
                  onClick={() => handleSelectFacet(collection, facetKey.val as string)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectFacet(collection, facetKey.val as string);
                    }
                  }}
                >
                  <CardBody display="flex" position="relative" zIndex={1}>
                    <Flex w="100%" alignItems="center">
                      <Box
                        as={facetDetails[facetKey.val as string]?.icon}
                        boxSize={12}
                        mr={4}
                        flexShrink={0}
                        aria-hidden
                      />
                      <Flex direction="column">
                        <Text fontSize="lg" fontWeight="bold">
                          {getFacetValue(facetKey.val as string)}
                        </Text>
                        {facetDetails[facetKey.val as string]?.title && (
                          <Text fontSize="sm" color={colors.lightText}>
                            {facetDetails[facetKey.val as string].title}
                          </Text>
                        )}
                        {!isError && !isLoading && (
                          <Text fontSize="sm">{kFormatNumber(facetKey.count || 0)} records</Text>
                        )}
                      </Flex>
                    </Flex>
                  </CardBody>
                </Card>
              ))}
            </>
          )}
        </Flex>
        <ControlledPaginationControls
          entries={filteredData.length}
          pageIndex={pageIndex}
          pageSize={pageSize as NumPerPageType}
          onChangePageSize={onChangePageSize}
          onChangePageIndex={onChangePageIndex}
          py={4}
        />
      </Flex>
    </Container>
  );
};

const LoadingSkeleton = () => (
  <>
    {[...Array(24)].map((_, index) => (
      <Skeleton key={`skeleton-${index}`} minW={280} minH={100} flex={1} />
    ))}
  </>
);

export default CollectionPage;

export const getServerSideProps: GetServerSideProps = composeNextGSSP(async (ctx) => {
  const collection = Array.isArray(ctx.params?.collection) ? ctx.params.collection[0] : ctx.params?.collection;

  if (!isExplorerCollection(collection)) {
    return { props: {}, notFound: true };
  }

  if (collection === 'database') {
    return { props: {}, redirect: { destination: '/browse', permanent: false } };
  }

  return { props: { collection } };
});
