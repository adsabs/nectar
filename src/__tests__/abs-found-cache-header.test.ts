import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import type { GetServerSidePropsContext } from 'next';

import { createAbsGetServerSideProps } from '@/lib/serverside/absCanonicalization';
import { bootstrap } from '@/lib/serverside/bootstrap';
import { server } from '@/mocks/server';

vi.mock('iron-session/next', () => ({
  withIronSessionSsr: (handler: unknown) => handler,
}));

vi.mock('@sentry/nextjs', async (orig) => {
  const actual = await orig<typeof import('@sentry/nextjs')>();
  return {
    ...actual,
    getIsolationScope: () => ({ setTag: vi.fn() }),
    withScope: (fn: (scope: unknown) => void) =>
      fn({
        setUser: vi.fn(),
        setTag: vi.fn(),
        setTags: vi.fn(),
        setExtra: vi.fn(),
        setContext: vi.fn(),
        setFingerprint: vi.fn(),
      }),
    captureException: vi.fn(),
    addBreadcrumb: vi.fn(),
  };
});

vi.mock('@/lib/serverside/bootstrap', () => ({
  bootstrap: vi.fn(),
}));

const bootstrapMock = vi.mocked(bootstrap);
const fetchMock = vi.fn();

class HeadersPolyfill extends Map<string, string> {
  constructor(init?: Record<string, string>) {
    super();
    if (init) {
      Object.entries(init).forEach(([key, value]) => this.set(key.toLowerCase(), value));
    }
  }
  append(name: string, value: string) {
    this.set(name.toLowerCase(), value);
  }
  get(name: string) {
    return super.get(name.toLowerCase());
  }
}

vi.stubGlobal('Headers', HeadersPolyfill);
vi.stubGlobal('fetch', fetchMock as unknown as typeof fetch);

const BIBCODE = '2024Test0001.0001X';

const getMockContext = () => {
  const setHeader = vi.fn();
  const ctx = {
    params: { id: BIBCODE },
    req: { session: {}, headers: {}, url: `/abs/${BIBCODE}/abstract` },
    res: { setHeader },
    query: {},
    resolvedUrl: `/abs/${BIBCODE}/abstract`,
  } as unknown as GetServerSidePropsContext;
  return { ctx, setHeader };
};

const cacheControlValues = (setHeader: ReturnType<typeof vi.fn>) =>
  setHeader.mock.calls.filter(([name]) => name === 'Cache-Control').map(([, value]) => String(value));

beforeAll(() => {
  server.close();
});

afterAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

beforeEach(() => {
  fetchMock.mockReset();
  bootstrapMock.mockReset();
  bootstrapMock.mockResolvedValue({
    token: {
      access_token: 'token',
      expires_at: `${Math.floor(Date.now() / 1000) + 3600}`,
      anonymous: false,
      username: 'tester',
    },
  });
  process.env.API_HOST_SERVER = 'https://api.example.com';
});

describe('a found abs page composed through the real wrapper', () => {
  test('answers private, no-store and nothing else', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ response: { docs: [{ bibcode: BIBCODE }] } }),
    });
    const { ctx, setHeader } = getMockContext();

    const result = await createAbsGetServerSideProps('abstract')(ctx);

    expect(result).toHaveProperty('props');
    if ('props' in result) {
      expect(result.props).toMatchObject({ ssr: { outcome: 'found' } });
    }
    expect(cacheControlValues(setHeader)).toEqual(['private, no-store']);
  });
});
