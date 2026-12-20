import { SimpleLink } from '@/components/SimpleLink';
import { Box, Flex, Heading, HStack, Text } from '@chakra-ui/react';
import { databases, explorerCollections } from './data/data';
import { useGetSearchFacetJSON } from '@/api/search/search';
import { getSearchFacetParams } from '../SearchFacet/useGetFacetData';
import { allRecordsQuery, makeDataGroupSearchLink, makeJournalSearchLink, searchFacetDefaultParams } from './helpers';
import { kFormatNumber } from '@/utils/common/formatters';
import { IADSApiSearchParams } from '@/api/search/types';
import { useEffect, useMemo, useState } from 'react';
import { FeaturedPapers } from './FeaturedPapers';
import { FacetFieldTable } from './FacetFieldTable';
import { applyFiltersToQuery, parseTitleFromKey } from '../SearchFacet/helpers';
import { RadioCard } from './RadioCard';
import { IExplorerCollection } from './types';
import { OverTimeChart } from './OverTimeChart';
import { doctypeDetails, doctypeSearchParamsMap } from './data/doctype_data';
import { dataDetails } from './data/data_data';
import { bibgroupDetails } from './data/bibgroup_data';

const databaseFacetIds = ['astronomy', 'physics', 'earthscience', 'general'];

export const FacetItem = ({
  cid,
  facetKey,
  database,
}: {
  cid: IExplorerCollection['id'];
  facetKey: string;
  database?: string[];
}) => {
  const collection = explorerCollections[cid];

  const regex = /^[01]\/(.*)/;

  const databaseFacets = databaseFacetIds.map((id) => databases[id]);

  const facet = regex.test(facetKey) ? parseTitleFromKey(facetKey) : facetKey;

  const [primaryDatabase, setPrimaryDatabase] = useState<keyof typeof databases | null>(
    database && database.length > 0 && databaseFacetIds.includes(database[0]) ? database[0] : null,
  );

  const [secondaryDatabase, setSecondaryDatabase] = useState<keyof typeof databases | null>(
    database &&
      database.length > 1 &&
      databaseFacetIds.includes(database[0]) && // valid primary database
      databases[database[0]].subset.includes(database[1]) // valid secondary database
      ? database[1]
      : null,
  );

  const selectedDatabase = secondaryDatabase ? secondaryDatabase : primaryDatabase;

  const facetDetails = useMemo(() => {
    return collection.id === 'doctype'
      ? doctypeDetails
      : collection.id === 'bibgroup'
      ? bibgroupDetails
      : collection.id === 'data'
      ? dataDetails
      : {};
  }, [collection]);

  // Use facet search to get record counts
  const { data: countData } = useGetSearchFacetJSON({
    ...allRecordsQuery,
    filter: [],
    field: explorerCollections[cid].facetSearchParams.field,
    ['json.facet']: getSearchFacetParams({
      ...searchFacetDefaultParams,
      ...explorerCollections[cid].facetSearchParams,
    }),
  });

  const { data: databaseFacetCountData } = useGetSearchFacetJSON({
    ...(applyFiltersToQuery({
      query: allRecordsQuery,
      values: [facetKey],
      field: collection.facetField,
      logic: 'or',
    }) as IADSApiSearchParams),
    filter: [],
    field: explorerCollections.database.facetSearchParams.field,
    ['json.facet']: getSearchFacetParams({
      ...searchFacetDefaultParams,
      ...explorerCollections.database.facetSearchParams,
    }),
  });

  // The main query for the page
  const searchQueryParams: IADSApiSearchParams = useMemo(() => {
    const q =
      collection.id === 'doctype'
        ? doctypeSearchParamsMap[facetKey].map((dt) => `${collection.searchQueryField}:"${dt}"`).join(' OR ')
        : `${collection.searchQueryField}:"${facetKey}"`;

    //  Optional database filter
    {
      return selectedDatabase
        ? (applyFiltersToQuery({
            query: { q } as IADSApiSearchParams,
            values: [selectedDatabase],
            field: 'database',
            logic: 'or',
          }) as IADSApiSearchParams)
        : ({ q } as IADSApiSearchParams);
    }
  }, [collection, facetKey, selectedDatabase]);

  const handleSelectDatabase = (selected: (typeof databaseFacetIds)[number]) => {
    if (selected === primaryDatabase) {
      setPrimaryDatabase(null); // unselect
    } else {
      setPrimaryDatabase(selected);
    }
  };

  const handleSelectSecondaryDatabase = (value: string) => {
    if (secondaryDatabase === value) {
      setSecondaryDatabase(null);
    } else {
      setSecondaryDatabase(value);
    }
  };

  // clear secondry database selection when primary database changes
  useEffect(() => {
    setSecondaryDatabase((prev) => (prev && databases[primaryDatabase]?.subset.includes(prev) ? prev : null));
  }, [primaryDatabase]);

  if (facet) {
    return (
      <Flex direction="column" gap={6}>
        <HStack>
          <SimpleLink href="/browse">Explore</SimpleLink>
          <>{' > '}</>
          <SimpleLink href={`/browse/${collection.id}`}>{collection.label}</SimpleLink>
        </HStack>
        <Flex
          direction="column"
          bgImage={`url('${collection.image}')`}
          bgSize="cover"
          bgPosition="center"
          mt={4}
          py={2}
          px={4}
          borderRadius="md"
          w="full"
          color="white"
        >
          <Box my={5}>
            <h2>
              <Text fontSize="2xl" fontWeight="bold" p={0} m={0}>
                {facet}
              </Text>
            </h2>
            <Text fontWeight="semibold">{facetDetails[facetKey]?.title}</Text>
            <Text fontSize="sm" width="30%" my={2} backgroundColor="blackAlpha.500">
              {facetDetails[facetKey]?.desc}
            </Text>
          </Box>
          <Text fontSize="sm" fontWeight="normal">
            {kFormatNumber(
              countData?.[collection.facetField].buckets.find((db) => (db.val as string) === facetKey)?.count || 0,
            )}{' '}
            records
          </Text>
        </Flex>

        <Box as="section" w="full">
          <Heading as="h3" size="md" mb={2}>
            Collections
          </Heading>
          <Flex gap={4} width="full" flexWrap="wrap">
            {databaseFacets.map((d) => (
              <RadioCard
                key={`database-${d.label}`}
                facet={d}
                recordCount={
                  databaseFacetCountData?.[explorerCollections.database.facetField].buckets.find(
                    (db) => db.val === d.facetKey,
                  )?.count || 0
                }
                selected={d.facetKey === primaryDatabase}
                onSelect={handleSelectDatabase}
                useBackgroundImage
              />
            ))}
          </Flex>
          {primaryDatabase && databases[primaryDatabase]?.subset.length > 0 && (
            <Flex width="full" flexWrap="wrap" gap={4} alignItems="center" my={4}>
              <Text fontSize="lg" fontWeight="md">
                {`${databases[primaryDatabase].label} > `}
              </Text>
              {databases[primaryDatabase].subset.map((subdb) => (
                <RadioCard
                  key={`database-${databases[subdb].label}`}
                  facet={databases[subdb]}
                  recordCount={
                    databaseFacetCountData?.[explorerCollections.database.facetField].buckets.find(
                      (db) => db.val === databases[subdb].facetKey,
                    )?.count || 0
                  }
                  selected={databases[subdb].facetKey === secondaryDatabase}
                  onSelect={handleSelectSecondaryDatabase}
                />
              ))}
            </Flex>
          )}
        </Box>
        <FeaturedPapers query={searchQueryParams} />
        <Flex direction="column">
          <Heading as="h3" size="md" my={4}>
            {cid === 'doctype' ? `${facet} Over Time by Refereed Status` : 'Publication Over Time by Document Type'}
          </Heading>
          <OverTimeChart type={cid === 'doctype' ? 'refereed' : 'doctype'} query={searchQueryParams} />
        </Flex>
        <Flex direction={{ base: 'column', md: 'row' }} gap={4}>
          <Flex direction="column" flex={1}>
            <Heading as="h3" size="md" my={4}>
              Popular Publications in {facet}
            </Heading>
            <FacetFieldTable
              label="Popular Publications"
              query={searchQueryParams}
              facetField="pub"
              makeSearchLink={(facetVal) => makeJournalSearchLink(searchQueryParams, facetVal)}
            />
          </Flex>
          {cid === 'doctype' && (
            <Flex direction="column" flex={1}>
              <Heading as="h3" size="md" my={4}>
                Browse by Archive
              </Heading>
              <FacetFieldTable
                label="Archive"
                query={searchQueryParams}
                facetField="data_facet"
                makeSearchLink={(facetVal) => makeDataGroupSearchLink(searchQueryParams, facetVal)}
              />
            </Flex>
          )}
        </Flex>
      </Flex>
    );
  } else {
    return null;
  }
};
