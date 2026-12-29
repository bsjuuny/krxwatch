# 🚀 KRX Watch (금·석유 시세 대시보드) 개발자 가이드

안녕하세요! 이 프로젝트는 공공데이터포털의 금 시세와 석유 시세를 가져와 보여주는 대시보드입니다.

> ⚠️ **먼저 확인하세요**: 이 저장소에는 `package.json`이 없습니다(디스크에도 없고 git 이력에도 없음 — 유실된 것으로 보임). `npm install`/`npm run dev`가 바로 동작하지 않습니다. `next.config.ts`/`tsconfig.json`/`postcss.config.mjs`와 실제 소스(`axios` 사용 등)를 근거로 `package.json`을 먼저 복원해야 합니다. 자세한 내용은 `AGENTS.md`를 참고하세요.

---

## 🏗 시스템 작동 방식

1. **데이터 조회**: `src/utils/api.ts`가 공공데이터포털의 `GetGeneralProductInfoService`(`getGoldPriceInfo`, `getOilPriceInfo`)를 클라이언트에서 직접 호출합니다.
2. **캐싱**: 응답을 `localStorage`에 1시간 캐싱해서 API 호출을 줄입니다. 실패하면 0으로 채운 `MOCK_DATA`로 폴백합니다.
3. **화면**: `src/components/PriceList.tsx`가 금/석유 가격을 정렬된 리스트로 보여줍니다. (물리 엔진 UI 아님 — 아래 참고)

---

## 🛠 주요 명령어

- `npm run dev`: 리스트 화면을 수정하거나 API 로직을 고칠 때 사용하세요.
- `npm run build`: 프로덕션 빌드.

---

## 📁 주요 구성 요소

- `src/app/page.tsx`: 페이지 셸. `PriceList`(동적 임포트, `ssr:false`)와 `DonationPopup`을 렌더링.
- `src/components/PriceList.tsx`: 실제 가격 리스트 UI.
- `src/components/DonationPopup.tsx`: 후원 팝업.
- `src/utils/api.ts`: API 호출 + 캐싱 + mock 폴백.

---

## 🚨 문제 해결 (Troubleshooting)

**Q: `npm install`/`npm run dev`가 안 돼요.**
- A: `package.json`이 없는 게 원인입니다. 코드를 고치기 전에 이것부터 복원하세요.

**Q: 가격이 다 0으로 나와요.**
- A: `NEXT_PUBLIC_API_KEY`가 없거나 공공데이터포털 API가 실패해서 `MOCK_DATA`로 폴백된 상태입니다.

**Q: 주말/새벽에 가격이 안 바뀌어요.**
- A: 공공데이터포털 데이터는 기준일 다음 영업일 오후에 갱신됩니다. 정상 동작입니다.

---

## 참고

과거 버전은 Matter.js 물리 엔진으로 카드가 떨어지고 충돌하는 인터랙티브 UI였습니다(README 구버전 참고). 현재 소스에는 그 코드가 없고 일반 리스트 UI로 바뀌어 있습니다. 물리 엔진 UI를 다시 구현해달라는 요청이 아닌 한, 지금의 리스트 UI가 현재 기준입니다.
