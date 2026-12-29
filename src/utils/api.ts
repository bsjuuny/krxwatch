// 시세는 빌드 때 scripts/fetch-prices.mjs 가 만든 파일에서 읽는다. 브라우저에는 인증키를 두지 않는다.
const DATA_URL = 'data/prices.json';

// 캐시 설정
const CACHE_KEY_PREFIX = 'commodity_price_cache_';
const CACHE_DURATION = 60 * 60 * 1000; // 1시간 캐시

// 최근 평일 계산 (주말 제외)
function getRecentWeekday(): string {
    const date = new Date();
    date.setDate(date.getDate() - 1); // 하루 전
    const day = date.getDay();
    if (day === 0) date.setDate(date.getDate() - 2);
    else if (day === 6) date.setDate(date.getDate() - 1);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const dayStr = String(date.getDate()).padStart(2, '0');
    return `${year}${month}${dayStr}`;
}

export interface GoldPrice {
    type: 'gold';
    itmsNm: string;
    clpr: string;
    fltRt: string;
    basDt?: string; // 기준일 추가
}

export interface OilPrice {
    type: 'oil';
    oilCtg: string;
    wtAvgPrcCptn: string; // 경쟁매매 가중평균가(거래가 없는 날은 0)
    wtAvgPrcDisc?: string; // 협의매매 가중평균가
    trqu: string;
    basDt?: string; // 기준일 추가
}

export interface ApiError {
    type: 'error';
    message: string;
    code: string;
}

export type PriceData = GoldPrice | OilPrice | ApiError;

// 더미 데이터 (시세 파일이 없을 때 사용)
const MOCK_DATA: PriceData[] = [
    { type: 'gold', itmsNm: '금(99.99K)', clpr: '0', fltRt: '0' },
    { type: 'gold', itmsNm: '금(Mini)', clpr: '0', fltRt: '-0' },
    { type: 'oil', oilCtg: '휘발유', wtAvgPrcCptn: '0', trqu: '0' },
    { type: 'oil', oilCtg: '경유', wtAvgPrcCptn: '0', trqu: '0' },
    { type: 'oil', oilCtg: '등유', wtAvgPrcCptn: '0', trqu: '0' },
    { type: 'oil', oilCtg: 'LPG', wtAvgPrcCptn: '0', trqu: '0' },
];

function checkCache(key: string): unknown | null {
    if (typeof window === 'undefined') return null;
    const cached = localStorage.getItem(CACHE_KEY_PREFIX + key);
    if (!cached) return null;
    try {
        const { data, timestamp } = JSON.parse(cached);
        if (Date.now() - timestamp < CACHE_DURATION) {
            console.log(`✅ [CACHE HIT] ${key} - Using cached data`);
            return data;
        } else {
            console.log(`[CACHE EXPIRED] ${key} - Refetching...`);
            localStorage.removeItem(CACHE_KEY_PREFIX + key);
        }
    } catch (e) {
        console.warn('Cache parsing error', e);
    }
    return null;
}

function setCache(key: string, data: unknown) {
    if (typeof window === 'undefined') return;
    localStorage.setItem(CACHE_KEY_PREFIX + key, JSON.stringify({
        data,
        timestamp: Date.now(),
    }));
}



async function loadPrices(type: 'gold' | 'oil'): Promise<PriceData[]> {
    const cacheKey = `${type}_${getRecentWeekday()}`;
    const cachedData = checkCache(cacheKey);
    if (cachedData) return cachedData as PriceData[];

    try {
        const response = await fetch(DATA_URL, { cache: 'no-cache' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const items = ((await response.json()) as Record<string, PriceData[]>)[type];
        if (!Array.isArray(items) || items.length === 0) {
            return MOCK_DATA.filter(d => d.type === type);
        }
        setCache(cacheKey, items);
        return items;
    } catch (error) {
        console.error(`${type} data load failed:`, error);
        return MOCK_DATA.filter(d => d.type === type);
    }
}

// 시세를 수집한 시각(빌드 시점). 읽지 못하면 0.
export async function fetchGeneratedAt(): Promise<number> {
    try {
        const response = await fetch(DATA_URL, { cache: 'no-cache' });
        return Date.parse((await response.json()).generatedAt) || 0;
    } catch {
        return 0;
    }
}

// 금 시세 조회
export function fetchGoldPrices(): Promise<PriceData[]> {
    return loadPrices('gold');
}

// 석유 시세 조회
export function fetchOilPrices(): Promise<PriceData[]> {
    return loadPrices('oil');
}

export async function fetchAllPrices(): Promise<PriceData[]> {
    try {
        const [goldPrices, oilPrices] = await Promise.all([
            fetchGoldPrices(),
            fetchOilPrices(),
        ]);
        return [...goldPrices, ...oilPrices];
    } catch (error) {
        console.error("Critical API Error, using full mock data", error);
        return MOCK_DATA;
    }
}

// 캐시 강제 초기화 함수
export function clearCommodityCache() {
    if (typeof window === 'undefined') return;
    // 모든 관련 캐시 키 삭제
    const keys = Object.keys(localStorage);
    keys.forEach(key => {
        if (key.startsWith(CACHE_KEY_PREFIX)) {
            localStorage.removeItem(key);
        }
    });
    console.log('🧹 [CACHE CLEARED] Manual cache reset');
}
