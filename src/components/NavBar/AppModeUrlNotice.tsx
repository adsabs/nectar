import { Alert, AlertDescription, AlertIcon, Box, Button, CloseButton, HStack } from '@chakra-ui/react';
import { keyframes } from '@emotion/react';
import { useRouter } from 'next/router';
import { FC, useEffect, useRef, useState } from 'react';
import shallow from 'zustand/shallow';
import { useStore } from '@/store';
import { AppMode } from '@/types';
import { HOME_SUPPRESS_URL } from '@/lib/landing-form-key';
import {
  appModeToDisciplineParam,
  getAppModeLabel,
  mapDisciplineParamToAppMode,
  normalizeDisciplineParam,
  syncUrlDisciplineParam,
} from '@/utils/appMode';

const pulse = keyframes`
  0% {border: solid 1px;} 50% {border: solid 4px;} 100% {border: solid 1px;}
`;

export const AppModeUrlNotice: FC = () => {
  const router = useRouter();
  const [
    mode,
    setMode,
    modeNoticeVisible,
    showModeNotice,
    dismissModeNotice,
    setUrlModePrevious,
    urlModeOverride,
    setUrlModeOverride,
    urlModeUserSelected,
    setUrlModeUserSelected,
    urlModePendingParam,
    setUrlModePendingParam,
  ]: [
    AppMode,
    (mode: AppMode) => void,
    boolean,
    () => void,
    () => void,
    (mode: AppMode | null) => void,
    AppMode | null,
    (mode: AppMode | null) => void,
    boolean,
    (selected: boolean) => void,
    string | null,
    (param: string | null) => void,
  ] = useStore(
    (state) => [
      state.mode,
      state.setMode,
      state.modeNoticeVisible,
      state.showModeNotice,
      state.dismissModeNotice,
      state.setUrlModePrevious,
      state.urlModeOverride,
      state.setUrlModeOverride,
      state.urlModeUserSelected,
      state.setUrlModeUserSelected,
      state.urlModePendingParam,
      state.setUrlModePendingParam,
    ],
    shallow,
  );
  const urlModePrevious = useStore((state) => state.urlModePrevious);
  const forcedAstroFromMode = useStore((state) => state.forcedAstroFromMode);
  const setForcedAstroFromMode = useStore((state) => state.setForcedAstroFromMode);
  const [previousMode, setPreviousMode] = useState<AppMode | null>(null);
  const [appliedMode, setAppliedMode] = useState<AppMode | null>(null);
  const [visible, setVisible] = useState(false);
  const handledParam = useRef<string | null>(null);

  useEffect(() => {
    if (!router.isReady) {
      return;
    }

    // Only honor d param on /search routes; ignore elsewhere to prevent spurious notices/loops.
    const rawParam = router.pathname === '/search' ? router.query?.d : null;
    const mappedMode = mapDisciplineParamToAppMode(rawParam);
    if (!mappedMode) {
      return;
    }
    const normalizedParam = normalizeDisciplineParam(rawParam);
    if (!normalizedParam) {
      return;
    }

    const targetParam = appModeToDisciplineParam(mode);

    // If user manually changed mode, ignore any stale URL param until the URL matches the current mode,
    // then clear flags/notice without reapplying.
    if (urlModeUserSelected) {
      setUrlModePendingParam(normalizedParam);
      if (normalizedParam !== targetParam) {
        return;
      }
      handledParam.current = normalizedParam;
      setUrlModePrevious(mode);
      setUrlModeOverride(null);
      dismissModeNotice();
      setAppliedMode(null);
      setPreviousMode(null);
      setVisible(false);
      setUrlModeUserSelected(false);
      setUrlModePendingParam(null);
      return;
    }

    const alreadyHandled =
      normalizedParam && handledParam.current === normalizedParam && urlModeOverride === mappedMode;
    if (alreadyHandled) {
      return;
    }

    handledParam.current = normalizedParam;

    // If the URL discipline already matches our current mode (and no override is active),
    // skip re-applying to avoid loops when we write d= ourselves.
    if (mappedMode === mode && !urlModeOverride) {
      if (process.env.NODE_ENV !== 'production') {
        console.debug('[app-mode] skip apply, matches current', { normalizedParam, mappedMode, mode });
      }
      if (urlModePendingParam === normalizedParam) {
        setUrlModeUserSelected(false);
        setUrlModePendingParam(null);
      }
      setUrlModePrevious(mode);
      setUrlModeOverride(null);
      dismissModeNotice();
      setAppliedMode(null);
      setPreviousMode(null);
      setVisible(false);
      return;
    }

    if (process.env.NODE_ENV !== 'production') {
      console.debug('[app-mode] applying URL override', {
        normalizedParam,
        mappedMode,
        mode,
        urlModePrevious,
        urlModeOverride,
      });
    }

    if (router.query?.d !== normalizedParam) {
      void syncUrlDisciplineParam(router, mappedMode);
    }

    const baselineMode = urlModePrevious ?? (mode !== mappedMode ? mode : AppMode.GENERAL);
    if (!urlModePrevious) {
      setUrlModePrevious(baselineMode);
    }
    setPreviousMode((prev) => prev ?? baselineMode);
    setUrlModeOverride(mappedMode);
    setAppliedMode(mappedMode);

    // Apply the mapped mode even if it matches current (SSR may have already set it),
    // but still show the notice to alert the user.
    if (mappedMode !== mode) {
      setMode(mappedMode);
    }
    // Only surface the notice if the incoming mode differs from current.
    if (mappedMode !== mode && !urlModeUserSelected && !urlModePendingParam) {
      showModeNotice();
      setVisible(true);
    }
  }, [
    router.isReady,
    router.query?.d,
    mode,
    setMode,
    showModeNotice,
    setUrlModePrevious,
    urlModePrevious,
    router,
    setUrlModeOverride,
    urlModeOverride,
    urlModeUserSelected,
    setUrlModeUserSelected,
    urlModePendingParam,
    setUrlModePendingParam,
  ]);

  useEffect(() => {
    if (!modeNoticeVisible) {
      handledParam.current = null;
      setVisible(false);
    }
  }, [modeNoticeVisible]);

  useEffect(() => {
    const sync = async () => {
      if (!router.isReady) {
        return;
      }
      if (router.query?.d !== undefined) {
        // URL already carries a discipline; avoid rewriting it here.
        return;
      }
      if (urlModeOverride) {
        // honor active URL override; avoid feedback loop while override is present
        return;
      }
      const currentParam = normalizeDisciplineParam(router.query?.d);
      const targetParam = appModeToDisciplineParam(mode);
      if (currentParam === targetParam) {
        return;
      }
      if (process.env.NODE_ENV !== 'production') {
        console.debug('[app-mode] syncing URL param', { currentParam, targetParam, mode });
      }
      await syncUrlDisciplineParam(router, mode);
    };
    void sync();
  }, [router, mode, urlModeOverride]);

  // A forced switch (from a classic/paper form route) has no URL `d` param, so
  // the local appliedMode/previousMode are never set — fall back to the store.
  const isForcedSwitch = forcedAstroFromMode !== null;
  const effectiveAppliedMode = appliedMode ?? (isForcedSwitch ? AppMode.ASTROPHYSICS : null);
  const effectivePreviousMode = previousMode ?? forcedAstroFromMode;
  const shouldRender = !!effectiveAppliedMode && !!effectivePreviousMode && (visible || modeNoticeVisible);
  if (!shouldRender) {
    return null;
  }

  const handleKeep = () => {
    setVisible(false);
    if (isForcedSwitch) {
      setForcedAstroFromMode(null);
      dismissModeNotice();
    }
  };

  const handleSwitchBack = () => {
    const targetMode = effectivePreviousMode ?? urlModePrevious ?? null;
    if (targetMode && targetMode !== mode) {
      setMode(targetMode);
    }
    setVisible(false);
    dismissModeNotice();

    // Forced switches come from an Astrophysics-only form route. Reverting the
    // discipline there would just re-trigger the switch, so navigate home.
    if (isForcedSwitch) {
      setForcedAstroFromMode(null);
      void router.push(HOME_SUPPRESS_URL);
      return;
    }

    setUrlModeOverride(null);
    setUrlModePrevious(targetMode);
    setUrlModeUserSelected(true);
    setUrlModePendingParam(appModeToDisciplineParam(targetMode));
    void syncUrlDisciplineParam(router, targetMode);
  };

  return (
    <Alert
      status="info"
      variant="subtle"
      alignItems="center"
      borderRadius="md"
      color="gray.50"
      bg="blue.800"
      px={3}
      py={2}
      width="auto"
      maxW="450px"
      flex="0 0 auto"
      animation={`${pulse} 600ms ease-out`}
      style={{ animationDelay: '2s' }}
      data-testid="app-mode-url-notice"
    >
      <AlertIcon color="blue.100" />
      <Box>
        <AlertDescription fontSize="sm">Changed to {getAppModeLabel(effectiveAppliedMode)}.</AlertDescription>
      </Box>
      <HStack spacing={2} ml={3}>
        <Button
          size="xs"
          colorScheme="blue"
          variant="solid"
          onClick={handleSwitchBack}
          data-testid="app-mode-url-notice-switch-back"
        >
          Switch back?
        </Button>
        <CloseButton size="sm" onClick={handleKeep} color="gray.50" />
      </HStack>
    </Alert>
  );
};
