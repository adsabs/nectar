import { Container, Heading, Stack, Text } from '@chakra-ui/react';
import { NextPage } from 'next';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { BRAND_NAME_FULL } from '@/config';
import { OAuthErrorCode } from '@/api/oauth/oauth';
import { SimpleLink } from '@/components/SimpleLink';

interface IErrorMessage {
  title: string;
  // What happened and why
  why: string;
  // What to do next
  next: string;
}

const START_AGAIN = 'Start the connection again from the app.';
const START_AGAIN_OR_SUPPORT = `${START_AGAIN} If it happens again, contact the app's support.`;

// One message per fixed code the gateway sends (card 3.5b). Draft words (card 3.5c).
export const ERROR_MESSAGES: Record<OAuthErrorCode, IErrorMessage> = {
  invalid_client_id: {
    title: "This app's sign-in link is not valid",
    why: 'The app did not send a valid app address, so SciX cannot tell which app is asking.',
    next: START_AGAIN_OR_SUPPORT,
  },
  app_not_allowed: {
    title: 'SciX does not support this app yet',
    why: 'Only apps on the SciX list can connect to a SciX account.',
    next: 'Use a supported app, or send us feedback to ask for this one.',
  },
  try_again_later: {
    title: 'SciX could not check this app right now',
    why: "SciX reads the app's published details before it connects the app. That failed, or too many sign-ins started in the last minute.",
    next: `Wait a minute. ${START_AGAIN}`,
  },
  invalid_client_metadata: {
    title: "This app's details are not valid",
    why: 'The details the app publishes about itself do not follow the SciX rules, so SciX cannot trust them.',
    next: "Contact the app's support.",
  },
  invalid_redirect_uri: {
    title: "This app's return address is not valid",
    why: 'The app asked SciX to send you back to an address that its own published details do not list.',
    next: START_AGAIN_OR_SUPPORT,
  },
  invalid_request: {
    // Also sent for a consent form post with a wrong csrf_token or decision
    title: 'This sign-in request is not valid',
    why: 'SciX got a sign-in request or answer that it cannot use, for example with a setting given twice.',
    next: START_AGAIN_OR_SUPPORT,
  },
  consent_expired: {
    title: 'This sign-in request has expired',
    why: 'A sign-in request works once and for 10 minutes. It also ends when you start a newer sign-in.',
    next: START_AGAIN,
  },
};

const UNKNOWN_ERROR: IErrorMessage = {
  title: 'SciX could not connect the app',
  why: 'Something went wrong during the sign-in.',
  next: START_AGAIN,
};

/**
 * MCP OAuth sign-in error page (card 3.5). The gateway sends refused sign-ins here with
 * ?error=<fixed code>. The page shows only its own words: the code picks a message and is
 * never shown, so a crafted link cannot put text on a SciX page (card 3.5a).
 */
const OAuthErrorPage: NextPage = () => {
  const router = useRouter();
  const code = router.query.error;
  // hasOwnProperty, so a code such as "toString" does not pick an object method
  const message =
    typeof code === 'string' && Object.prototype.hasOwnProperty.call(ERROR_MESSAGES, code)
      ? ERROR_MESSAGES[code as OAuthErrorCode]
      : UNKNOWN_ERROR;

  return (
    <>
      <Head>
        <title>{`${BRAND_NAME_FULL} - App sign-in`}</title>
      </Head>
      <Container display="flex" flexDirection="column" py="16" maxW="container.sm">
        <Stack spacing={4}>
          <Heading as="h2" size="lg">
            {message.title}
          </Heading>
          <Text>{message.why}</Text>
          <Text>{message.next}</Text>
          {code === 'app_not_allowed' && <SimpleLink href="/feedback/general">Send feedback</SimpleLink>}
        </Stack>
      </Container>
    </>
  );
};

export default OAuthErrorPage;

export { injectSessionGSSP as getServerSideProps } from '@/ssr-utils';
