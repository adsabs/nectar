import { ExternalLinkAction } from '@/api/user/types';
import { useSettings } from '@/lib/useSettings';

export const useExternalLinkTarget = (): '_blank' | '_self' => {
  const { settings } = useSettings();

  return settings.externalLinkAction === ExternalLinkAction.OpenCurrentTab ? '_self' : '_blank';
};
