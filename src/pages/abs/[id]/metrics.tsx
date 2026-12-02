import { NextPage } from 'next';
import { useRouter } from 'next/router';
import { BasicStatsKey, CitationsStatsKey, MetricsResponseKey } from '@/api/lib/metrics/types';
import { Box } from '@chakra-ui/react';
import { LoadingMessage } from '@/components/Feedbacks';
import { MetricsPane } from '@/components/Visualizations';
import { useGetMetrics } from '@/api/metrics/metrics';
import { createAbsGetServerSideProps } from '@/lib/serverside/absCanonicalization';
import { feedbackItems } from '@/components/NavBar';
import { AbsRecordBoundary } from '@/components/AbsRecordBoundary';
import { PageError } from '@/components/PageError/PageError';
import { AbsPageProps } from '@/lib/abs/absRecordState';
import { useAbsRecordState } from '@/lib/abs/useAbsRecordState';

const MetricsPage: NextPage<AbsPageProps> = ({ ssr, queryId, initialDoc, pageError }) => {
  const router = useRouter();
  const id = router.query.id as string;
  const { doc, state } = useAbsRecordState({ ssr, queryId, initialDoc });

  const {
    data: metrics,
    isError,
    isLoading,
    isSuccess,
  } = useGetMetrics(doc?.bibcode, { enabled: !!doc?.bibcode, keepPreviousData: true });

  const hasCitations = isSuccess && metrics && metrics[MetricsResponseKey.CS][CitationsStatsKey.TNC] > 0;
  const hasReads = isSuccess && metrics && metrics[MetricsResponseKey.BS][BasicStatsKey.TNR] > 0;

  const handleMissingRecordFeedback = () => {
    void router.push({
      pathname: feedbackItems.record.path,
    });
  };

  return (
    <>
      <PageError error={pageError} />
      <AbsRecordBoundary
        state={state}
        recordId={id}
        label="Metrics"
        titleDescription="Metrics for"
        onFeedback={handleMissingRecordFeedback}
      >
        {() => (
          <>
            {isError && (
              <Box mt={5} fontSize="xl">
                Unable to fetch metrics
              </Box>
            )}
            {!isError && !isLoading && !hasCitations && !hasReads ? (
              <Box mt={5} fontSize="xl">
                No metrics data
              </Box>
            ) : (
              <>
                {isLoading ? <LoadingMessage message="Loading" /> : <MetricsPane metrics={metrics} isAbstract={true} />}{' '}
              </>
            )}
          </>
        )}
      </AbsRecordBoundary>
    </>
  );
};

export default MetricsPage;

export const getServerSideProps = createAbsGetServerSideProps('metrics');
