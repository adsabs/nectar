import { useCallback } from 'react';
import { APP_DEFAULTS } from '@/config';
import { IADSApiSearchParams } from '@/api/search/types';
import { useSession } from '@/lib/useSession';
import { useSettings } from '@/lib/useSettings';
import { resolveNewSearchSort } from '@/utils/common/search';

export type AuthorSearchType = 'author' | 'orcid';

export const useAuthorSearchParams = () => {
  const { isAuthenticated } = useSession();
  const { settings } = useSettings({ suspense: false });
  const preferredSortField = settings?.preferredSearchSort ?? APP_DEFAULTS.PREFERRED_SEARCH_SORT;

  return useCallback(
    (type: AuthorSearchType, value: string): IADSApiSearchParams => {
      const q = `${type}:"${value}"`;
      return {
        q,
        sort: resolveNewSearchSort({ q, origin: type, isAuthenticated, preferredSortField }),
      };
    },
    [isAuthenticated, preferredSortField],
  );
};
