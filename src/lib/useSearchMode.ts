import { useStore } from '@/store';

export const useSearchMode = () => {
  const searchMode = useStore((s) => s.searchMode);
  const setSearchMode = useStore((s) => s.setSearchMode);
  const syncSearchModeFromUrl = useStore((s) => s.syncSearchModeFromUrl);
  return [searchMode, setSearchMode, syncSearchModeFromUrl] as const;
};
