import { describe, expect, test, beforeEach, beforeAll, afterAll, vi } from 'vitest';
import type { GetServerSidePropsContext } from 'next';

import { createAbsGetServerSideProps } from '../absCanonicalization';
import { bootstrap } from '../bootstrap';
import { server } from '@/mocks/server';

vi.mock('../bootstrap', () => ({
  bootstrap: vi.fn(),
}));

vi.mock('@/ssr-utils', () => ({
  composeNextGSSP:
    (fn: (ctx: GetServerSidePropsContext) => Promise<unknown>) =>
    (ctx: GetServerSidePropsContext): Promise<unknown> =>
      fn(ctx),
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

const buildCtx = ({ id, resolvedUrl }: { id: string; resolvedUrl: string }): GetServerSidePropsContext => {
  return {
    params: { id },
    req: {
      url: resolvedUrl,
      headers: {},
    } as unknown as GetServerSidePropsContext['req'],
    res: {
      setHeader: vi.fn(),
    } as unknown as GetServerSidePropsContext['res'],
    resolvedUrl,
    query: {},
  } as GetServerSidePropsContext;
};

beforeAll(() => {
  // disable msw for this suite; we stub fetch manually
  server.close();
});

afterAll(() => {
  // restart msw for other suites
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

describe('createAbsGetServerSideProps', () => {
  test('redirects to canonical bibcode with encoding and preserves query', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        response: { docs: [{ bibcode: 'canonical&/bib' }] },
      }),
    });

    const ctx = buildCtx({
      id: '10.1073/pnas.0504146103',
      resolvedUrl: '/abs/10.1073/pnas.0504146103/abstract?foo=1',
    });

    const gssp = createAbsGetServerSideProps('abstract');
    const result = await gssp(ctx);

    expect(result).toHaveProperty('redirect');
    if ('redirect' in result) {
      expect(result.redirect?.destination).toBe('/abs/canonical%26%2Fbib/abstract?foo=1');
      expect((result.redirect as { statusCode?: number })?.statusCode).toBe(302);
    }
  });

  test('redirects for other views', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        response: { docs: [{ bibcode: 'BIBCODE' }] },
      }),
    });

    const ctx = buildCtx({
      id: 'noncanonical',
      resolvedUrl: '/abs/noncanonical/citations?p=2',
    });

    const gssp = createAbsGetServerSideProps('citations');
    const result = await gssp(ctx);

    expect(result).toHaveProperty('redirect');
    if ('redirect' in result) {
      expect(result.redirect?.destination).toBe('/abs/BIBCODE/citations?p=2');
      expect((result.redirect as { statusCode?: number })?.statusCode).toBe(302);
    }
  });

  test('returns props when identifier is already canonical', async () => {
    const bibcode = 'MATCHING';
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        response: { docs: [{ bibcode }] },
      }),
    });

    const ctx = buildCtx({
      id: bibcode,
      resolvedUrl: `/abs/${bibcode}/abstract`,
    });

    const gssp = createAbsGetServerSideProps('abstract');
    const result = await gssp(ctx);

    expect(result).toHaveProperty('props');
    if ('props' in result) {
      expect(result.props).toHaveProperty('initialDoc');
    }
  });

  test('a found record leaves the wrapper cache header alone instead of making the page shared-cacheable', async () => {
    const bibcode = 'MATCHING';
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        response: { docs: [{ bibcode }] },
      }),
    });

    const ctx = buildCtx({ id: bibcode, resolvedUrl: `/abs/${bibcode}/abstract` });
    const result = await createAbsGetServerSideProps('abstract')(ctx);

    expect(result).toHaveProperty('props');
    if ('props' in result) {
      expect(result.props).toMatchObject({ ssr: { outcome: 'found' } });
    }
    const { setHeader } = ctx.res as unknown as { setHeader: ReturnType<typeof vi.fn> };
    expect(setHeader.mock.calls.filter(([header]) => header === 'Cache-Control')).toEqual([]);
  });

  test('forwards tracing headers to the search API', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        response: { docs: [{ bibcode: 'BIB' }] },
      }),
    });

    const ctx = buildCtx({
      id: 'BIB',
      resolvedUrl: '/abs/BIB/abstract',
    });
    // Simulate lowercase IncomingHttpHeaders (as Node.js delivers them)
    (ctx.req.headers as Record<string, string>) = {
      'x-amzn-trace-id': 'Root=1-abc-def',
      'x-forwarded-for': '10.0.0.1',
    };

    const gssp = createAbsGetServerSideProps('abstract');
    await gssp(ctx);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        headers: expect.objectContaining({
          'X-Amzn-Trace-Id': 'Root=1-abc-def',
          'X-Forwarded-For': '10.0.0.1',
        }),
      }),
    );
  });

  test('tags the canonical lookup with the abs route for the view being rendered', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ response: { docs: [{ bibcode: 'BIB' }] } }),
    });

    const ctx = buildCtx({ id: 'BIB', resolvedUrl: '/abs/BIB/citations' });
    await createAbsGetServerSideProps('citations')(ctx);

    const tag = new URL(String(fetchMock.mock.calls[0][0])).searchParams.get('ui_tag');
    expect(tag).toEqual('search/abstract');
  });

  test('tags the DOI hash-fallback retry as well as the first lookup', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ response: { docs: [] as Array<{ bibcode: string }> } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ response: { docs: [{ bibcode: 'BIB' }] } }) });

    const id = '10.1002/1521-3994(199908)320:4/5<163::AID-ASNA163>3.0.CO;2-';
    await createAbsGetServerSideProps('abstract')(buildCtx({ id, resolvedUrl: `/abs/${id}/abstract` }));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const tags = fetchMock.mock.calls.map((call) => new URL(String(call[0])).searchParams.get('ui_tag'));
    expect(tags).toEqual(['search/abstract', 'search/abstract']);
  });

  test('tags a dynamic view with the same literal as a static one', async () => {
    // ctx.params.format is a raw URL segment and must never reach the tag.
    const resolver = (ctx: GetServerSidePropsContext) =>
      `exportcitation/${encodeURIComponent(String(ctx.params?.format))}`;

    const tagFor = async (format: string) => {
      fetchMock.mockReset();
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () => ({ response: { docs: [{ bibcode: 'BIB' }] } }),
      });
      const ctx = buildCtx({ id: 'BIB', resolvedUrl: `/abs/BIB/exportcitation/${format}` });
      (ctx.params as Record<string, string>).format = format;
      await createAbsGetServerSideProps(resolver)(ctx);
      return new URL(String(fetchMock.mock.calls[0][0])).searchParams.get('ui_tag');
    };

    expect(await tagFor('bibtex')).toEqual('search/abstract');
    expect(await tagFor('%3Cgarbage%3E')).toEqual('search/abstract');
  });

  test('does not redirect when no docs are returned', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        response: { docs: [] as Array<{ bibcode: string }> },
      }),
    });

    const ctx = buildCtx({
      id: 'missing',
      resolvedUrl: '/abs/missing/abstract',
    });

    const gssp = createAbsGetServerSideProps('abstract');
    const result = await gssp(ctx);

    expect(result).not.toHaveProperty('redirect');
    expect(result).toHaveProperty('props');
  });

  test('retries with # appended for DOIs when not found and redirects to canonical bibcode', async () => {
    // DOIs like 10.1002/...3.0.CO;2-# end with '#', which browsers strip as a URL
    // fragment when the character is not percent-encoded. The fallback detects this
    // by retrying with '#' appended (DOIs only) and redirecting to the canonical bibcode URL.
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ response: { docs: [] as Array<{ bibcode: string }> } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ response: { docs: [{ bibcode: '1999AN....320..163H' }] } }),
      });

    const ctx = buildCtx({
      id: '10.1002/1521-3994(199908)320:4/5<163::AID-ASNA163>3.0.CO;2-',
      resolvedUrl: '/abs/10.1002/1521-3994(199908)320:4/5<163::AID-ASNA163>3.0.CO;2-/abstract',
    });

    const gssp = createAbsGetServerSideProps('abstract');
    const result = await gssp(ctx);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toHaveProperty('redirect');
    if ('redirect' in result) {
      expect(result.redirect?.destination).toBe('/abs/1999AN....320..163H/abstract');
      expect((result.redirect as { statusCode?: number })?.statusCode).toBe(302);
    }
  });

  test('does not retry with # for non-DOI identifiers', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ response: { docs: [] as Array<{ bibcode: string }> } }),
    });

    const ctx = buildCtx({
      id: '2024ApJ...123..456X',
      resolvedUrl: '/abs/2024ApJ...123..456X/abstract',
    });

    const gssp = createAbsGetServerSideProps('abstract');
    const result = await gssp(ctx);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).not.toHaveProperty('redirect');
    expect(result).toHaveProperty('props');
  });

  test('found outcome carries ssr:found and the queryId used for the cache', async () => {
    const bibcode = 'CANONICAL';
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ response: { docs: [{ bibcode }] } }),
    });

    const ctx = buildCtx({ id: bibcode, resolvedUrl: `/abs/${bibcode}/abstract` });
    const result = await createAbsGetServerSideProps('abstract')(ctx);

    expect(result).toHaveProperty('props');
    if ('props' in result) {
      expect(result.props).toMatchObject({ ssr: { outcome: 'found' }, queryId: bibcode });
    }
  });

  test('confirmed empty result returns ssr:not-found and marks the response non-cacheable', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ response: { docs: [] as Array<{ bibcode: string }> } }),
    });

    const ctx = buildCtx({ id: '2024ApJ...123..456X', resolvedUrl: '/abs/2024ApJ...123..456X/abstract' });
    const result = await createAbsGetServerSideProps('abstract')(ctx);

    expect(result).toHaveProperty('props');
    if ('props' in result) {
      expect(result.props).toMatchObject({ ssr: { outcome: 'not-found' } });
    }
    // Negatives must override the wrapper's shared cache header (setHeader replaces).
    expect((ctx.res as unknown as { setHeader: ReturnType<typeof vi.fn> }).setHeader).toHaveBeenCalledWith(
      'Cache-Control',
      'no-store',
    );
    expect((ctx.res as unknown as { setHeader: ReturnType<typeof vi.fn> }).setHeader).not.toHaveBeenCalledWith(
      'Cache-Control',
      expect.stringContaining('s-maxage'),
    );
  });

  test('non-retryable upstream 404 is classified as an error, not not-found, and is non-cacheable', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 404, statusText: 'Not Found', json: async () => ({}) });

    const ctx = buildCtx({ id: 'BIB', resolvedUrl: '/abs/BIB/abstract' });
    const result = await createAbsGetServerSideProps('abstract')(ctx);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).toHaveProperty('props');
    if ('props' in result) {
      expect(result.props).toMatchObject({
        ssr: { outcome: 'error', statusCode: 404 },
        initialDoc: null,
        isAuthenticated: true,
      });
    }
    expect((ctx.res as unknown as { setHeader: ReturnType<typeof vi.fn> }).setHeader).toHaveBeenCalledWith(
      'Cache-Control',
      'no-store',
    );
  });

  test('retries a transient 503 during SSR and recovers to a found record', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: false, status: 503, statusText: 'Unavailable', json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ response: { docs: [{ bibcode: 'BIB' }] } }) });

    const ctx = buildCtx({ id: 'BIB', resolvedUrl: '/abs/BIB/abstract' });
    const result = await createAbsGetServerSideProps('abstract')(ctx);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toHaveProperty('props');
    if ('props' in result) {
      expect(result.props).toMatchObject({ ssr: { outcome: 'found' } });
    }
  });

  test('a thrown fetch is classified as a 500 error', async () => {
    fetchMock.mockRejectedValue(new Error('boom'));

    const ctx = buildCtx({ id: 'BIB', resolvedUrl: '/abs/BIB/abstract' });
    const result = await createAbsGetServerSideProps('abstract')(ctx);

    expect(result).toHaveProperty('props');
    if ('props' in result) {
      expect(result.props).toMatchObject({ ssr: { outcome: 'error', statusCode: 500 }, isAuthenticated: true });
    }
  });
});
