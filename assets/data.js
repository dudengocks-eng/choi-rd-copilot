window.CERAKO_CONFIG = {
  appName: "CHOI's R&D Copilot",
  datasetUrl: "/assets/recipes.full.json",
  materialsDatasetUrl: "/assets/materials.full.json",
  aiSearchEndpoint: "/api/ai-search",
  sessionKey: "cerako_auth_session_v1",
  sessionHours: 12,
  allowedLoginEmail: "dudengocks@gmail.com",
  initialLoginPassword: "0000",
  passwordHashSha256: "9af15b336e6a9619928537df30b2e6a2376569fcf9d7e773eccede65606529a0",
  protectedPages: [
    "search.html",
    "additive-studio.html",
    "results.html",
    "detail.html",
    "compare.html",
    "experiment-log.html"
  ],
  searchAxes: [
    { key: "material", label: "원료별 검색", desc: "목표 물성 -> 후보 원료 -> 관련 레시피" },
    { key: "ai", label: "AI 검색", desc: "추천형 검색 보조" },
    { key: "composite", label: "복합재 검색", desc: "제품/물성/키워드 직접 검색" }
  ],
  materialGoalDefs: [
    { key: "flexibility", label: "유연성", keywords: ["유연", "인성", "탄성", "균열 저감", "ductile"], facets: ["fiber", "bio_hybrid", "surface_modifier"] },
    { key: "lightweight", label: "경량성", keywords: ["경량", "저밀도", "기공", "발포", "foam"], facets: ["foaming", "byproduct", "bio_hybrid"] },
    { key: "fire_resistance", label: "내화성", keywords: ["내화", "고온", "열 안정", "thermal stability", "refractory"], facets: ["functional_inorganic", "binder", "flame"] },
    { key: "flame_retardant", label: "난연성", keywords: ["난연", "방염", "화염 지연", "retardant"], facets: ["flame", "functional_inorganic", "coating"] },
    { key: "water_resistance", label: "내수성", keywords: ["내수", "흡수 저감", "발수", "방수", "water resistance"], facets: ["coating", "surface_modifier", "binder"] },
    { key: "acid_resistance", label: "내산성", keywords: ["내산", "산 저항", "acid resistance", "chemical resistance"], facets: ["functional_inorganic", "surface_modifier", "binder"] },
    { key: "surface_hardness", label: "표면경도", keywords: ["경도", "마모", "내스크래치", "hardness"], facets: ["hardness", "coating", "functional_inorganic"] },
    { key: "insulation", label: "단열성", keywords: ["단열", "열전도도 저감", "insulation", "thermal"], facets: ["foaming", "fiber", "bio_hybrid"] },
    { key: "adsorption", label: "흡착성", keywords: ["흡착", "비표면적", "기공", "adsorption", "sorption"], facets: ["functional_inorganic", "byproduct", "bio_hybrid"] },
    { key: "high_strength", label: "고강도", keywords: ["고강도", "압축 강도", "강도 향상", "strength"], facets: ["binder", "fiber", "functional_inorganic"] }
  ],
  additiveFocusFacets: [
    { key: "foaming", label: "발포제" },
    { key: "fiber", label: "섬유보강재" },
    { key: "bio_hybrid", label: "유연성/가소성 부여 물질" },
    { key: "flame", label: "난연/내화 보조물질" },
    { key: "hardness", label: "경도향상 물질" },
    { key: "surface_modifier", label: "표면개질제" },
    { key: "coating", label: "코팅 원료" },
    { key: "functional_inorganic", label: "기능성 무기질" },
    { key: "byproduct", label: "바이오 하이브리드/부산물 기반 보조 물질" }
  ],
  aiPersonas: [
    {
      key: "geopolymer_expert",
      label: "지오폴리머 재료 전문가",
      focus: "반응성/재료 적합성 관점에서 추천 근거 구성"
    },
    {
      key: "reproducibility_reviewer",
      label: "배합 재현성 검토자",
      focus: "재현 가능성(A/B 분류, 누락 필드, SOP 충실도) 검토"
    },
    {
      key: "product_selector",
      label: "제품화 관점 선별자",
      focus: "목표제품/목표물성 적합도 중심 우선순위 추천"
    },
    {
      key: "failure_analyst",
      label: "실패 원인 분석자",
      focus: "리스크/실패패턴 기반 주의 레시피 및 개선 제안"
    }
  ],
  recommendationKinds: [
    { key: "recommended", label: "추천 레시피" },
    { key: "similar", label: "비슷한 레시피" },
    { key: "alternative", label: "대체 레시피" },
    { key: "caution", label: "주의가 필요한 레시피" }
  ],
  materialFacetDefs: [
    { key: "byproduct", label: "부산물별", keywords: ["byproduct", "slag", "ash", "폐", "부산물", "residue"] },
    { key: "foaming", label: "발포제별", keywords: ["foaming", "blowing", "foam", "발포"] },
    { key: "activator", label: "활성화제별", keywords: ["activator", "alkali", "alkaline", "수산화", "활성화"] },
    { key: "binder", label: "바인더별", keywords: ["binder", "cement", "결합재", "바인더"] },
    { key: "functional_inorganic", label: "기능성 무기질", keywords: ["mineral", "inorganic", "silica", "alumina", "무기"] },
    { key: "bio_hybrid", label: "바이오 하이브리드", keywords: ["bio", "cellulose", "chitosan", "lignin", "starch", "바이오"] },
    { key: "coating", label: "코팅원료", keywords: ["coating", "silane", "resin", "코팅"] },
    { key: "hardness", label: "경도향상 원료", keywords: ["hardness", "hardener", "경도"] },
    { key: "flame", label: "난연원료", keywords: ["flame", "fire", "retardant", "난연"] },
    { key: "fiber", label: "섬유보강재", keywords: ["fiber", "fibre", "reinforcement", "섬유", "보강재"] },
    { key: "surface_modifier", label: "표면개질제", keywords: ["surface", "modifier", "treatment", "개질"] }
  ]
};

window.additiveEffectDB = {
  "PVA fiber": {
    effects: ["균열 저감", "인성 증가"],
    risks: ["내열성 저하"]
  },
  "Basalt fiber": {
    effects: ["내열성 강화", "인장강도 증가"],
    risks: ["분산 어려움"]
  },
  "Sodium polyacrylate": {
    effects: ["수분 유지", "슬럼프 개선"],
    risks: ["과량 시 강도 저하"]
  },
  "Carbon nanotube": {
    effects: ["전도성", "강도 증가"],
    risks: ["가격 높음"]
  },
  "Plant fiber": {
    effects: ["경량화", "균열 제어"],
    risks: ["내수성 저하"]
  }
};
