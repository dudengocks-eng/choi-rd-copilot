(function () {
  "use strict";

  var WEIGHTS = {
    binder_type: 0.30,
    activator_type: 0.25,
    materials_overlap: 0.20,
    fiber_present: 0.10,
    organic_modifier: 0.10,
    target_property: 0.05,
  };

  var PROPERTY_GROUPS = [
    { key: "flexibility", label: "유연성", kws: ["유연", "flex", "ductile", "연성", "인성"] },
    { key: "water_resistance", label: "내수성", kws: ["내수", "water", "발수", "방수", "흡수"] },
    { key: "lightweight", label: "경량성", kws: ["경량", "lightweight", "저밀도", "발포", "foam"] },
    { key: "insulation", label: "단열성", kws: ["단열", "insulation", "열전도"] },
    { key: "high_strength", label: "고강도", kws: ["고강도", "strength", "강도", "압축"] },
    { key: "fire_resistance", label: "내화/난연", kws: ["내화", "난연", "flame", "fire"] },
    { key: "acid_resistance", label: "내산성", kws: ["내산", "acid", "chemical"] },
    { key: "surface_hardness", label: "표면경도", kws: ["경도", "hardness", "스크래치"] },
    { key: "adsorption", label: "흡착성", kws: ["흡착", "adsorption", "sorption"] },
  ];

  var BINDER_RULES = [
    { key: "mk_geopolymer", label: "MK geopolymer", kws: ["metakaolin", "mk"] },
    { key: "flyash_geopolymer", label: "Fly ash geopolymer", kws: ["fly ash", "fa "] },
    { key: "slag_geopolymer", label: "Slag geopolymer", kws: ["slag", "gbs", "gbfs"] },
    { key: "opc_cement", label: "OPC cement", kws: ["opc", "cement", "시멘트"] },
    { key: "hybrid_alkali", label: "Hybrid alkali binder", kws: ["alkali", "geopolymer", "알칼리"] },
  ];

  var ACTIVATOR_RULES = [
    { key: "waterglass", label: "Sodium Silicate", kws: ["sodium silicate", "water glass", "규산나트륨"] },
    { key: "naoh", label: "NaOH", kws: ["naoh", "sodium hydroxide", "수산화나트륨"] },
    { key: "koh", label: "KOH", kws: ["koh", "potassium hydroxide", "수산화칼륨"] },
    { key: "kaab", label: "KAAB", kws: ["kaab", "alkali activator"] },
  ];

  var ORGANIC_MODIFIER_RULES = [
    { key: "pva", label: "PVA", kws: ["pva", "polyvinyl alcohol", "폴리비닐 알코올"] },
    { key: "acrylic_latex", label: "Acrylic latex", kws: ["acrylic latex", "styrene acrylic", "acrylic"] },
    { key: "glycerol", label: "Glycerol", kws: ["glycerol", "글리세롤"] },
    { key: "pdms", label: "PDMS", kws: ["pdms", "silicone oil", "실리콘"] },
    { key: "epoxy", label: "Epoxy", kws: ["epoxy", "에폭시"] },
  ];

  var FILLER_EXCLUDE = {
    metakaolin: 1,
    "fly ash": 1,
    slag: 1,
    "sodium silicate": 1,
    naoh: 1,
    koh: 1,
    kaab: 1,
    water: 1,
  };

  function norm(v) {
    return String(v || "").trim();
  }

  function lower(v) {
    return norm(v).toLowerCase();
  }

  function uniq(arr) {
    var out = [];
    var seen = {};
    (arr || []).forEach(function (x) {
      var k = lower(x);
      if (!k || seen[k]) return;
      seen[k] = true;
      out.push(norm(x));
    });
    return out;
  }

  function splitTokens(raw) {
    return uniq(String(raw || "")
      .replace(/[|/;,]/g, ",")
      .split(",")
      .map(function (x) { return norm(x); })
      .filter(Boolean));
  }

  function matchRule(text, rules) {
    var s = lower(text);
    for (var i = 0; i < rules.length; i += 1) {
      var row = rules[i];
      for (var j = 0; j < row.kws.length; j += 1) {
        if (s.indexOf(lower(row.kws[j])) >= 0) return row.label;
      }
    }
    return "";
  }

  function boolGuess(text, kws) {
    var s = lower(text);
    return (kws || []).some(function (k) { return s.indexOf(lower(k)) >= 0; });
  }

  function propertyGroupLabel(raw) {
    var s = lower(raw);
    for (var i = 0; i < PROPERTY_GROUPS.length; i += 1) {
      var g = PROPERTY_GROUPS[i];
      if (g.kws.some(function (k) { return s.indexOf(lower(k)) >= 0; })) return g.label;
    }
    return norm(raw) || "-";
  }

  function propertyGroupKey(raw) {
    var s = lower(raw);
    for (var i = 0; i < PROPERTY_GROUPS.length; i += 1) {
      var g = PROPERTY_GROUPS[i];
      if (g.kws.some(function (k) { return s.indexOf(lower(k)) >= 0; })) return g.key;
    }
    return "general";
  }

  function recipeText(recipe) {
    var r = recipe || {};
    var materialHits = Array.isArray(r.materialHits) ? r.materialHits : [];
    var materialText = materialHits.map(function (m) {
      return [
        m.materialId,
        m.standardName,
        m.aliases,
        m.roles,
        m.categoryTags,
      ].join(" ");
    }).join(" ");
    return [
      r.code,
      r.title,
      r.targetProduct,
      r.targetProperty,
      r.keyIngredientsRaw,
      r.ingredientsRaw,
      r.formulationRaw,
      r.formulation1kg,
      r.processSopRaw,
      materialText,
    ].join(" ").toLowerCase();
  }

  function recipeMaterialSet(recipe) {
    var r = recipe || {};
    var rows = [];
    if (Array.isArray(r.materialHits) && r.materialHits.length) {
      rows = r.materialHits.map(function (m) {
        return norm(m.materialId || m.standardName || "");
      }).filter(Boolean);
    } else {
      rows = splitTokens((r.keyIngredientsRaw || "") + "," + (r.ingredientsRaw || ""));
    }
    return uniq(rows.map(function (x) { return lower(x); }));
  }

  function inferFillerSet(recipe, fullText, materialSet) {
    var mset = materialSet || [];
    var keep = mset.filter(function (x) { return !FILLER_EXCLUDE[x]; });
    if (keep.length) return keep.slice(0, 6);
    var txtTokens = splitTokens(fullText).map(function (x) { return lower(x); });
    var out = txtTokens.filter(function (x) {
      if (x.length < 3) return false;
      if (FILLER_EXCLUDE[x]) return false;
      return /(ash|powder|sand|silica|alumina|fiber|filler|분말|재|모래)/.test(x);
    });
    return uniq(out).slice(0, 6);
  }

  function computeRecipeVector(recipe) {
    var r = recipe || {};
    var meta = r.analysisMeta && typeof r.analysisMeta === "object" ? r.analysisMeta : {};
    var txt = recipeText(r);
    var materialSet = recipeMaterialSet(r);
    var binderType = norm(meta.binder_type || "") || matchRule(txt, BINDER_RULES) || "-";
    var activatorType = norm(meta.activator_type || "") || matchRule(txt, ACTIVATOR_RULES) || "-";
    var organicModifier = norm(meta.organic_modifier || "") || matchRule(txt, ORGANIC_MODIFIER_RULES) || "-";
    var targetPropertyRaw = norm(meta.target_property || r.targetProperty || "");
    var targetProperty = propertyGroupLabel(targetPropertyRaw);
    var fiberPresent = typeof meta.fiber_present === "boolean"
      ? meta.fiber_present
      : boolGuess(txt, ["fiber", "fibre", "섬유", "pva fiber", "glass fiber", "carbon fiber"]);
    var fillerSet = Array.isArray(meta.filler_set) && meta.filler_set.length
      ? uniq(meta.filler_set.map(norm).filter(Boolean).map(function (x) { return lower(x); }))
      : inferFillerSet(r, txt, materialSet);
    return {
      binder_type: binderType,
      activator_type: activatorType,
      filler_set: fillerSet,
      fiber_present: !!fiberPresent,
      organic_modifier: organicModifier,
      target_property: targetProperty,
      target_property_key: propertyGroupKey(targetPropertyRaw || targetProperty),
      materials_set: materialSet,
    };
  }

  function categoricalSimilarity(a, b) {
    var x = lower(a);
    var y = lower(b);
    if (!x || !y || x === "-" || y === "-") return 0;
    if (x === y) return 1;
    if (x.indexOf(y) >= 0 || y.indexOf(x) >= 0) return 0.65;
    return 0;
  }

  function jaccard(setA, setB) {
    var a = uniq((setA || []).map(function (x) { return lower(x); }).filter(Boolean));
    var b = uniq((setB || []).map(function (x) { return lower(x); }).filter(Boolean));
    if (!a.length || !b.length) return 0;
    var map = {};
    var inter = 0;
    a.forEach(function (x) { map[x] = 1; });
    b.forEach(function (x) { if (map[x]) inter += 1; });
    var union = uniq(a.concat(b)).length;
    return union ? inter / union : 0;
  }

  function targetSimilarity(v1, v2) {
    var k1 = lower(v1.target_property_key || v1.target_property);
    var k2 = lower(v2.target_property_key || v2.target_property);
    if (!k1 || !k2) return 0;
    if (k1 === k2) return 1;
    return categoricalSimilarity(v1.target_property, v2.target_property);
  }

  function similarityBreakdown(r1, r2) {
    var v1 = computeRecipeVector(r1);
    var v2 = computeRecipeVector(r2);
    var binder = categoricalSimilarity(v1.binder_type, v2.binder_type);
    var activator = categoricalSimilarity(v1.activator_type, v2.activator_type);
    var overlap = jaccard(v1.materials_set, v2.materials_set);
    var fiber = v1.fiber_present === v2.fiber_present ? 1 : 0;
    var organic = categoricalSimilarity(v1.organic_modifier, v2.organic_modifier);
    var target = targetSimilarity(v1, v2);
    var score = (binder * WEIGHTS.binder_type)
      + (activator * WEIGHTS.activator_type)
      + (overlap * WEIGHTS.materials_overlap)
      + (fiber * WEIGHTS.fiber_present)
      + (organic * WEIGHTS.organic_modifier)
      + (target * WEIGHTS.target_property);
    if (!Number.isFinite(score)) score = 0;
    if (score < 0) score = 0;
    if (score > 1) score = 1;
    return {
      score: score,
      components: {
        binder_type: binder,
        activator_type: activator,
        materials_overlap: overlap,
        fiber_present: fiber,
        organic_modifier: organic,
        target_property: target,
      },
      vector1: v1,
      vector2: v2,
    };
  }

  function calculateRecipeSimilarity(r1, r2) {
    return similarityBreakdown(r1, r2).score;
  }

  function findSimilarRecipes(targetRecipe, allRecipes, opts) {
    var cfg = opts || {};
    var limit = Math.max(1, Number(cfg.limit || 5));
    var threshold = Math.max(0, Number(cfg.threshold == null ? 0.6 : cfg.threshold));
    var target = targetRecipe || null;
    if (!target || !target.code) return [];
    var rows = Array.isArray(allRecipes) ? allRecipes : [];
    var out = [];
    rows.forEach(function (row) {
      if (!row || !row.code || row.code === target.code) return;
      var hit = similarityBreakdown(target, row);
      if (hit.score < threshold) return;
      out.push({
        recipe: row,
        code: row.code,
        title: row.title || "",
        score: Number(hit.score.toFixed(4)),
        components: hit.components,
      });
    });
    out.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return String(a.code || "").localeCompare(String(b.code || ""));
    });
    return out.slice(0, limit);
  }

  var ADDITIVE_RULES = {
    flexibility: [
      { strategy: "Conservative", additive: "PVA", effect: "균열 저감 및 유연성 보강", risk: "low", difficulty: "easy" },
      { strategy: "Balanced", additive: "Acrylic latex", effect: "유연성/접착 균형 개선", risk: "medium", difficulty: "medium" },
      { strategy: "Aggressive", additive: "Glycerol", effect: "연성 증가 및 취성 저감", risk: "medium", difficulty: "hard" },
    ],
    water_resistance: [
      { strategy: "Conservative", additive: "PDMS", effect: "표면 발수성 증가", risk: "low", difficulty: "easy" },
      { strategy: "Balanced", additive: "Silane", effect: "표면개질로 흡수 저감", risk: "medium", difficulty: "medium" },
      { strategy: "Aggressive", additive: "Styrene-acrylic", effect: "치밀화 기반 내수성 강화", risk: "medium", difficulty: "hard" },
    ],
    lightweight: [
      { strategy: "Conservative", additive: "Hydrogen Peroxide", effect: "저함량 발포로 밀도 저감", risk: "medium", difficulty: "medium" },
      { strategy: "Balanced", additive: "Aluminum Powder", effect: "발포량 확대 기반 경량화", risk: "high", difficulty: "hard" },
      { strategy: "Aggressive", additive: "Hollow Microsphere", effect: "저밀도 충전으로 경량/단열 동시 강화", risk: "high", difficulty: "hard" },
    ],
    insulation: [
      { strategy: "Conservative", additive: "Hollow Microsphere", effect: "열전도 저감", risk: "medium", difficulty: "medium" },
      { strategy: "Balanced", additive: "Perlite", effect: "기공 구조 기반 단열 보강", risk: "medium", difficulty: "medium" },
      { strategy: "Aggressive", additive: "Foaming agent", effect: "고기공화로 단열 극대화", risk: "high", difficulty: "hard" },
    ],
    high_strength: [
      { strategy: "Conservative", additive: "Silica fume", effect: "치밀화로 압축강도 보강", risk: "low", difficulty: "easy" },
      { strategy: "Balanced", additive: "Basalt fiber", effect: "균열 저감 및 강도 균형 개선", risk: "medium", difficulty: "medium" },
      { strategy: "Aggressive", additive: "Nano-silica", effect: "미세구조 강화", risk: "high", difficulty: "hard" },
    ],
    fire_resistance: [
      { strategy: "Conservative", additive: "Aluminum Trihydrate", effect: "난연 보조", risk: "low", difficulty: "easy" },
      { strategy: "Balanced", additive: "Magnesium Hydroxide", effect: "고온 안정성 보강", risk: "medium", difficulty: "medium" },
      { strategy: "Aggressive", additive: "Boron compound", effect: "내화/난연 성능 고도화", risk: "high", difficulty: "hard" },
    ],
    general: [
      { strategy: "Conservative", additive: "Silica fume", effect: "기본 치밀화 보강", risk: "low", difficulty: "easy" },
      { strategy: "Balanced", additive: "PVA", effect: "균열 안정화", risk: "medium", difficulty: "medium" },
      { strategy: "Aggressive", additive: "Functional additive", effect: "목표 물성 최적화 탐색", risk: "high", difficulty: "hard" },
    ],
  };

  function recommendAdditives(recipe) {
    var v = computeRecipeVector(recipe || {});
    var key = v.target_property_key || "general";
    var list = ADDITIVE_RULES[key] || ADDITIVE_RULES.general;
    return list.map(function (row) {
      return {
        strategy: row.strategy,
        additive: row.additive,
        effect: row.effect,
        risk: row.risk,
        difficulty: row.difficulty,
        targetProperty: v.target_property,
      };
    });
  }

  window.CERAKO_RECIPE_SIMILARITY = {
    version: "n38",
    weights: Object.assign({}, WEIGHTS),
    computeRecipeVector: computeRecipeVector,
    calculateRecipeSimilarity: calculateRecipeSimilarity,
    findSimilarRecipes: findSimilarRecipes,
    recommendAdditives: recommendAdditives,
  };
}());
