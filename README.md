# 금 & 석유 시세 대시보드

공공데이터포털에서 금 및 석유 시세 데이터를 가져와 리스트로 보여주는 대시보드입니다.

## 🎮 특징

- **빌드 시점 수집**: `npm run build` 때 공공데이터포털에서 금/석유 시세를 받아 `public/data/prices.json` 으로 함께 배포합니다
- **브라우저는 정적 파일만 읽음**: 인증키는 빌드 PC 에만 있고 화면 코드에 넣지 않습니다
- **수집 실패 시 빌드 실패**: 키가 없거나 요청이 실패하면 기존 파일을 둔 채 빌드를 멈춥니다

## 🚀 시작하기

### 1. 의존성 설치

```bash
npm install
```

### 2. 환경 변수 설정

빌드 PC 의 환경변수(또는 git 에 올리지 않는 로컬 환경 파일)에 `PUBLIC_DATA_KEY` 이름으로 공공데이터포털 인증키를 둡니다. `NEXT_PUBLIC_` 으로 시작하는 이름은 화면 코드에 포함될 수 있으므로 새로 쓰지 않습니다.

### 3. 개발 서버 실행

```bash
npm run dev
```

브라우저에서 [http://localhost:3000](http://localhost:3000) 접속

## 📊 API 명세

### 금 시세 (getGoldPriceInfo_V3)
- 종목명 (itmsNm)
- 종가 (clpr)
- 등락률 (fltRt)

### 석유 시세 (getOilPriceInfo_V3)
- 유종 (oilCtg): 휘발유, 경유, 등유, LPG
- 가중평균가격 (wtAvgPrcCptn)
- 거래량 (trqu)

## 🛠 기술 스택

- **Framework**: Next.js (App Router)
- **Styling**: Tailwind CSS
- **데이터 수집**: `scripts/fetch-prices.mjs`
- **Language**: TypeScript

## 📁 프로젝트 구조

```
src/
├── app/
│   ├── layout.tsx      # 레이아웃 컴포넌트
│   ├── page.tsx         # 메인 페이지
│   └── globals.css      # 전역 스타일
├── components/
│   ├── PriceList.tsx     # 가격 리스트 UI
│   └── DonationPopup.tsx # 후원 팝업
└── utils/
    └── api.ts          # 정적 JSON 읽기 + 캐싱
```

## ⚠️ 주의사항

- Node.js 20.9.0 이상이 필요합니다
- 공공데이터포털 API 키가 필요합니다
- 주말/공휴일에는 시세 데이터가 없을 수 있습니다

## 📝 라이선스

MIT License
