import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

type QueryRecord = {
  table: string;
  columns: string;
  filters: Array<[string, unknown]>;
};

const queries: QueryRecord[] = [];
const rpcCalls: Array<{ name: string; args: Record<string, unknown> }> = [];

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SECRET_KEY = 'test-service-key';
process.env.RAPOR_ACCESS_CODE_PEPPER = 'test-pepper';

let mockMemberRow: Record<string, unknown> | null = {
  member_code: 'RTP_2026_048',
  release_code: 'RTP_2026',
  name: 'Active Member',
  unit: 'RISTEK',
  jabatan: 'Anggota Muda',
  rapor_releases: { status: 'published', is_active: true },
};

const integrationClient = {
  from(table: string) {
    let columns = '';
    const filters: Array<[string, unknown]> = [];
    const builder = {
      select(value: string) {
        columns = value;
        return builder;
      },
      eq(column: string, value: unknown) {
        filters.push([column, value]);
        return builder;
      },
      async maybeSingle() {
        queries.push({ table, columns, filters: [...filters] });
        if (table === 'rapor_access_codes') {
          return {
            data: { member_code: 'RTP_2026_048', release_code: 'RTP_2026' },
            error: null,
          };
        }
        if (table === 'rapor_members') {
          return { data: mockMemberRow, error: null };
        }
        return { data: null, error: null };
      },
    };
    return builder;
  },
  async rpc(name: string, args: Record<string, unknown>) {
    rpcCalls.push({ name, args });
    return {
      data: {
        profile_id: 'profile-1',
        member_id: 'member-1',
        full_name: 'Active Member',
        bidang_biro: 'Bidang Riset dan Teknologi (RISTEK)',
        link_status: 'linked_exact',
      },
      error: null,
    };
  },
};

mock.module('next/cache', {
  namedExports: { revalidatePath: () => undefined },
});

mock.module('@supabase/supabase-js', {
  namedExports: { createClient: () => integrationClient },
});

mock.module('@/lib/supabase/server', {
  namedExports: {
    createClient: async () => ({
      auth: {
        getUser: async () => ({
          data: { user: { id: 'auth-user-1' } },
          error: null,
        }),
      },
    }),
  },
});

const { linkProfileWithRaporCode } = await import('../../src/lib/actions/raporIdentity');

test('Rapor codes link only when the release is published and active (aligned with Halo PSDM)', async () => {
  queries.length = 0;
  rpcCalls.length = 0;
  mockMemberRow = {
    member_code: 'RTP_2026_048',
    release_code: 'RTP_2026',
    name: 'Active Member',
    unit: 'RISTEK',
    jabatan: 'Anggota Muda',
    rapor_releases: { status: 'published', is_active: true },
  };

  const result = await linkProfileWithRaporCode('active-code');

  assert.equal(result.success, true);
  const memberQuery = queries.find((query) => query.table === 'rapor_members');
  assert.ok(memberQuery);
  assert.match(memberQuery.columns, /rapor_releases!inner\(status, is_active\)/);
  assert.deepEqual(memberQuery.filters, [
    ['member_code', 'RTP_2026_048'],
    ['release_code', 'RTP_2026'],
    ['rapor_releases.status', 'published'],
    ['rapor_releases.is_active', true],
  ]);
  assert.equal(rpcCalls[0]?.name, 'link_arsc_account_from_reference');
  assert.equal(rpcCalls[0]?.args.p_release_code, 'RTP_2026');
});

test('staging or inactive Rapor codes are rejected before calling link RPC', async () => {
  queries.length = 0;
  rpcCalls.length = 0;
  mockMemberRow = null;

  const result = await linkProfileWithRaporCode('staging-code');

  assert.equal(result.success, false);
  if (!result.success) {
    assert.match(result.error, /belum aktif atau belum dipublikasikan/i);
  }
  assert.equal(rpcCalls.length, 0);
});
