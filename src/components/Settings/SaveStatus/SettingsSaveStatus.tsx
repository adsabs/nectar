import { CheckIcon, WarningIcon } from '@chakra-ui/icons';
import { Button, Fade, HStack, Spinner, Text } from '@chakra-ui/react';
import { FC } from 'react';

import { useRetrySettingsSave } from './useRetrySettingsSave';
import { useSettingsSaveStatus } from './useSettingsSaveStatus';

export const SettingsSaveStatus: FC = () => {
  const { kind, variables } = useSettingsSaveStatus();
  const retry = useRetrySettingsSave(variables);

  return (
    <HStack minW={{ base: 0, md: '110px' }} justify="flex-end" spacing={2}>
      <HStack role="status" aria-live="polite" spacing={2} whiteSpace="nowrap">
        {kind === 'saving' && (
          <>
            <Spinner size="sm" aria-hidden="true" />
            <Text fontSize="sm">Saving…</Text>
          </>
        )}
        {kind === 'error' && (
          <>
            <WarningIcon boxSize={3} color="red.500" aria-hidden="true" />
            <Text fontSize="sm">Couldn&apos;t save</Text>
          </>
        )}
        {kind === 'saved' && (
          <Fade in>
            <HStack spacing={1}>
              <CheckIcon boxSize={3} aria-hidden="true" />
              <Text fontSize="sm">Saved</Text>
            </HStack>
          </Fade>
        )}
      </HStack>
      {kind === 'error' && (
        <Button variant="link" size="sm" onClick={retry}>
          Retry
        </Button>
      )}
    </HStack>
  );
};
