import { useQueryClient } from '@tanstack/react-query';

import { IADSApiUserDataParams, IADSApiUserDataResponse } from '@/api/user/types';
import { userKeys, useUpdateUserSettings } from '@/api/user/user';

export const useRetrySettingsSave = (variables?: Partial<IADSApiUserDataParams>) => {
  const queryClient = useQueryClient();
  const { mutate } = useUpdateUserSettings({
    onSuccess: (data) => {
      queryClient.setQueryData<IADSApiUserDataResponse>(userKeys.getUserSettings(), data);
    },
  });

  return () => {
    if (variables) {
      mutate(variables);
    }
  };
};
