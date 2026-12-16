import {
  Alert,
  AlertIcon,
  Button,
  Code,
  Container,
  Heading,
  HStack,
  ListItem,
  Spinner,
  Stack,
  Text,
  UnorderedList,
} from '@chakra-ui/react';
import axios from 'axios';
import { NextPage } from 'next';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { FormEvent, useEffect, useRef } from 'react';
import { BRAND_NAME_FULL } from '@/config';
import { consentUrl, errorPageUrl, loginUrl, useConsentDetails } from '@/api/oauth/oauth';
import { useSession } from '@/lib/useSession';

// Plain words for each scope the gateway can grant (card 3.4b). mcp:write names every
// library change an app could make, sharing and transfer included (card 3.4i).
// Draft words (card 3.4f): the UI team may reword them.
export const SCOPE_WORDS: Record<string, string> = {
  'mcp:read':
    'Search SciX, read papers, metrics, citations and references, and read your libraries, who can use them, and their notes.',
  'mcp:write':
    'Create, edit and delete your libraries, add and remove papers and notes, share a library, change who can use it, and transfer it to another user.',
};

/**
 * MCP OAuth consent page (card 3.4). The gateway sends the browser here with ?request=<id>
 * after it checked the app's sign-in request. Allow and Deny are plain HTML form posts to the
 * gateway, so the one-time code goes from the gateway to the app and never through this
 * page's scripts (card 3.4d).
 */
const OAuthConsentPage: NextPage = () => {
  const router = useRouter();
  const { logout, isAuthenticated } = useSession();
  const requestId = typeof router.query.request === 'string' ? router.query.request : undefined;
  // Signed out, the gateway answers 404, so the details are read only when signed in
  const { data: details, error } = useConsentDetails(isAuthenticated ? requestId : undefined);

  // No request id, or the gateway refused it: the error page explains what to do
  useEffect(() => {
    if (!router.isReady) {
      return;
    }
    if (!requestId) {
      void router.replace(errorPageUrl('consent_expired'));
    } else if (!isAuthenticated) {
      // Signed out (for example after "Sign out" below): the login, then back to this page.
      // The request is bound to its user, so it still works if the same user signs in
      // within its 10 minutes; another user gets the error page.
      void router.replace(loginUrl(router.asPath));
    } else if (error) {
      // 404: unknown, used, expired, or another user's request (card 3.4g).
      // Anything else (network, 5xx) is not the user's fault: try again later.
      const notFound = axios.isAxiosError(error) && error.response?.status === 404;
      void router.replace(errorPageUrl(notFound ? 'consent_expired' : 'try_again_later'));
    }
  }, [router, router.isReady, requestId, isAuthenticated, error]);

  // A request works once, so a second post (double click) would use it up and show
  // "expired" while the first post's reply is lost. The buttons stay enabled: a disabled
  // submit button leaves its decision out of the form.
  const sent = useRef(false);
  const sendOnce = (event: FormEvent<HTMLFormElement>) => {
    if (sent.current) {
      event.preventDefault();
      return;
    }
    sent.current = true;
  };

  if (!details) {
    return (
      <Container centerContent py="20">
        {/* label is the Spinner's screen-reader text; aria-label on its plain div is not read */}
        <Spinner label="Loading the sign-in request" />
      </Container>
    );
  }

  return (
    <>
      <Head>
        <title>{`${BRAND_NAME_FULL} - Connect ${details.app_name}`}</title>
      </Head>
      <Container display="flex" flexDirection="column" py="16" maxW="container.sm">
        <Stack spacing={5}>
          {/* Our name for the app and its domain; no logo (card 3.4a) */}
          <Heading as="h2" size="lg">
            {details.app_name} ({details.app_domain}) wants access to your SciX account
          </Heading>

          <Alert status="warning">
            <AlertIcon />
            Continue only if you just clicked Connect in {details.app_name}. If you did not, choose Deny.
          </Alert>

          <Text>
            Signed in as <strong>{details.email}</strong>.{' '}
            {/* Sign out reloads this page, which then sends the browser to the login */}
            Not you?{' '}
            <Button variant="link" onClick={() => logout()}>
              Sign out
            </Button>
          </Text>

          <Stack spacing={2}>
            <Text fontWeight="semibold">{details.app_name} will be able to:</Text>
            <UnorderedList spacing={1}>
              {details.scopes.map((scope) => (
                <ListItem key={scope}>{SCOPE_WORDS[scope] ?? scope}</ListItem>
              ))}
            </UnorderedList>
          </Stack>

          {/* The redirect host and the full redirect URI (card 3.4a) */}
          <Text>
            After you choose, SciX sends you back to <strong>{details.redirect_host}</strong>:{' '}
            <Code wordBreak="break-all">{details.redirect_uri}</Code>
          </Text>

          {/* A plain form post to the gateway, never a script call (card 3.4d). The CSRF token
              is the request's own. The pressed button sends decision=allow or decision=deny. */}
          <form method="post" action={consentUrl(requestId)} onSubmit={sendOnce}>
            <input type="hidden" name="csrf_token" value={details.csrf_token} />
            <HStack spacing={4}>
              <Button type="submit" name="decision" value="deny" variant="outline" flex="1">
                Deny
              </Button>
              <Button type="submit" name="decision" value="allow" flex="1">
                Allow
              </Button>
            </HStack>
          </form>
        </Stack>
      </Container>
    </>
  );
};

export default OAuthConsentPage;

export { injectSessionGSSP as getServerSideProps } from '@/ssr-utils';
