import { Box, Checkbox, CheckboxGroup, FormControl, FormLabel, Spinner, Stack } from '@chakra-ui/react';

import { APP_DEFAULTS } from '@/config';
import { composeNextGSSP } from '@/ssr-utils';
import { GetServerSideProps } from 'next';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { dehydrate, QueryClient } from '@tanstack/react-query';
import { AppErrorBoundary } from '@/components/ErrorBoundary/ErrorBoundary';
import { getFallBackAlert } from '@/components/Feedbacks/SuspendedAlert';
import { useSettings } from '@/lib/useSettings';
import { isNotEmpty } from 'ramda-adjunct';
import { logger } from '@/logger';
import { solrSortOptions } from '@/components/Sort/model';
import { SettingsLayout } from '@/components/Layout';
import { Select, SelectOption } from '@/components/Select';
import {
  authorsPerResultsDescription,
  defaultActionExternalLinksDescription,
  defaultCollectionsDescription,
  NumberSlider,
  ResetSettingsButton,
} from '@/components/Settings';
import { DescriptionCollapse } from '@/components/CitationExporter';
import { PageError } from '@/components/PageError/PageError';
import { PageError as PageErrorShape, toPageError } from '@/lib/errors/pageError';
import {
  DatabaseEnum,
  ExternalLinkAction,
  IADSApiUserDataParams,
  LandingFormPreference,
  UserDataKeys,
} from '@/api/user/types';
import { SolrSortField } from '@/api/models';
import { DEFAULT_USER_DATA } from '@/api/user/models';
import { fetchUserSettings, userKeys } from '@/api/user/user';
import { useStore } from '@/store';
import { AppMode } from '@/types';

// generate options for select component
const useGetOptions = () => {
  return {
    externalLinksOptions: Object.values(ExternalLinkAction).map((v) => ({
      id: v,
      label: v,
      value: v,
    })),
    landingFormOptions: Object.values(LandingFormPreference).map((v) => ({
      id: v,
      label: v,
      value: v,
    })),
  };
};

const defaultLandingPageDescription = `Choose which search form to display when starting a new search. "Auto" remembers the last form you used. This setting only applies to the Astrophysics discipline, which has multiple search form options.`;

const applicationSettingsKeys = [
  UserDataKeys.PREFERRED_SEARCH_SORT,
  UserDataKeys.MIN_AUTHOR_RESULT,
  UserDataKeys.EXTERNAL_LINK_ACTION,
  UserDataKeys.DEFAULT_DATABASE,
  UserDataKeys.HOMEPAGE,
];

const Page = ({ pageError }: { pageError?: PageErrorShape }) => {
  return (
    <SettingsLayout
      title="Search Settings"
      maxW={{ base: 'container.sm', lg: 'container.lg' }}
      headerAction={<ResetSettingsButton settingsKeys={applicationSettingsKeys} label="Reset to defaults" />}
    >
      <PageError error={pageError} />
      <AppErrorBoundary
        onErrorRender={getFallBackAlert({
          status: 'error',
          label: 'Unable to load user settings',
        })}
        onLoadingRender={() => <Spinner />}
        component="AppSettingsPage"
      >
        <AppSettingsPage />
      </AppErrorBoundary>
    </SettingsLayout>
  );
};

const AppSettingsPage = () => {
  const { settings, updateSettings } = useSettings();
  const mode = useStore((state) => state.mode);

  // options for the select dropdown
  const { externalLinksOptions, landingFormOptions } = useGetOptions();

  // params used to update user data
  const [params, setParams] = useState<IADSApiUserDataParams>({});

  useEffect(() => {
    if (isNotEmpty(params)) {
      updateSettings(params);
    }
  }, [params, updateSettings]);

  const selectedValues = useMemo(() => {
    // Map legacy "all" to max value for slider display
    const authorsVisible =
      settings.minAuthorsPerResult?.toLowerCase() === 'all'
        ? APP_DEFAULTS.MAX_AUTHORS_PER_RESULT_OPTION
        : parseInt(settings.minAuthorsPerResult);
    const externalLinksAction = externalLinksOptions.find((option) => option.id === settings.externalLinkAction);
    const databases = {
      databases: settings.defaultDatabase ?? [],
      selected: settings.defaultDatabase?.filter((d) => d.value === true).map((d) => d.name) ?? [],
    };
    const preferredSortOption = solrSortOptions.filter((o) => o.id === settings.preferredSearchSort);
    const landingFormPreference = landingFormOptions.find((option) => option.id === settings.homePage);

    return {
      authorsVisible,
      externalLinksAction,
      databases,
      preferredSortOption,
      landingFormPreference,
    };
  }, [settings, externalLinksOptions, landingFormOptions]);

  // apply changes
  const handleApplyPreferredSort = ({ id }: SelectOption<SolrSortField>) => {
    setParams({ [UserDataKeys.PREFERRED_SEARCH_SORT]: id });
  };

  const handleApplyAuthorsVisible = (n: number) => {
    setParams({ [UserDataKeys.MIN_AUTHOR_RESULT]: n.toString() });
  };

  const handleApplyExternalLinks = ({ id }: SelectOption<ExternalLinkAction>) => {
    setParams({ [UserDataKeys.EXTERNAL_LINK_ACTION]: id });
  };

  const handleApplyLandingFormPreference = ({ id }: SelectOption<LandingFormPreference>) => {
    setParams({ [UserDataKeys.HOMEPAGE]: id });
  };

  const handleApplyDatabases = useCallback(
    (names: string[]) => {
      const currentDatabases = settings[UserDataKeys.DEFAULT_DATABASE];

      // if ALL is selected, reset to default (except for All)
      if (names.includes(DatabaseEnum.All)) {
        return setParams({
          [UserDataKeys.DEFAULT_DATABASE]: [
            ...DEFAULT_USER_DATA[UserDataKeys.DEFAULT_DATABASE].filter((db) => db.name !== DatabaseEnum.All),
            { name: DatabaseEnum.All, value: true },
          ],
        });
      }

      const defaultDatabases: (typeof settings)[UserDataKeys.DEFAULT_DATABASE] = [];
      for (const db of currentDatabases) {
        // skip ALL
        if (db.name === DatabaseEnum.All) {
          continue;
        }
        defaultDatabases.push({
          name: db.name,
          value: names.includes(db.name),
        });
      }
      setParams({ [UserDataKeys.DEFAULT_DATABASE]: defaultDatabases });
    },
    [settings[UserDataKeys.DEFAULT_DATABASE]],
  );

  return (
    <>
      <Stack direction="column" spacing={5}>
        <Select<SelectOption<SolrSortField>>
          label="Default Sort"
          hideLabel={false}
          value={selectedValues.preferredSortOption}
          options={solrSortOptions}
          stylesTheme="default"
          id="preferred-search-sort"
          onChange={handleApplyPreferredSort}
        />
        <NumberSlider
          min={1}
          max={APP_DEFAULTS.MAX_AUTHORS_PER_RESULT_OPTION}
          value={selectedValues.authorsVisible}
          description={authorsPerResultsDescription}
          label="Authors Visible per Result"
          onChange={handleApplyAuthorsVisible}
        />
        <DescriptionCollapse body={defaultActionExternalLinksDescription} label="Default Action for External Links">
          {({ btn, content }) => (
            <FormControl>
              <Select<SelectOption<ExternalLinkAction>>
                value={selectedValues.externalLinksAction}
                options={externalLinksOptions}
                stylesTheme="default"
                onChange={handleApplyExternalLinks}
                label={
                  <Box mb="2">
                    <FormLabel htmlFor="external-link-action-selector" fontSize={['sm', 'md']}>
                      {'Default Action for External Links'} {btn}
                    </FormLabel>
                    {content}
                  </Box>
                }
                id="external-link-action-selector"
                instanceId="external-link-action-selector-instance"
                hideLabel={false}
              />
            </FormControl>
          )}
        </DescriptionCollapse>
        <DescriptionCollapse body={defaultCollectionsDescription} label="Default collections">
          {({ btn, content }) => (
            <FormControl>
              <Box mb="2">
                <FormLabel htmlFor="default-collections" fontSize={['sm', 'md']}>
                  {'Default Collection(s)'} {btn}
                </FormLabel>
                {content}
              </Box>

              <CheckboxGroup onChange={handleApplyDatabases} value={selectedValues.databases.selected}>
                <Stack direction="row" id="default-collections" spacing="6">
                  <Checkbox value="All">All</Checkbox>
                  <Checkbox value="Astronomy" isDisabled={selectedValues.databases.selected.includes(DatabaseEnum.All)}>
                    Astronomy
                  </Checkbox>
                  <Checkbox
                    value="Earth Science"
                    isDisabled={selectedValues.databases.selected.includes(DatabaseEnum.All)}
                  >
                    Earth Science
                  </Checkbox>
                  <Checkbox value="Physics" isDisabled={selectedValues.databases.selected.includes(DatabaseEnum.All)}>
                    Physics
                  </Checkbox>
                  <Checkbox value="General" isDisabled={selectedValues.databases.selected.includes(DatabaseEnum.All)}>
                    General
                  </Checkbox>
                </Stack>
              </CheckboxGroup>
            </FormControl>
          )}
        </DescriptionCollapse>
        {mode === AppMode.ASTROPHYSICS && (
          <DescriptionCollapse body={defaultLandingPageDescription} label="Default Landing Page">
            {({ btn, content }) => (
              <FormControl>
                <Select<SelectOption<LandingFormPreference>>
                  value={selectedValues.landingFormPreference}
                  options={landingFormOptions}
                  stylesTheme="default"
                  onChange={handleApplyLandingFormPreference}
                  label={
                    <Box mb="2">
                      <FormLabel htmlFor="landing-form-selector" fontSize={['sm', 'md']}>
                        {'Default Landing Page'} {btn}
                      </FormLabel>
                      {content}
                    </Box>
                  }
                  id="landing-form-selector"
                  instanceId="landing-form-selector-instance"
                  hideLabel={false}
                />
              </FormControl>
            )}
          </DescriptionCollapse>
        )}
      </Stack>
    </>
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
