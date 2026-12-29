import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { collectPrices, countFilesWithKey, run } from '../scripts/fetch-prices.mjs';

const KEY = 'synthetic+key/0123456789==';

test('src 어디에도 NEXT_PUBLIC_API_KEY 참조와 serviceKey 전송이 없다', () => {
    for (const file of fs.readdirSync('src', { recursive: true })) {
        if (!/\.tsx?$/.test(file)) continue;
        const body = fs.readFileSync(path.join('src', file), 'utf8');
        assert.doesNotMatch(body, /NEXT_PUBLIC_API_KEY|serviceKey/, file);
    }
});

test('수집 결과에는 시세 항목만 담기고 키는 없다', async () => {
    const fetchImpl = async (url) => {
        assert.match(url, /^https:\/\/apis\.data\.go\.kr\//);
        const item = url.includes('getGoldPriceInfo') ? { itmsNm: 'g', clpr: 1 } : { oilCtg: 'o', wtAvgPrcCptn: 2 };
        return { ok: true, json: async () => ({ response: { header: { resultCode: '00' }, body: { items: { item } } } }) };
    };
    const out = await collectPrices({ key: KEY, fetchImpl });
    assert.equal(out.gold.length, 1);
    assert.equal(out.oil.length, 4);
    assert.ok(!JSON.stringify(out).includes(KEY));
});

test('요청 실패 로그에 키가 남지 않는다', async () => {
    const logs = [];
    const fetchImpl = async (url) => { throw new TypeError(`failed ${url}`); };
    const out = await collectPrices({ key: KEY, fetchImpl, log: (m) => logs.push(m) });
    assert.deepEqual(out, { gold: [], oil: [], failures: 5 });
    assert.ok(logs.length > 0);
    assert.ok(!logs.join(' ').includes('synthetic'));
});

test('빌드 결과의 키를 개수로 찾아낸다', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'krx-'));
    fs.writeFileSync(path.join(dir, 'a.js'), `x="${encodeURIComponent(KEY)}"`);
    fs.writeFileSync(path.join(dir, 'b.js'), 'clean');
    assert.equal(countFilesWithKey(dir, [KEY]), 1);
    fs.rmSync(dir, { recursive: true, force: true });
});

const respond = (item) => ({ ok: true, json: async () => ({ response: { header: { resultCode: '00' }, body: { items: item ? { item } : '' } } }) });

const goodFetch = async (url) => respond(url.includes('getGoldPriceInfo')
    ? { itmsNm: 'g', clpr: '100' }
    : { oilCtg: new URL(url).searchParams.get('oilCtg'), wtAvgPrcCptn: '1,600.5' });

const OLD = JSON.stringify({ generatedAt: '2020-01-01T00:00:00Z', gold: [{ clpr: '1' }], oil: [] });

async function withRoot(fn) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'krx-run-'));
    const file = path.join(root, 'public', 'data', 'prices.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, OLD);
    try { await fn(root, file); } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

async function exec(root, fetchImpl, env = { PUBLIC_DATA_KEY: KEY }, argv = []) {
    const lines = [];
    const push = (m) => lines.push(m);
    const code = await run({ argv, env, root, fetchImpl, log: { log: push, warn: push, error: push } });
    return { code, text: lines.join(' ') };
}

test('키가 없으면 실패하고 기존 파일을 유지한다', () => withRoot(async (root, file) => {
    const { code, text } = await exec(root, async () => assert.fail('요청하면 안 됨'), {});
    assert.equal(code, 1);
    assert.match(text, /PUBLIC_DATA_KEY/);
    assert.equal(fs.readFileSync(file, 'utf8'), OLD);
}));

test('전부 실패·일부 실패·건수 부족·0 값이면 실패하고 기존 파일을 유지한다', () => withRoot(async (root, file) => {
    const cases = [
        async (url) => { throw new TypeError(url); },
        async (url) => (url.includes('getGoldPriceInfo') ? { ok: false, status: 500 } : goodFetch(url)),
        async (url) => (url.includes('LPG') ? { ok: false, status: 429 } : goodFetch(url)),
        async (url) => (url.includes('getGoldPriceInfo') ? respond(null) : goodFetch(url)),
        async (url) => (url.includes('getGoldPriceInfo') ? respond({ itmsNm: 'g', clpr: '0' }) : goodFetch(url)),
        // 석유의 경쟁·협의 가격이 둘 다 0
        async (url) => (url.includes('getGoldPriceInfo') ? goodFetch(url) : respond({ oilCtg: 'o', wtAvgPrcCptn: '0', wtAvgPrcDisc: '0' })),
    ];
    for (const fetchImpl of cases) {
        const { code, text } = await exec(root, fetchImpl);
        assert.equal(code, 1);
        assert.ok(!text.includes('synthetic'));
        assert.equal(fs.readFileSync(file, 'utf8'), OLD);
    }
}));

test('정상 수집이면 파일을 교체하고 --verify 가 통과한다', () => withRoot(async (root, file) => {
    assert.equal((await exec(root, goodFetch)).code, 0);
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).oil.length, 4);
    assert.ok(!fs.existsSync(path.join(root, '.prices.json.tmp')));
    fs.cpSync(path.join(root, 'public'), path.join(root, 'out'), { recursive: true });
    assert.equal((await exec(root, goodFetch, {}, ['--verify'])).code, 0);
}));

test('--verify 는 데이터 없음·오래됨·부족·0 값을 거부한다', () => withRoot(async (root) => {
    const verify = async () => (await exec(root, goodFetch, {}, ['--verify'])).code;
    assert.equal(await verify(), 1);
    const out = path.join(root, 'out', 'data', 'prices.json');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const generatedAt = new Date().toISOString();
    const gold = [{ clpr: '100' }];
    const oil = [1, 2, 3].map(() => ({ wtAvgPrcCptn: '10' }));
    for (const bad of [
        { generatedAt: '2020-01-01T00:00:00Z', gold, oil },
        { generatedAt, gold: [], oil },
        { generatedAt, gold, oil: oil.map(() => ({ wtAvgPrcCptn: '0' })) },
    ]) {
        fs.writeFileSync(out, JSON.stringify(bad));
        assert.equal(await verify(), 1);
    }
}));

test('경쟁매매 가격이 0 인 날은 협의매매 가격으로 통과하고, V3 주소와 호출 이름을 쓴다', () => withRoot(async (root, file) => {
    const urls = [];
    const fetchImpl = async (url) => {
        urls.push(url);
        if (url.includes('getGoldPriceInfo')) return goodFetch(url);
        const oilCtg = new URL(url).searchParams.get('oilCtg');
        return oilCtg === 'LPG' ? respond(null) : respond({ oilCtg, wtAvgPrcCptn: '0', wtAvgPrcDisc: '1725.73', trqu: '10' });
    };
    const { code } = await exec(root, fetchImpl);
    assert.equal(code, 0);
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(data.oil.length, 3);
    assert.deepEqual(data.oil.map((item) => [item.wtAvgPrcCptn, item.wtAvgPrcDisc]), Array(3).fill(['0', '1725.73']));
    assert.ok(urls.every((url) => url.startsWith('https://apis.data.go.kr/1160100/GetGeneralProductInfoService_V3/get')));
    assert.ok(urls.every((url) => /\/get(Gold|Oil)PriceInfo_V3\?/.test(url)));
}));
