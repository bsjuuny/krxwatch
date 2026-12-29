// 공공데이터 시세를 빌드 시점에 받아 public/data/prices.json 으로 저장한다.
// 인증키는 이 스크립트(빌드 PC)에서만 쓰고 브라우저 번들에는 넣지 않는다.
//   node scripts/fetch-prices.mjs            수집 (키 없음·요청 하나라도 실패·건수 부족이면 기존 파일을 둔 채 실패)
//   node scripts/fetch-prices.mjs --verify   빌드 결과(out/)에 키 문자열이 있거나 시세 데이터가 오래됨·부족·0 이면 실패
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_FILE = path.join('data', 'prices.json');
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
// 석유는 LPG 에 거래가 없을 수 있어 3종을 최소로 본다.
// 석유는 경쟁매매가 없는 날 경쟁 가격이 0 으로 온다(2026-12-10 이후 계속). 그날은 협의매매 가격을 쓴다.
const RULES = { gold: { min: 1, price: ['clpr'] }, oil: { min: 3, price: ['wtAvgPrcCptn', 'wtAvgPrcDisc'] } };
const MAX_ZERO_RATIO = 0.25;
// 2026-12-29: 옛 주소(/service/GetGeneralProductInfoService, getGoldPriceInfo)는 HTTP 400 NO_OPENAPI_SERVICE_ERROR 로 답한다.
// V3 는 주소에 /service 가 없고 호출 이름 끝에 _V3 가 붙는다. 응답 항목 이름은 같다.
const BASE_URL = 'https://apis.data.go.kr/1160100/GetGeneralProductInfoService_V3';
const OIL_CATEGORIES = ['휘발유', '경유', '등유', 'LPG'];

// NEXT_PUBLIC_API_KEY 는 옛 .env.local 을 위한 예비 이름. src/ 에서 참조하지 않으므로 번들에 들어가지 않는다.
function keyCandidates(env) {
    return [env.PUBLIC_DATA_KEY, env.NEXT_PUBLIC_API_KEY].filter(Boolean);
}

function safeDecode(value) {
    try { return decodeURIComponent(value); } catch { return value; }
}

async function fetchItems(fetchImpl, key, operation, params) {
    const query = new URLSearchParams({ serviceKey: safeDecode(key), resultType: 'json', pageNo: '1', ...params });
    const res = await fetchImpl(`${BASE_URL}/${operation}?${query}`, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.response?.header?.resultCode !== '00') throw new Error('API 응답 오류');
    const items = data.response?.body?.items?.item;
    if (!items) return [];
    return Array.isArray(items) ? items : [items];
}

export async function collectPrices({ key, fetchImpl = fetch, log = console.warn }) {
    // 오류 메시지에 요청 주소(키 포함)가 섞일 수 있어 종류만 남긴다.
    const reason = (e) => (/^(HTTP \d+|API 응답 오류)$/.test(e.message) ? e.message : e.name);
    let gold = [];
    let failures = 0;
    try {
        gold = (await fetchItems(fetchImpl, key, 'getGoldPriceInfo_V3', { numOfRows: '6' })).map((item) => ({
            type: 'gold',
            itmsNm: String(item?.itmsNm || '금'),
            clpr: String(item?.clpr || '0'),
            fltRt: String(item?.fltRt || '0'),
            basDt: String(item?.basDt || item?.srtnDt || ''),
        }));
    } catch (e) {
        failures += 1;
        log(`[fetch-prices] 금 시세 실패: ${reason(e)}`);
    }

    const oil = (await Promise.all(OIL_CATEGORIES.map(async (oilCtg) => {
        try {
            const [item] = await fetchItems(fetchImpl, key, 'getOilPriceInfo_V3', { numOfRows: '2', oilCtg });
            if (!item) return null;
            return {
                type: 'oil',
                oilCtg: String(item.oilCtg || oilCtg),
                wtAvgPrcCptn: String(item.wtAvgPrcCptn || '0'),
                wtAvgPrcDisc: String(item.wtAvgPrcDisc || '0'),
                trqu: String(item.trqu || '0'),
                basDt: String(item.basDt || item.srtnDt || ''),
            };
        } catch (e) {
            failures += 1;
            log(`[fetch-prices] ${oilCtg} 시세 실패: ${reason(e)}`);
            return null;
        }
    }))).filter(Boolean);

    return { gold, oil, failures };
}

/** 시세 데이터의 문제 목록(비어 있으면 정상). */
export function checkPrices(data, now = Date.now()) {
    const problems = [];
    const age = now - Date.parse(data?.generatedAt);
    if (!(age <= MAX_AGE_MS)) problems.push('수집 시각이 없거나 24시간보다 오래됨');
    for (const [type, { min, price }] of Object.entries(RULES)) {
        const items = Array.isArray(data?.[type]) ? data[type] : [];
        if (items.length < min) {
            problems.push(`${type} ${items.length}건 (최소 ${min}건)`);
            continue;
        }
        const positive = (value) => Number(String(value).replace(/,/g, '')) > 0;
        const bad = items.filter((item) => !price.some((name) => positive(item?.[name]))).length;
        if (bad / items.length > MAX_ZERO_RATIO) problems.push(`${type} 0 또는 숫자가 아닌 값 ${bad}/${items.length}건`);
    }
    return problems;
}

/** dir 아래 파일 중 키 문자열(원문·URL 인코딩·디코딩)을 담은 파일 수. 값은 돌려주지 않는다. */
export function countFilesWithKey(dir, keys) {
    const forms = [...new Set(keys.flatMap((k) => [k, safeDecode(k), encodeURIComponent(safeDecode(k))]))]
        .filter((k) => k.length >= 16);
    if (forms.length === 0 || !fs.existsSync(dir)) return 0;
    let count = 0;
    for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const body = fs.readFileSync(path.join(entry.parentPath, entry.name));
        if (forms.some((form) => body.includes(form))) count += 1;
    }
    return count;
}

async function main() {
    // 환경변수를 읽은 뒤 run() 에 맡긴다.
    try {
        const { loadEnvConfig } = createRequire(import.meta.url)('@next/env');
        loadEnvConfig(ROOT, false, { info: () => {}, error: () => {} });
    } catch {
        console.warn('[fetch-prices] .env 를 읽지 못해 현재 환경변수만 씁니다.');
    }
    process.exitCode = await run({ argv: process.argv.slice(2) });
}

/** 종료 코드를 돌려준다. */
export async function run({ argv = [], env = process.env, root = ROOT, fetchImpl = fetch, log = console } = {}) {
    const keys = keyCandidates(env);

    if (argv.includes('--verify')) {
        const hits = countFilesWithKey(path.join(root, 'out'), keys);
        if (hits > 0) {
            log.error(`[fetch-prices] 빌드 결과 ${hits}개 파일에 인증키가 있습니다. 업로드하지 마세요.`);
            return 1;
        }
        let data = null;
        try { data = JSON.parse(fs.readFileSync(path.join(root, 'out', DATA_FILE), 'utf8')); } catch { /* 아래에서 실패 처리 */ }
        const problems = checkPrices(data);
        if (problems.length > 0) {
            log.error(`[fetch-prices] 빌드 결과의 시세 데이터 문제: ${problems.join(', ')}. 업로드하지 마세요.`);
            return 1;
        }
        log.log('[fetch-prices] 빌드 결과에 인증키 없음, 시세 데이터 정상');
        return 0;
    }

    if (keys.length === 0) {
        log.error('[fetch-prices] PUBLIC_DATA_KEY 없음 — 빌드를 중단합니다.');
        return 1;
    }
    const { failures, ...prices } = await collectPrices({ key: keys[0], fetchImpl, log: (m) => log.warn(m) });
    const data = { generatedAt: new Date().toISOString(), ...prices };
    const problems = checkPrices(data);
    if (failures > 0) problems.unshift(`요청 ${failures}건 실패`);
    if (problems.length > 0) {
        log.error(`[fetch-prices] 수집 실패: ${problems.join(', ')}. 기존 파일은 그대로 두고 빌드를 중단합니다.`);
        return 1;
    }
    const outFile = path.join(root, 'public', DATA_FILE);
    const tmpFile = path.join(root, '.prices.json.tmp');
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(tmpFile, JSON.stringify(data));
    fs.renameSync(tmpFile, outFile);
    log.log(`[fetch-prices] 저장: 금 ${prices.gold.length}건, 석유 ${prices.oil.length}건`);
    return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    await main();
}
