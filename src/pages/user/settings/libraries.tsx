import { FormLabel, Spinner, Text } from '@chakra-ui/react';

import { composeNextGSSP } from '@/ssr-utils';
import { GetServerSideProps } from 'next';
import { useEffect, useMemo, useState } from 'react';
import { dehydrate, QueryClient } from '@tanstack/react-query';
import { AppErrorBoundary } from '@/components/ErrorBoundary/ErrorBoundary';
import { getFallBackAlert } from '@/components/Feedbacks/SuspendedAlert';
import { useSettings } from '@/lib/useSettings';
import { isNotEmpty } from 'ramda-adjunct';
import { logger } from '@/logger';
import { biblibSortOptions } from '@/components/Sort/model';
import { SettingsLayout } from '@/components/Layout';
import { Select, SelectOption } from '@/components/Select';
import { ResetSettingsButton } from '@/components/Settings';
import { PageError } from '@/components/PageError/PageError';
import { PageError as PageErrorShape, toPageError } from '@/lib/errors/pageError';
import { IADSApiUserDataParams, UserDataKeys } from '@/api/user/types';
import { BiblibSortField } from '@/api/models';
import { fetchUserSettings, userKeys } from '@/api/user/user';

const librarySettingsKeys = [UserDataKeys.PREFERRED_LIB_SORT];

const Page = ({ pageError }: { pageError?: PageErrorShape }) => {
  return (
    <SettingsLayout
      title="Libraries Settings"
      maxW={{ base: 'container.sm', lg: 'container.lg' }}
      headerAction={<ResetSettingsButton settingsKeys={librarySettingsKeys} label="Reset to defaults" />}
    >
      <PageError error={pageError} />
      <AppErrorBoundary
        onErrorRender={getFallBackAlert({
          status: 'error',
          label: 'Unable to load user settings',
        })}
        onLoadingRender={() => <Spinner />}
        component="LibsSettingsPage"
      >
        <LibsSettingsPage />
      </AppErrorBoundary>
    </SettingsLayout>
  );
};

const LibsSettingsPage = () => {
  const { settings, updateSettings } = useSettings();

  // params used to update user data
  const [params, setParams] = useState<IADSApiUserDataParams>({});

  useEffect(() => {
    if (isNotEmpty(params)) {
      updateSettings(params);
    }
  }, [params, updateSettings]);

  const preferredSortOption = useMemo(() => {
    return biblibSortOptions.filter((o) => o.id === settings.preferredLibrarySort);
  }, [settings]);

  // apply changes
  const handleApplyPreferredSort = ({ id }: SelectOption<BiblibSortField>) => {
    setParams({ [UserDataKeys.PREFERRED_LIB_SORT]: id });
  };

  const label = (
    <>
      <FormLabel>Default Sort</FormLabel>
      <Text mb={1}>How records in a library are sorted</Text>
    </>
  );
  return (
    <Select<SelectOption<BiblibSortField>>
      label={label}
      hideLabel={false}
      value={preferredSortOption}
      options={biblibSortOptions}
      stylesTheme="default"
      onChange={handleApplyPreferredSort}
      id="preferred-lib-sort"
    />
  );
};

export default Page;

export const getServerSideProps: GetServerSideProps = composeNextGSSP(async () => {
  const queryClient = new QueryClient();

  try {
    await queryClient.prefetchQuery({
      queryKey: userKeys.getUserSettings(),
      queryFn: fetchUserSettings,
    });

    return {
      props: {
        dehydratedState: dehydrate(queryClient),
      },
    };
  } catch (error) {
    logger.error({ msg: 'GSSP error in application settings page', error });
    return {
      props: {
        pageError: toPageError(error),
      },
    };
  }
});
