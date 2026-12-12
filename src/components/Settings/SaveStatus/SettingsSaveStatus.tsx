import { CheckIcon } from '@chakra-ui/icons';
import { Fade, HStack, Spinner, Text } from '@chakra-ui/react';
import { FC } from 'react';

import { useSettingsSaveStatus } from './useSettingsSaveStatus';

export const SettingsSaveStatus: FC = () => {
  const { kind } = useSettingsSaveStatus();

  return (
    <HStack role="status" aria-live="polite" minW="110px" justify="flex-end" spacing={2}>
      {kind === 'saving' && (
        <>
          <Spinner size="sm" aria-hidden="true" />
          <Text fontSize="sm">Saving…</Text>
        </>
      )}
      <Fade in={kind === 'saved'} unmountOnExit>
        <HStack spacing={1}>
          <CheckIcon boxSize={3} aria-hidden="true" />
          <Text fontSize="sm">Saved</Text>
        </HStack>
      </Fade>
    </HStack>
  );
};
