(function () {
  "use strict";

  var GOAL_MAP = [
    { key: "flexibility", kws: ["flex", "유연", "ductile", "tough", "연성"] },
    { key: "low_density", kws: ["low density", "lightweight", "경량", "저밀도", "low-density"] },
    { key: "insulation", kws: ["insulation", "thermal", "단열", "열전도"] },
    { key: "water_resistance", kws: ["water", "hydrophobic", "내수", "방수", "흡수저감"] },
    { key: "high_strength", kws: ["strength", "strong", "고강도", "압축"] },
    { key: "fire_resistance", kws: ["fire", "flame", "내화", "난연"] },
    { key: "acid_resistance", kws: ["acid", "chemical", "내산"] },
    { key: "fiber", kws: ["fiber", "fibre", "섬유"] },
  ];

  function norm(v) {
    return String(v || "").trim();
  }

  function lower(v) {
    return norm(v).toLowerCase();
  }

  function clamp(v, lo, hi) {
    var n = Number(v || 0);
    if (!Number.isFinite(n)) n = 0;
    if (n < lo) n = lo;
    if (n > hi) n = hi;
    return n;
  }

  function hasAny(s, kws) {
    var text = lower(s);
    return (kws || []).some(function (k) { return text.indexOf(lower(k)) >= 0; });
  }

  function parseGoalInput(goalText) {
    var txt = lower(goalText || "");
    var out = {
      flexibility: false,
      low_density: false,
      insulation: false,
      water_resistance: false,
      high_strength: false,
      fire_resistance: false,
      acid_resistance: false,
      fiber: false,
      goal_text: norm(goalText || ""),
    };
    GOAL_MAP.forEach(function (row) {
      if (hasAny(txt, row.kws)) out[row.key] = true;
    });
    if (out.flexibility) out.fiber = true;
    if (out.insulation && out.low_density) out.fire_resistance = out.fire_resistance || false;
    return out;
  }

  function buildConstraintProfile(goalMeta) {
    var g = goalMeta || {};
    var targetProperty = g.flexibility
      ? "유연성"
      : (g.water_resistance
        ? "내수성"
        : (g.low_density || g.insulation
          ? "경량성/단열성"
          : (g.high_strength
            ? "고강도"
            : (g.fire_resistance ? "내화/난연" : "핵심 물성"))));
    return {
      binder_type: g.high_strength ? "dense_inorganic" : (g.flexibility ? "hybrid_binder" : "mk_geopolymer"),
      fiber_required: !!(g.fiber || g.flexibility || g.high_strength || g.insulation),
      organic_modifier: !!(g.flexibility || g.water_resistance),
      density_target: g.low_density ? "low" : "normal",
      flexibility_target: g.flexibility ? "high" : "normal",
      insulation_target: g.insulation ? "high" : "normal",
      target_property: targetProperty,
      goal_meta: Object.assign({}, g),
      goal_text: norm(g.goal_text || ""),
    };
  }

  function recipeSearchBlob(recipe) {
    var r = recipe || {};
    return [
      r.code,
      r.title,
      r.targetProperty,
      r.targetProduct,
      r.keyIngredientsRaw,
      r.ingredientsRaw,
      r.formulationRaw,
      r.formulation1kg,
      r.processSopRaw,
    ].join(" ").toLowerCase();
  }

  function propertyMatchScore(recipe, profile) {
    var txt = recipeSearchBlob(recipe);
    var score = 0;
    if (profile && profile.goal_meta) {
      var g = profile.goal_meta;
      if (g.flexibility && hasAny(txt, ["유연", "flex", "ductile", "pva"])) score += 22;
      if (g.low_density && hasAny(txt, ["경량", "low density", "foam", "발포"])) score += 20;
      if (g.insulation && hasAny(txt, ["단열", "insulation", "thermal"])) score += 18;
      if (g.water_resistance && hasAny(txt, ["내수", "water", "hydrophobic", "silane", "pdms"])) score += 18;
      if (g.high_strength && hasAny(txt, ["강도", "strength", "silica", "fiber"])) score += 18;
      if (g.fire_resistance && hasAny(txt, ["난연", "내화", "flame", "fire"])) score += 14;
      if (g.acid_resistance && hasAny(txt, ["내산", "acid", "chemical"])) score += 14;
    }
    return score;
  }

  function pickAdditives(baseRecipe, profile) {
    var simApi = window.CERAKO_RECIPE_SIMILARITY || null;
    var rows = [];
    if (simApi && typeof simApi.recommendAdditives === "function") {
      try {
        rows = simApi.recommendAdditives(baseRecipe) || [];
      } catch (_e) {
        rows = [];
      }
    }
    if (!rows.length) {
      rows = [
        { strategy: "Conservative", additive: "Silica fume", effect: "치밀화 보강", risk: "low", difficulty: "easy" },
        { strategy: "Balanced", additive: "PVA", effect: "균열 안정화", risk: "medium", difficulty: "medium" },
        { strategy: "Aggressive", additive: "Functional additive", effect: "목표 물성 강화", risk: "high", difficulty: "hard" },
      ];
    }
    var out = rows.map(function (x) { return String(x.additive || "-"); }).filter(Boolean);
    if (profile && profile.fiber_required && out.every(function (x) { return lower(x).indexOf("fiber") < 0; })) {
      out.push("PVA fiber");
    }
    return out.slice(0, 4);
  }

  function estimateProperties(recipe, profile, strategy) {
    var txt = recipeSearchBlob(recipe || {});
    var st = lower(strategy || "balanced");
    var bump = st.indexOf("aggressive") >= 0 ? 14 : (st.indexOf("balanced") >= 0 ? 9 : 4);
    var flex = hasAny(txt, ["유연", "flex", "pva", "latex"]) ? 58 : 42;
    var density = hasAny(txt, ["경량", "foam", "발포", "hollow"]) ? 38 : 56;
    var insulation = hasAny(txt, ["단열", "insulation", "hollow", "foam"]) ? 55 : 40;
    var strength = hasAny(txt, ["강도", "silica", "fiber", "basalt"]) ? 62 : 45;
    var g = profile && profile.goal_meta ? profile.goal_meta : {};

    if (g.flexibility) flex += bump;
    if (g.low_density) density -= bump;
    if (g.insulation) insulation += bump;
    if (g.high_strength) strength += bump;
    if (g.water_resistance) {
      insulation += 2;
      strength += 3;
    }
    if (st.indexOf("aggressive") >= 0 && g.low_density) strength -= 6;

    return {
      flexibility_score: clamp(Math.round(flex), 0, 100),
      density_estimate: clamp(Math.round(100 - density), 0, 100),
      insulation_score: clamp(Math.round(insulation), 0, 100),
      strength_index: clamp(Math.round(strength), 0, 100),
    };
  }

  function strategyRows() {
    return [
      { key: "Conservative", title: "Conservative", adjust: "기존 유사 레시피 유지 + additive 소량 추가" },
      { key: "Balanced", title: "Balanced", adjust: "binder ratio 소폭 조정 + additive 중간 적용" },
      { key: "Aggressive", title: "Aggressive", adjust: "binder 변경 + fiber reinforcement + organic modifier 강화" },
    ];
  }

  function similarityToSeed(seedRecipe, recipe) {
    var simApi = window.CERAKO_RECIPE_SIMILARITY || null;
    if (!seedRecipe || !recipe || !simApi || typeof simApi.calculateRecipeSimilarity !== "function") return 0;
    try {
      return clamp(Number(simApi.calculateRecipeSimilarity(seedRecipe, recipe) || 0), 0, 1);
    } catch (_e) {
      return 0;
    }
  }

  function generateCandidateRecipes(goalProfile, allRecipes) {
    var rows = Array.isArray(allRecipes) ? allRecipes.filter(function (r) { return r && r.code; }) : [];
    if (!rows.length) return [];
    var sorted = rows.slice().map(function (row) {
      return {
        recipe: row,
        score: propertyMatchScore(row, goalProfile),
      };
    }).sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return String(a.recipe.code || "").localeCompare(String(b.recipe.code || ""));
    });
    var seed = sorted.length ? sorted[0].recipe : rows[0];
    var basePool = sorted.slice(0, 8).map(function (x) { return x.recipe; });
    var candidates = [];
    strategyRows().forEach(function (st, idx) {
      var base = basePool[idx] || basePool[0] || seed;
      var additives = pickAdditives(base, goalProfile);
      var additiveCount = st.key === "Conservative" ? 1 : (st.key === "Balanced" ? 2 : 3);
      var pick = additives.slice(0, additiveCount);
      if (!pick.length) pick = ["-"];
      var est = estimateProperties(base, goalProfile, st.key);
      var sim = similarityToSeed(seed, base);
      var code = "FG-" + String(base.code || "BASE") + "-" + String(st.key).toUpperCase();
      candidates.push({
        code: code,
        title: (goalProfile.target_property || "목표 물성") + " " + st.title + " Formulation",
        strategy: st.key,
        base_recipe: {
          code: base.code || "-",
          title: base.title || "-",
        },
        similarity_score: Number(sim.toFixed(3)),
        recommended_additives: pick,
        estimated_property: est,
        formula_adjustment: st.adjust,
      });
    });
    return candidates;
  }

  window.CERAKO_FORMULATION_ENGINE = {
    version: "n39",
    parseGoalInput: parseGoalInput,
    buildConstraintProfile: buildConstraintProfile,
    generateCandidateRecipes: generateCandidateRecipes,
    estimateProperties: estimateProperties,
  };
}());
