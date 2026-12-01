import {
  Alert,
  AlertDescription,
  AlertIcon,
  AlertTitle,
  Box,
  Button,
  Code,
  Collapse,
  HStack,
  Tooltip,
  useClipboard,
  useDisclosure,
  VStack,
} from '@chakra-ui/react';
import { ChevronDownIcon, ChevronRightIcon, CopyIcon } from '@chakra-ui/icons';
import { AxiosError } from 'axios';
import { ReactNode } from 'react';
import { IADSApiSearchResponse } from '@/api/search/types';
import { classifyError } from '@/lib/errors/classify';
import { getErrorCopy } from '@/lib/errors/copy';
import { ErrorAction } from '@/lib/errors/types';
import { SimpleLink } from '@/components/SimpleLink';
import { useColorModeColors } from '@/lib/useColorModeColors';
import { useSession } from '@/lib/useSession';

interface ISolrErrorAlertProps {
  error: AxiosError<IADSApiSearchResponse> | Error;
  onRetry?: () => void;
  isRetrying?: boolean;
}

function assertNeverAction(action: never): never {
  throw new Error(`Unhandled error action: ${JSON.stringify(action)}`);
}

const renderActionLink = (action: ErrorAction, isAuthenticated: boolean, linkColor: string): ReactNode => {
  switch (action.type) {
    case 'retry':
      return null;
    case 'create-account':
      return isAuthenticated ? null : (
        <SimpleLink href={action.href} display="inline" color={linkColor}>
          Create a free account
        </SimpleLink>
      );
    case 'navigate':
      return (
        <SimpleLink href={action.href} display="inline" color={linkColor}>
          {action.label}
        </SimpleLink>
      );
    case 'contact-support':
      return (
        <SimpleLink href={action.href} display="inline" color={linkColor}>
          Contact support
        </SimpleLink>
      );
    default:
      return assertNeverAction(action);
  }
};

export const SearchErrorAlert = ({ error, onRetry, isRetrying = false }: ISolrErrorAlertProps) => {
  const appError = classifyError(error);
  const copy = getErrorCopy(appError);
  const { isOpen, onToggle } = useDisclosure();
  const detailsId = 'search-error-details';
  const { onCopy, hasCopied } = useClipboard(appError.originalMessage ?? '');
  const { isAuthenticated } = useSession();
  const colors = useColorModeColors();
  const actionLink = copy.action ? renderActionLink(copy.action, isAuthenticated, colors.link) : null;

  return (
    <Box w="full">
      <Alert status="error" variant="subtle" alignItems="flex-start" borderRadius="md">
        <VStack align="stretch" spacing={2} w="full">
          <HStack align="start" w="full">
            <AlertIcon />
            <VStack align="start" spacing={1} flex="1">
              <AlertTitle>{copy.title}</AlertTitle>
              <AlertDescription>
                {copy.body}
                {actionLink && <> {actionLink}</>}
              </AlertDescription>
            </VStack>

            <HStack>
              {onRetry && (
                <Button onClick={onRetry} colorScheme="blue" size="sm" isLoading={isRetrying}>
                  Try Again
                </Button>
              )}
              <Tooltip label={hasCopied ? 'Copied!' : 'Copy full error'}>
                <Button onClick={onCopy} leftIcon={<CopyIcon />} variant="ghost" size="sm">
                  {hasCopied ? 'Copied' : 'Copy'}
                </Button>
              </Tooltip>

              <Button
                rightIcon={isOpen ? <ChevronDownIcon /> : <ChevronRightIcon />}
                aria-label="toggle error details"
                aria-controls={detailsId}
                aria-expanded={isOpen}
                onClick={onToggle}
                variant="ghost"
                size="sm"
              >
                {isOpen ? 'Hide' : 'Show'} Details
              </Button>
            </HStack>
          </HStack>

          <Collapse in={isOpen} animateOpacity unmountOnExit>
            <Code id={detailsId} p="2" display="block" whiteSpace="pre-wrap" w="full">
              {appError.originalMessage}
            </Code>
          </Collapse>
        </VStack>
      </Alert>
    </Box>
  );
};
