import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  Button,
  useDisclosure,
} from '@chakra-ui/react';
import { useRef } from 'react';
import { useSettings } from '@/lib/useSettings';
import { IADSApiUserDataParams, UserDataKeys } from '@/api/user/types';
import { DEFAULT_USER_DATA } from '@/api/user/models';

const setDefault = <K extends UserDataKeys>(params: IADSApiUserDataParams, key: K): void => {
  params[key] = DEFAULT_USER_DATA[key];
};

export interface ResetSettingsButtonProps {
  settingsKeys: UserDataKeys[];
  label: string;
  tabName?: string;
}

export const ResetSettingsButton = ({ settingsKeys, label, tabName }: ResetSettingsButtonProps) => {
  const { isOpen, onOpen, onClose } = useDisclosure();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const { updateSettings, updateSettingsState } = useSettings();

  const handleReset = () => {
    const resetParams: IADSApiUserDataParams = {};
    for (const key of settingsKeys) {
      setDefault(resetParams, key);
    }
    updateSettings(resetParams);
    onClose();
  };

  return (
    <>
      <Button
        variant="link"
        color="gray.500"
        fontSize="sm"
        fontWeight="normal"
        onClick={onOpen}
        isLoading={updateSettingsState.isPending}
        _hover={{ color: 'gray.700', textDecoration: 'underline' }}
      >
        {label}
      </Button>

      <AlertDialog isOpen={isOpen} leastDestructiveRef={cancelRef} onClose={onClose}>
        <AlertDialogOverlay>
          <AlertDialogContent>
            <AlertDialogHeader fontSize="lg" fontWeight="bold">
              Reset Settings
            </AlertDialogHeader>

            <AlertDialogBody>
              Are you sure? This will restore {tabName ? `${tabName} settings` : 'these settings'} to their default
              values. This action cannot be undone.
            </AlertDialogBody>

            <AlertDialogFooter>
              <Button ref={cancelRef} onClick={onClose}>
                Cancel
              </Button>
              <Button colorScheme="red" onClick={handleReset} ml={3}>
                Reset
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialogOverlay>
      </AlertDialog>
    </>
  );
};
