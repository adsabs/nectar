import { Alert, AlertDescription, AlertIcon, AlertTitle, Box, VStack } from '@chakra-ui/react';
import { ReactElement } from 'react';
import { getPageErrorCopy, PageError as PageErrorShape } from '@/lib/errors/pageError';

export interface IPageErrorProps {
  error?: PageErrorShape;
}

export const PageError = ({ error }: IPageErrorProps): ReactElement | null => {
  if (!error) {
    return null;
  }

  const copy = getPageErrorCopy(error);

  return (
    <Box w="full">
      <Alert status="error" variant="subtle" alignItems="flex-start" borderRadius="md">
        <AlertIcon />
        <VStack align="start" spacing={1}>
          <AlertTitle>{copy.title}</AlertTitle>
          <AlertDescription>{copy.body}</AlertDescription>
        </VStack>
      </Alert>
    </Box>
  );
};
