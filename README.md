# UI MVP (N17 Rebuild)

## What this includes
- Home page (연구 목적 안내 + 최근 작업 + 비밀번호 게이트)
- Password-gated internal routes (search/results/detail/compare/experiment-log)
- 3-axis search:
  - 복합재 검색 (물성/목표제품/키워드)
  - 원료별 검색 (11개 카테고리)
  - AI 검색 (근거 레시피 텍스트 매칭)
- Result counts always visible:
  - 기본 검색 대상 수(A: 완전+승격)
  - 부분 누락 포함 총 검색 대상 수(A+B)
  - 현재 조건 추출 결과 수
- Two-tier search target:
  - A: 완전 + 승격(B1) 레시피 (기본 검색)
  - B: 부분 누락(B2/B3) 레시피 (체크박스로 포함)
- Recommendation copilot blocks:
  - 추천 레시피 / 비슷한 레시피 / 대체 레시피 / 주의가 필요한 레시피
- Detail/Compare/Experiment flow for reproduction workflow

## How to preview
- Build dataset first:
  - `py ui_mvp/tools/build_recipe_index.py`
- Run local server:
  - `py -m http.server 4173 --directory ui_mvp`
- Open:
  - `http://127.0.0.1:4173/home.html`

## Notes
- Dataset source: `recipe_master/CERAKO_recipe_master_merged_import.jsonl` (825 recipes).
- DB 원문값은 번역하지 않고 UI 라벨만 한국어로 표시합니다.
- MVP 게이트는 비밀번호 기반이며 추후 계정 로그인 구조로 확장할 수 있습니다.
- AI 채팅은 아직 미구현이며, 현재는 규칙 기반 추천 구조 MVP만 포함됩니다.
