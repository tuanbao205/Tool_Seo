import { seal } from '../llm/secret-box';
import { SiteLinksService } from './site-links.service';

type Doc = Record<string, unknown>;

function makeFakeCollection(initial: Doc[] = []) {
  const rows: Doc[] = [...initial];
  const matches = (doc: Doc, filter: Doc) =>
    Object.entries(filter).every(([k, v]) => doc[k] === v);

  return {
    rows,
    createIndex: jest.fn().mockResolvedValue('ok'),
    findOne: jest.fn(async (filter: Doc) => rows.find((r) => matches(r, filter)) ?? null),
    find: jest.fn((filter: Doc = {}) => ({
      sort: () => ({
        toArray: async () => rows.filter((r) => matches(r, filter)),
      }),
      toArray: async () => rows.filter((r) => matches(r, filter)),
    })),
    deleteMany: jest.fn(async (filter: Doc) => {
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        if (matches(rows[i], filter)) rows.splice(i, 1);
      }
      return { deletedCount: 1 };
    }),
    insertMany: jest.fn(async (docs: Doc[]) => {
      rows.push(...docs);
      return { insertedCount: docs.length };
    }),
    updateOne: jest.fn(async (filter: Doc, update: { $set?: Doc }) => {
      const target = rows.find((r) => matches(r, filter));
      if (target && update.$set) Object.assign(target, update.$set);
      return { modifiedCount: target ? 1 : 0 };
    }),
  };
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

describe('SiteLinksService', () => {
  const apiKey = 'test-api-key-1234567890';
  const env = { SITE_URL: 'https://hupuna.com', API_KEY: apiKey } as never;

  function setup(initialSites: Doc[] = []) {
    const sitesCol = makeFakeCollection(initialSites);
    const itemsCol = makeFakeCollection([]);
    const db = {
      collection: (name: string) =>
        name === 'wp_sites' ? sitesCol : itemsCol,
    } as never;
    const catalog = {
      summary: () => ({
        groups: 5,
        products: 20,
        posts: 50,
        pages: 4,
        syncedAt: '2026-12-30T01:00:00.000Z',
      }),
    } as never;
    const service = new SiteLinksService(db, env, catalog);
    return { service, sitesCol, itemsCol };
  }

  it('reuses main catalog for hupuna.com and returns null from linkTargetsForSite', async () => {
    const { service } = setup([
      { _id: 'wps_main', name: 'Hupuna', siteUrl: 'https://hupuna.com', role: 'main' },
    ]);

    expect(service.isMainSiteUrl('https://hupuna.com')).toBe(true);
    expect(service.isMainSiteUrl('https://www.hupuna.com')).toBe(true);
    expect(service.isMainSiteUrl('https://xopnobochang.com')).toBe(false);

    const targets = await service.linkTargetsForSite('https://hupuna.com', ['hộp carton']);
    expect(targets).toBeNull();

    const syncRes = await service.syncSite('wps_main');
    expect(syncRes.usedMainCatalog).toBe(true);
    expect(syncRes.total).toBe(74);
  });

  it('syncs satellite site strictly within its own domain and ignores 404 WooCommerce', async () => {
    const { service } = setup([
      {
        _id: 'wps_xop',
        name: 'Xốp nổ bọc hàng',
        siteUrl: 'https://xopnobochang.com',
        role: 'satellite',
      },
    ]);

    service.fetchImpl = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/wp-json/wp/v2/posts')) {
        return jsonResponse([
          {
            id: 10,
            link: 'https://xopnobochang.com/xop-no-boc-hang-de-vo/',
            title: { rendered: 'Cách dùng xốp nổ bọc hàng dễ vỡ đúng kỹ thuật' },
            excerpt: { rendered: '<p>Hướng dẫn quấn xốp hơi chống sốc.</p>' },
          },
          {
            id: 11,
            link: 'https://hupuna.com/xop-no-khac-domain/',
            title: { rendered: 'Xốp nổ khác domain phải bị loại' },
            excerpt: { rendered: '' },
          },
        ]);
      }
      if (url.includes('/wp-json/wp/v2/pages')) {
        return jsonResponse([]);
      }
      return jsonResponse({ code: 'rest_no_route' }, 404);
    }) as typeof fetch;

    const synced = await service.syncSite('wps_xop');
    expect(synced.usedMainCatalog).toBe(false);
    expect(synced.posts).toBe(1);
    expect(synced.products).toBe(0);

    const targets = await service.linkTargetsForSite('https://xopnobochang.com', [
      'xốp nổ bọc hàng dễ vỡ',
    ]);
    expect(targets).toHaveLength(1);
    expect(targets?.[0].url).toBe('https://xopnobochang.com/xop-no-boc-hang-de-vo');
  });

  it('falls back to Basic Auth using encrypted credentials when public REST API returns 401', async () => {
    const { service } = setup([
      {
        _id: 'wps_priv',
        name: 'Màng PE',
        siteUrl: 'https://mangpebochang.com',
        role: 'satellite',
        credUser: 'admin_pe',
        credPasswordSealed: seal('abcd efgh ijkl', apiKey),
      },
    ]);

    service.fetchImpl = jest.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const headers = (init?.headers ?? {}) as Record<string, string>;
        if (url.includes('/wp-json/wp/v2/posts')) {
          if (!headers.Authorization) {
            return jsonResponse({ code: 'rest_cannot_access' }, 401);
          }
          return jsonResponse([
            {
              id: 5,
              link: 'https://mangpebochang.com/mang-pe-quan-pallet/',
              title: { rendered: 'Màng PE quấn pallet chịu lực tốt' },
              excerpt: { rendered: '<p>Màng PE dày 17-23 mic.</p>' },
            },
          ]);
        }
        return jsonResponse([], 200);
      },
    ) as typeof fetch;

    const synced = await service.syncSite('wps_priv');
    expect(synced.posts).toBe(1);
    const targets = await service.linkTargetsForSite('https://mangpebochang.com', [
      'màng pe quấn pallet',
    ]);
    expect(targets).toHaveLength(1);
    expect(targets?.[0].url).toBe('https://mangpebochang.com/mang-pe-quan-pallet');
  });
});
