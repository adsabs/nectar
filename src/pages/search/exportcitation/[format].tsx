import { Box, Flex, Heading } from '@chakra-ui/react';

import { getExportCitationDefaultContext } from '@/components/CitationExporter/CitationExporter.machine';
import { APP_DEFAULTS, BRAND_NAME_FULL } from '@/config';
import { useIsClient } from '@/lib/useIsClient';
import { GetServerSideProps, NextPage } from 'next';
import Head from 'next/head';
import { last, map, prop } from 'ramda';
import { dehydrate, QueryClient } from '@tanstack/react-query';
import { composeNextGSSP } from '@/ssr-utils';
import { useSettings } from '@/lib/useSettings';
import { logger } from '@/logger';
import { BackToSearchResults } from '@/components/BackToSearchResults';
import { CitationExporter } from '@/components/CitationExporter';
import { PageError } from '@/components/PageError/PageError';
import { JournalFormatMap } from '@/components/Settings';
import { makeSearchParams, parseQueryFromUrl } from '@/utils/common/search';
import { unwrapStringValue } from '@/utils/common/formatters';
import { PageError as PageErrorShape, toPageError } from '@/lib/errors/pageError';
import { ExportApiFormatKey } from '@/api/export/types';
import { IADSApiSearchParams } from '@/api/search/types';
import { fetchSearchInfinite, SEARCH_NAMESPACES, searchKeys, useSearchInfinite } from '@/api/search/search';
import { exportCitationKeys, fetchExportCitation, fetchExportFormats } from '@/api/export/export';
import { disciplineCitationFormatId, resolveRouteFormat } from '@/lib/citationFormat';
import { readPrefsCookie } from '@/utils/common/prefs-cookie';

interface IExportCitationPageProps {
  format: string;
  query: IADSApiSearchParams;
  referrer?: string; // this is currently used by the library
  pageError?: PageErrorShape;
}

const ExportCitationPage: NextPage<IExportCitationPageProps> = (props) => {
  const { format, query, referrer, pageError } = props;
  const isClient = useIsClient();

  // get export related user settings
  const { settings } = useSettings({
    suspense: false,
  });

  const { keyformat, journalformat, authorcutoff, maxauthor } =
    format === ExportApiFormatKey.bibtexabs
      ? {
          keyformat: settings.bibtexABSKeyFormat,
          journalformat: settings.bibtexJournalFormat,
          authorcutoff: parseInt(settings.bibtexABSAuthorCutoff),
          maxauthor: parseInt(settings.bibtexABSMaxAuthors),
        }
      : {
          keyformat: settings.bibtexKeyFormat,
          journalformat: settings.bibtexJournalFormat,
          authorcutoff: parseInt(settings.bibtexAuthorCutoff),
          maxauthor: parseInt(settings.bibtexMaxAuthors),
        };

  const { data, fetchNextPage, hasNextPage, error } = useSearchInfinite(query, {
    namespace: SEARCH_NAMESPACES.exportCitation,
  });

  if (error) {
    return (
      <>
        <Head>
          <title>{`${unwrapStringValue(query?.q)} - ${BRAND_NAME_FULL} Export Citations`}</title>
        </Head>
        <Flex direction="column">
          <BackToSearchResults
            referrer={referrer}
            reconstructed={`/search?${makeSearchParams(query)}`}
            buttonProps={{ mt: 6 }}
          />
          <Heading as="h2" fontSize="2xl" mt={2} mb={6}>
            Export Citations
          </Heading>
          <PageError error={toPageError(error)} />
        </Flex>
      </>
    );
  }

  if (!data) {
    return null;
  }

  const res = last(data?.pages).response;
  const records = res.docs.map((d) => d.bibcode);
  const numFound = res.numFound;

  const handleNextPage = () => {
    void fetchNextPage();
  };

  return (
    <>
      <Head>
        <title>{`${unwrapStringValue(query?.q)} - ${BRAND_NAME_FULL} Export Citations`}</title>
      </Head>
      <Flex direction="column">
        <BackToSearchResults
          referrer={referrer}
          reconstructed={`/search?${makeSearchParams(query)}`}
          buttonProps={{ mt: 6 }}
        />
        <Heading as="h2" fontSize="2xl" mt={2} mb={6}>
          Export Citations
        </Heading>
        <PageError error={pageError} />
        <Box pt="1">
          {isClient ? (
            <CitationExporter
              initialFormat={format}
              keyformat={keyformat}
              journalformat={JournalFormatMap[journalformat]}
              maxauthor={maxauthor}
              authorcutoff={authorcutoff}
              records={records}
              totalRecords={numFound}
              nextPage={handleNextPage}
              hasNextPage={hasNextPage}
              page={data.pages.length - 1}
              sort={query.sort}
            />
          ) : (
            <CitationExporter.Static
              initialFormat={format}
              records={records}
              totalRecords={numFound}
              sort={query.sort}
            />
          )}
        </Box>
      </Flex>
    </>
  );
};
export const getServerSideProps: GetServerSideProps = composeNextGSSP(async (ctx) => {
  const {
    qid = null,
    p,
    referrer = null,
    ...query
  } = parseQueryFromUrl<{ qid: string; format: string }>(ctx.req.url, { sortPostfix: 'id asc' });

  const { format } = ctx.params as { format: string };
  const { mode } = readPrefsCookie(ctx.req.headers.cookie);

  if (!query && !qid) {
    return {
      props: {
        format,
        query,
        qid,
        referrer,
        error: 'No Records',
      },
    };
  }

  const queryClient = new QueryClient();
  const params: IADSApiSearchParams = {
    rows: APP_DEFAULTS.EXPORT_PAGE_SIZE,
    fl: ['bibcode'],
    sort: query.sort ?? APP_DEFAULTS.SORT,
    ...(qid ? { q: `docs(${qid})` } : query),
  };

  try {
    // primary search, this is based on query params
    const data = await queryClient.fetchInfiniteQuery({
      queryKey: searchKeys.infinite(params, SEARCH_NAMESPACES.exportCitation),
      queryFn: fetchSearchInfinite,
      meta: { params },
    });

    const formatsData = await queryClient.fetchQuery({
      queryKey: exportCitationKeys.manifest(),
      queryFn: fetchExportFormats,
    });

    const formats = map(prop('route'), formatsData).map((r) => r.substring(1));

    // extract bibcodes to use for export
    const records = data.pages[0].response.docs.map((d) => d.bibcode);

    const { params: exportParams } = getExportCitationDefaultContext({
      format: resolveRouteFormat({
        requested: format,
        availableIds: formats,
        fallbackId: disciplineCitationFormatId(mode),
      }),
      records,
      singleMode: false,
      sort: params.sort,
    });

    // fetch export string, format is pulled from the url
    void (await queryClient.prefetchQuery({
      queryKey: exportCitationKeys.primary(exportParams),
      queryFn: fetchExportCitation,
      meta: { params: exportParams },
    }));

    // react-query infinite queries cannot be serialized by next, currently.
    // see https://github.com/tannerlinsley/react-query/issues/3301#issuecomment-1041374043

    const dehydratedState = JSON.parse(JSON.stringify(dehydrate(queryClient)));

    return {
      props: {
        format: exportParams.format,
        query: params,
        referrer,
        dehydratedState,
      },
    };
  } catch (error) {
    logger.error({ msg: 'GSSP error in export citation page', error });
    return {
      props: {
        query: params,
        pageError: toPageError(error),
      },
    };
  }
});

export default ExportCitationPage;
