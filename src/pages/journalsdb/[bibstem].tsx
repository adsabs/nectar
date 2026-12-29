import { useGetJournalSummary } from '@/api/journals/journals';
import { SimpleLink } from '@/components/SimpleLink';
import { ArrowBackIcon } from '@chakra-ui/icons';

import { Box, Center, Container, Flex, Spinner, Text } from '@chakra-ui/react';
import { faExclamationCircle } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { NextPage } from 'next';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useMemo } from 'react';

const AbstractPage: NextPage = () => {
  const router = useRouter();

  const bibstem = router.query.bibstem as string;

  return (
    <>
      <Head>
        <title>Journals Database</title>
      </Head>
      <Container maxW="container.lg" my={4} minH="container.sm">
        <SimpleLink href="/journalsdb">
          <ArrowBackIcon mr={2} />
          Search for Journals
        </SimpleLink>
        <JournalSummary bibstem={bibstem} />
      </Container>
    </>
  );
};

const JournalSummary = ({ bibstem }: { bibstem: string }) => {
  const { data, isFetching } = useGetJournalSummary({ bibstem });

  const summary = useMemo(() => {
    if (data?.browse) {
      return JSON.stringify(data.browse, null, 2);
    }
  }, [data]);

  return (
    <>
      <Box as="section" mt={4}>
        {isFetching && <Spinner />}
        {!isFetching && summary && (
          <>
            <Text as="h2" fontSize="2xl" my={2}>
              <strong>{data.browse.classic_bibstem}</strong> {data.browse.canonical_name}
            </Text>
            <pre>{summary}</pre>
          </>
        )}
        {!isFetching && data.Error && (
          <Center>
            <Flex direction="column" align="center">
              <FontAwesomeIcon icon={faExclamationCircle} size="2x" aria-hidden="true" />
              <Text as="h2" fontSize="2xl" my={2}>
                {data.Error}
              </Text>
              <Text>{data['Error Info']}</Text>
            </Flex>
          </Center>
        )}
      </Box>
    </>
  );
};

export default AbstractPage;
export { injectSessionGSSP as getServerSideProps } from '@/ssr-utils';
