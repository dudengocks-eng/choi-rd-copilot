(function () {
  "use strict";

  var STORE_KEY = "cerako_recipe_store_v1";
  var STORE_URL = "/data/recipes_import_store.json";
  var cache = null;

  function nowIso() {
    return new Date().toISOString();
  }
  function clone(v) {
    return JSON.parse(JSON.stringify(v));
  }
  function normText(v) {
    return String(v == null ? "" : v).trim();
  }
  function splitTokens(v) {
    if (Array.isArray(v)) {
      return v.map(function (x) {
        if (x == null) return "";
        if (typeof x === "string") return x;
        if (typeof x === "object") return String(x.name || x.material || x.standardName || x.code || "");
        return String(x);
      }).map(normText).filter(Boolean);
    }
    var s = normText(v);
    if (!s) return [];
    return s.split(/[,|;\n/]+/).map(normText).filter(Boolean);
  }
  function normalizeFormula(v) {
    if (v && typeof v === "object" && !Array.isArray(v)) return v;
    if (Array.isArray(v)) {
      return { lines: v.map(normText).filter(Boolean) };
    }
    var text = normText(v);
    return text ? { raw: text } : {};
  }
  function normalizeProcess(v) {
    if (Array.isArray(v)) return v.map(normText).filter(Boolean);
    var s = normText(v);
    if (!s) return [];
    return s.split(/[|;\n]+/).map(normText).filter(Boolean);
  }
  function normalizeRecipe(raw, fallbackSource) {
    var src = raw && typeof raw === "object" ? raw : {};
    var code = normText(src.code || src.recipeCode || src.recipe_code || src.id);
    if (!code) return null;
    return {
      code: code,
      title: normText(src.title || src.recipeTitle || src.name) || ("Imported " + code),
      source: normText(src.source || fallbackSource || "NotebookLM"),
      notebookName: normText(src.notebookName || src.notebook || src.sourceFile || fallbackSource || ""),
      importedAt: normText(src.importedAt) || nowIso(),
      goal: normText(src.goal || src.targetProperty || src.target_property || src.property || src.target),
      materials: splitTokens(src.materials || src.materialList || src.ingredients || src.keyIngredients),
      formula: normalizeFormula(src.formula || src.formulation || src.formulation1kg || src.formulationRaw || src.batchFormula),
      process: normalizeProcess(src.process || src.method || src.sop || src.procedure || src.steps),
      meta: src.meta && typeof src.meta === "object" ? src.meta : {},
      updatedAt: nowIso(),
    };
  }
  function normalizeStore(raw) {
    var src = raw && typeof raw === "object" ? raw : {};
    var recipes = Array.isArray(src.recipes) ? src.recipes : [];
    var history = Array.isArray(src.history) ? src.history : [];
    return {
      recipes: recipes.map(function (r) { return normalizeRecipe(r, "NotebookLM"); }).filter(Boolean),
      history: history.map(function (h) {
        var row = h && typeof h === "object" ? h : {};
        return {
          source: normText(row.source || "manual"),
          timestamp: normText(row.timestamp || row.ts || nowIso()),
          imported: Number(row.imported || 0),
          updated: Number(row.updated || 0),
          skipped: Number(row.skipped || 0),
          parsed: Number(row.parsed || 0),
          mode: normText(row.mode || ""),
        };
      }),
    };
  }
  function formulaText(formulaObj) {
    var f = formulaObj && typeof formulaObj === "object" ? formulaObj : {};
    if (f.raw) return normText(f.raw);
    if (Array.isArray(f.lines) && f.lines.length) return f.lines.join(" | ");
    return Object.keys(f).sort().map(function (k) { return k + ":" + String(f[k]); }).join(" | ");
  }
  function tokenSet(text) {
    return normText(text).toLowerCase().split(/[^a-z0-9가-힣]+/).filter(Boolean);
  }
  function jaccardSimilarity(aTokens, bTokens) {
    var aMap = {};
    var bMap = {};
    aTokens.forEach(function (t) { aMap[t] = true; });
    bTokens.forEach(function (t) { bMap[t] = true; });
    var inter = 0;
    var union = {};
    Object.keys(aMap).forEach(function (k) {
      union[k] = true;
      if (bMap[k]) inter += 1;
    });
    Object.keys(bMap).forEach(function (k) { union[k] = true; });
    var u = Object.keys(union).length;
    if (!u) return 0;
    return inter / u;
  }
  function titleSimilarity(a, b) {
    return jaccardSimilarity(tokenSet(a), tokenSet(b));
  }
  function materialSimilarity(a, b) {
    return jaccardSimilarity((a || []).map(function (x) { return normText(x).toLowerCase(); }), (b || []).map(function (x) { return normText(x).toLowerCase(); }));
  }
  function recipeSignature(row) {
    var r = row || {};
    return [
      normText(r.title).toLowerCase(),
      normText(r.goal).toLowerCase(),
      (r.materials || []).map(function (x) { return normText(x).toLowerCase(); }).join("|"),
      formulaText(r.formula).toLowerCase(),
      (r.process || []).map(function (x) { return normText(x).toLowerCase(); }).join("|"),
    ].join("||");
  }

  function mergeImportedRecipes(currentStore, incomingRows, options) {
    var opts = options && typeof options === "object" ? options : {};
    var sourceLabel = normText(opts.source || "manual");
    var threshold = Number(opts.threshold || 0.9);
    var store = normalizeStore(currentStore || {});
    var base = store.recipes.slice();
    var byCode = {};
    base.forEach(function (r, idx) { byCode[r.code] = idx; });
    var result = { imported: 0, updated: 0, skipped: 0, updateCandidates: 0 };

    (Array.isArray(incomingRows) ? incomingRows : []).forEach(function (raw) {
      var incoming = normalizeRecipe(raw, sourceLabel);
      if (!incoming) {
        result.skipped += 1;
        return;
      }
      var directIdx = byCode[incoming.code];
      if (typeof directIdx === "number") {
        var existing = base[directIdx];
        if (recipeSignature(existing) === recipeSignature(incoming)) {
          result.skipped += 1;
          return;
        }
        base[directIdx] = Object.assign({}, existing, incoming, {
          code: existing.code,
          importedAt: existing.importedAt || incoming.importedAt || nowIso(),
          updatedAt: nowIso(),
          source: incoming.source || existing.source,
          notebookName: incoming.notebookName || existing.notebookName,
        });
        result.updated += 1;
        return;
      }
      var bestIdx = -1;
      var bestScore = 0;
      for (var i = 0; i < base.length; i += 1) {
        var cur = base[i];
        var tSim = titleSimilarity(cur.title, incoming.title);
        var mSim = materialSimilarity(cur.materials, incoming.materials);
        var score = Math.max(tSim, mSim);
        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0 && bestScore >= threshold) {
        var target = base[bestIdx];
        if (recipeSignature(target) === recipeSignature(incoming)) {
          result.skipped += 1;
          return;
        }
        base[bestIdx] = Object.assign({}, target, incoming, {
          code: target.code,
          importedAt: target.importedAt || incoming.importedAt || nowIso(),
          updatedAt: nowIso(),
          source: incoming.source || target.source,
          notebookName: incoming.notebookName || target.notebookName,
        });
        result.updated += 1;
        result.updateCandidates += 1;
        return;
      }
      base.push(incoming);
      byCode[incoming.code] = base.length - 1;
      result.imported += 1;
    });

    store.recipes = base;
    return { store: store, result: result };
  }

  function loadRecipeStore() {
    if (cache) return Promise.resolve(clone(cache));
    var raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    } catch (_e) {
      raw = null;
    }
    if (raw && typeof raw === "object" && Array.isArray(raw.recipes)) {
      cache = normalizeStore(raw);
      return Promise.resolve(clone(cache));
    }
    return fetch(STORE_URL, { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("store_fetch_failed");
        return res.json();
      })
      .then(function (json) {
        cache = normalizeStore(json);
        localStorage.setItem(STORE_KEY, JSON.stringify(cache));
        return clone(cache);
      })
      .catch(function () {
        cache = normalizeStore({ recipes: [], history: [] });
        localStorage.setItem(STORE_KEY, JSON.stringify(cache));
        return clone(cache);
      });
  }

  function saveRecipeStore(store) {
    cache = normalizeStore(store || {});
    localStorage.setItem(STORE_KEY, JSON.stringify(cache));
    return clone(cache);
  }

  function getAllRecipes() {
    if (!cache) {
      try {
        cache = normalizeStore(JSON.parse(localStorage.getItem(STORE_KEY) || "null"));
      } catch (_e) {
        cache = normalizeStore({ recipes: [], history: [] });
      }
    }
    return clone(cache.recipes || []);
  }

  window.CERAKO_RECIPE_STORE = {
    loadRecipeStore: loadRecipeStore,
    saveRecipeStore: saveRecipeStore,
    mergeImportedRecipes: mergeImportedRecipes,
    getAllRecipes: getAllRecipes,
  };
})();
