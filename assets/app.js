(function () {
  "use strict";

  var C = window.CERAKO_CONFIG || {};
  var K = {
    session: C.sessionKey || "cerako_auth_session_v1",
    sessionMem: (C.sessionKey || "cerako_auth_session_v1") + "_mem",
    authProfile: "cerako_auth_profile_v1",
    compare: "cerako_cmp_v5",
    compareCtx: "cerako_cmp_ctx_v1",
    recent: "cerako_recent_v5",
    fav: "cerako_fav_v5",
    logs: "cerako_log_v5",
    lastFiltered: "cerako_last_f_v5",
    goals: "cerako_goal_dashboard_v1",
    lastTop: "cerako_last_top_v1",
    launch: "cerako_launch_ctx_v1",
    expPrefill: "cerako_exp_prefill_v1",
    shortlistCtx: "cerako_shortlist_ctx_v1",
    expSessions: "cerako_exp_sessions_v1",
    experimentSessions: "experimentSessions",
    expSessionLast: "cerako_exp_session_last_v1",
    recipeVariants: "cerako_recipe_variants_v1",
    aiSearchCache: "cerako_ai_search_cache_v1",
    dataAdminRecipeMeta: "dataAdminRecipeMeta",
    dataAdminMaterialMeta: "dataAdminMaterialMeta",
    dataAdminAliasMap: "dataAdminAliasMap",
    notebookImportRecipes: "cerako_notebook_import_recipes_v1",
    notebookImportLogs: "cerako_notebook_import_logs_v1",
    recipeStoreShadow: "cerako_recipe_store_shadow_v1",
    compareExport: "cerako_compare_export_v1",
    experimentDB: "experimentDB",
    learningDB: "learningDB",
    selectedRecipeId: "selectedRecipeId",
    customRecipes: "customRecipes",
  };
  var R = [];
  var R_BASE = [];
  var A = [];
  var B = [];
  var M = [];
  var MM = {};
  var MU = {};
  var ME = {};
  var PERSISTENT_STORE = { recipes: [], history: [] };
  var PERSISTENT_RECIPES = [];
  var PERSISTENT_HISTORY = [];
  var compareState = {
    selected: [],
  };
  var compareList = [];
  var detailBridgeBound = false;
  var GOAL_SCOPE_DEFS = [
    { key: "daily", label: "일간" },
    { key: "weekly", label: "주간" },
    { key: "monthly", label: "월간" },
  ];
  var GOAL_STATUS_DEFS = [
    { key: "planned", label: "예정" },
    { key: "in_progress", label: "진행중" },
    { key: "done", label: "완료" },
    { key: "paused", label: "보류" },
  ];
  var GOAL_PRIORITY_DEFS = [
    { key: "high", label: "높음", rank: 3 },
    { key: "normal", label: "보통", rank: 2 },
    { key: "low", label: "낮음", rank: 1 },
  ];
  var RECIPE_SCORE_TOOLTIP = "추천 점수는 재현성 / 성공 근거 / 원료 연결성 / 리스크 기반으로 계산됩니다";
  var experimentDB = jget(K.experimentDB, []);
  var learningDB = jget(K.learningDB, {});
  var customRecipes = jget(K.customRecipes, []);

  function jget(key, fallback) {
    try {
      var v = JSON.parse(localStorage.getItem(key) || "null");
      return v == null ? fallback : v;
    } catch (_e) {
      return fallback;
    }
  }
  function jset(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }
  function esc(v) {
    return String(v || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function csv(v) {
    return (v || "").split(",").map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function pp(v) {
    return (v || "").split("|").map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function customRecipeRawG() {
    var raw = jget(K.customRecipes, []);
    return Array.isArray(raw) ? raw : [];
  }
  function customRecipeRawS(rows) {
    jset(K.customRecipes, Array.isArray(rows) ? rows : []);
  }
  function customMaterialNormalize(items) {
    var rows = Array.isArray(items) ? items : [];
    return rows.map(function (m) {
      if (m && typeof m === "object") {
        var name = String(m.name || m.material || m.label || "").trim();
        var value = Number(m.value);
        if (!Number.isFinite(value)) value = Number(m.amount);
        return {
          name: name,
          value: Number.isFinite(value) ? value : null,
        };
      }
      return {
        name: String(m || "").trim(),
        value: null,
      };
    }).filter(function (m) { return !!m.name; });
  }
  function customRecipeToRow(raw) {
    var src = raw && typeof raw === "object" ? raw : {};
    var code = String(src.code || "").trim();
    if (!code) return null;
    var title = String(src.title || "").trim() || ("Custom Recipe " + code);
    var materials = customMaterialNormalize(src.materials);
    var names = materials.map(function (m) { return m.name; });
    var ingredients = names.join(", ");
    var formulation = materials.map(function (m) {
      if (m.value == null) return m.name;
      return m.name + " " + String(m.value);
    }).join(" | ");
    var row = normalizeRow({
      code: code,
      title: title,
      targetProduct: "Custom",
      targetProperty: "-",
      application: "Recipe Editor",
      outcome: "",
      outcomeReason: "",
      keyIngredientsRaw: ingredients,
      ingredientsRaw: ingredients,
      formulation1kg: formulation,
      formulationRaw: formulation,
      processSopRaw: "",
      risks: "",
      source: "Manual entry",
      notebookName: "Recipe Editor",
      importedAt: String(src.updatedAt || src.createdAt || new Date().toISOString()),
      searchable: true,
      strictIsComplete: false,
      promotedToA: false,
      qualityTier: "B2",
      tier: "B",
      partialReasons: ["manual_custom_recipe"],
      keyIngredients: names.slice(0, 16),
      sopSteps: [],
      materialHits: [],
      materialHitCount: 0,
      materialLinked: false,
      materialFacets: [],
    });
    row.materials = materials;
    row.isCustom = true;
    return row;
  }
  function customRecipeRowsG() {
    return customRecipeRawG().map(customRecipeToRow).filter(Boolean);
  }
  function customRecipeFindRaw(code) {
    var key = String(code || "").trim();
    if (!key) return null;
    var rows = customRecipeRawG();
    return rows.find(function (r) { return String((r && r.code) || "").trim() === key; }) || null;
  }
  function pg() {
    var p = (location.pathname || "").replace(/\\/g, "/").split("/").pop();
    return p || "home.html";
  }
  function ssget(key, fallback) {
    try {
      var v = JSON.parse(sessionStorage.getItem(key) || "null");
      return v == null ? fallback : v;
    } catch (_e) {
      return fallback;
    }
  }
  function ssset(key, value) {
    sessionStorage.setItem(key, JSON.stringify(value));
  }
  function sv() {
    var s = jget(K.session, null) || ssget(K.sessionMem, null);
    return !!(s && s.ts && Date.now() - s.ts < Number(C.sessionHours || 12) * 3600000);
  }
  function ssn() {
    var s = jget(K.session, null) || ssget(K.sessionMem, null);
    if (!s || !s.ts) return null;
    if (Date.now() - s.ts >= Number(C.sessionHours || 12) * 3600000) return null;
    return s;
  }
  function sg(email) {
    var row = { ts: Date.now(), email: String(email || "").trim().toLowerCase() };
    jset(K.session, row);
    ssset(K.sessionMem, row);
  }
  function cl() {
    localStorage.removeItem(K.session);
    sessionStorage.removeItem(K.sessionMem);
  }
  function authAllowedEmail() {
    return String(C.allowedLoginEmail || "dudengocks@gmail.com").trim().toLowerCase();
  }
  const LOGIN_PASSWORD = "891402";
  function normalizePasswordInput(v) {
    return String(v || "")
      .trim()
      .replace(/[０-９]/g, function (ch) {
        return String.fromCharCode(ch.charCodeAt(0) - 65248);
      })
      .replace(/\s+/g, "");
  }
  function checkPassword(pw) {
    return normalizePasswordInput(pw) === LOGIN_PASSWORD;
  }
  function authInitialPassword() {
    return String(LOGIN_PASSWORD);
  }
  function authProfileNormalize(raw) {
    var email = authAllowedEmail();
    var src = raw && typeof raw === "object" ? raw : {};
    return {
      allowedEmail: email,
      passwordHash: String(src.passwordHash || ""),
      mustChangePassword: src.mustChangePassword !== false,
      passwordUpdatedAt: Number(src.passwordUpdatedAt || 0),
    };
  }
  function authProfileG() {
    return authProfileNormalize(jget(K.authProfile, null));
  }
  function authProfileS(row) {
    jset(K.authProfile, authProfileNormalize(row));
  }
  function ensureAuthProfile() {
    var row = authProfileG();
    if (row.passwordHash) return Promise.resolve(row);
    return hash(authInitialPassword()).then(function (digest) {
      var next = authProfileNormalize({
        passwordHash: digest,
        mustChangePassword: true,
        passwordUpdatedAt: 0,
      });
      authProfileS(next);
      return next;
    });
  }
  function auth() {
    if ((C.protectedPages || []).indexOf(pg()) >= 0 && !sv()) {
      location.href = "./home.html?next=" + encodeURIComponent(location.pathname + location.search);
      return false;
    }
    return true;
  }
  function any(txt, kws) {
    var s = String(txt || "").toLowerCase();
    return (kws || []).some(function (k) { return s.indexOf(String(k).toLowerCase()) >= 0; });
  }
  function np(v) { return v === "1" || v === "true"; }
  function flabel(k) {
    var m = (C.materialFacetDefs || []).find(function (x) { return x.key === k; });
    return m ? m.label : k;
  }
  function materialFacetDefsOrdered() {
    return (C.materialFacetDefs || []).map(function (d) {
      return {
        key: String(d.key || ""),
        label: String(d.label || d.key || ""),
        keywords: Array.isArray(d.keywords) ? d.keywords : [],
      };
    }).filter(function (d) { return !!d.key; });
  }
  function norm(v) { return String(v || "").trim(); }

  function normalizeRow(x) {
    var r = {
      code: norm(x.code),
      title: norm(x.title),
      targetProduct: norm(x.targetProduct),
      targetProperty: norm(x.targetProperty),
      application: norm(x.application),
      outcome: norm(x.outcome),
      outcomeReason: norm(x.outcomeReason),
      keyIngredientsRaw: norm(x.keyIngredientsRaw),
      ingredientsRaw: norm(x.ingredientsRaw),
      formulation1kg: norm(x.formulation1kg),
      formulationRaw: norm(x.formulationRaw),
      processSopRaw: norm(x.processSopRaw),
      risks: norm(x.risks),
      source: norm(x.source),
      notebookName: norm(x.notebookName),
      importedAt: norm(x.importedAt),
      analysisMeta: x && typeof x.analysisMeta === "object" ? x.analysisMeta : null,
      searchable: !!x.searchable,
      strictIsComplete: !!x.strictIsComplete,
      promotedToA: !!x.promotedToA,
      qualityTier: norm(x.qualityTier),
      tier: norm(x.tier),
      partialReasons: Array.isArray(x.partialReasons) ? x.partialReasons : [],
    };
    r.keyIngredients = Array.isArray(x.keyIngredients) ? x.keyIngredients : pp(r.keyIngredientsRaw);
    r.sopSteps = Array.isArray(x.sopSteps) ? x.sopSteps : pp(r.processSopRaw);
    r.materialHits = Array.isArray(x.materialHits) ? x.materialHits.map(function (m) {
      return {
        materialId: norm(m.materialId),
        standardName: norm(m.standardName),
        aliases: norm(m.aliases),
        categoryTags: norm(m.categoryTags),
        roles: norm(m.roles),
      };
    }).filter(function (m) { return !!m.materialId || !!m.standardName; }) : [];
    r.materialHitCount = Number(x.materialHitCount || r.materialHits.length || 0);
    r.materialLinked = !!x.materialLinked || r.materialHits.length > 0;
    r.materialFacets = Array.isArray(x.materialFacets) ? x.materialFacets.map(norm).filter(Boolean) : [];
    r.tier = r.tier || (r.qualityTier === "A" ? "A" : "B");
    r.qualityTier = r.qualityTier || (r.tier === "A" ? "A" : "B2");
    var src = [r.title, r.targetProduct, r.targetProperty, r.keyIngredientsRaw, r.ingredientsRaw, r.formulation1kg, r.formulationRaw].join(" ");
    r.fac = r.materialFacets.length
      ? r.materialFacets.slice()
      : (C.materialFacetDefs || []).filter(function (d) { return any(src, d.keywords); }).map(function (d) { return d.key; });
    r.st = [r.code, src, r.application, r.outcomeReason, r.processSopRaw, r.risks].join(" ").toLowerCase();
    return r;
  }

  function recipeStoreApiG() {
    var api = window.CERAKO_RECIPE_STORE;
    if (!api || typeof api !== "object") return null;
    return api;
  }
  function notebookImportRowsG() {
    var raw = jget(K.notebookImportRecipes, []);
    var rows = Array.isArray(raw) ? raw : [];
    return rows.map(normalizeRow).filter(function (x) { return !!x.code; });
  }
  function notebookImportRowsS(rows) {
    var normalized = (rows || []).map(normalizeRow).filter(function (x) { return !!x.code; });
    jset(K.notebookImportRecipes, normalized);
  }
  function notebookImportLogsG() {
    var raw = jget(K.notebookImportLogs, []);
    return Array.isArray(raw) ? raw : [];
  }
  function notebookImportLogsS(rows) {
    jset(K.notebookImportLogs, Array.isArray(rows) ? rows.slice(0, 80) : []);
  }
  function persistentStoreSnapshotG() {
    var shadow = jget(K.recipeStoreShadow, null);
    var src = shadow && typeof shadow === "object" ? shadow : {};
    var recipes = Array.isArray(src.recipes) ? src.recipes : [];
    var history = Array.isArray(src.history) ? src.history : [];
    return { recipes: recipes, history: history };
  }
  function persistentStoreSnapshotS(store) {
    var safe = store && typeof store === "object" ? store : {};
    jset(K.recipeStoreShadow, {
      recipes: Array.isArray(safe.recipes) ? safe.recipes : [],
      history: Array.isArray(safe.history) ? safe.history : [],
    });
  }
  function notebookImportSplitTokens(v) {
    if (Array.isArray(v)) {
      return v.map(function (x) {
        if (x == null) return "";
        if (typeof x === "string") return x;
        if (typeof x === "object") return String(x.name || x.material || x.standardName || x.code || "");
        return String(x);
      }).map(norm).filter(Boolean);
    }
    var text = String(v || "").trim();
    if (!text) return [];
    return text.split(/[,|;\n/]+/).map(norm).filter(Boolean);
  }
  function notebookImportValueToText(v) {
    if (Array.isArray(v)) return v.map(function (x) { return norm(x); }).filter(Boolean).join(" | ");
    if (v && typeof v === "object") {
      var keys = Object.keys(v);
      if (!keys.length) return "";
      return keys.map(function (k) { return String(k) + " " + String(v[k]); }).join(" | ");
    }
    return String(v || "").trim();
  }
  function notebookImportFormulaObj(v) {
    if (v && typeof v === "object" && !Array.isArray(v)) return v;
    var text = notebookImportValueToText(v);
    return text ? { raw: text } : {};
  }
  function notebookImportPick(obj, keys) {
    for (var i = 0; i < keys.length; i += 1) {
      var key = keys[i];
      if (obj && Object.prototype.hasOwnProperty.call(obj, key)) {
        var val = obj[key];
        if (val == null) continue;
        if (typeof val === "string") {
          if (val.trim()) return val.trim();
          continue;
        }
        return val;
      }
    }
    return "";
  }
  function analyzeRecipeMeta(recipe) {
    var r = recipe || {};
    var materials = notebookImportSplitTokens(r.materials || r.keyIngredients || r.keyIngredientsRaw || r.ingredientsRaw || "");
    var blob = [r.title || "", r.goal || r.targetProperty || "", materials.join(" ")].join(" ").toLowerCase();
    var binderType = "unknown";
    if (any(blob, ["metakaolin", "메타카올린", "mk"])) binderType = "MK geopolymer";
    else if (any(blob, ["fly ash", "플라이애시"])) binderType = "FA geopolymer";
    else if (any(blob, ["cement", "시멘트"])) binderType = "cementitious";
    var activatorType = "unknown";
    if (any(blob, ["sodium silicate", "waterglass", "규산나트륨"]) && any(blob, ["naoh", "koh", "수산화"])) activatorType = "KAAB";
    else if (any(blob, ["sodium silicate", "waterglass", "규산나트륨"])) activatorType = "waterglass";
    else if (any(blob, ["naoh", "koh", "수산화"])) activatorType = "alkali hydroxide";
    var fiberPresent = any(blob, ["fiber", "섬유", "pva fiber", "glass fiber", "carbon fiber"]);
    var organicModifier = "none";
    if (any(blob, ["pva", "polyvinyl alcohol", "폴리비닐"])) organicModifier = "PVA";
    else if (any(blob, ["pdms", "silicone", "실리콘"])) organicModifier = "silicone";
    else if (any(blob, ["silane", "실란"])) organicModifier = "silane";
    else if (any(blob, ["acrylic", "epoxy", "urethane"])) organicModifier = "polymer modifier";
    var targetProperty = String(r.goal || r.targetProperty || "").trim() || "unknown";
    var estimatedClass = "inorganic composite";
    if (fiberPresent) estimatedClass = "fiber composite";
    else if (organicModifier !== "none") estimatedClass = "hybrid composite";
    else if (binderType.indexOf("geopolymer") >= 0) estimatedClass = "geopolymer";
    return {
      binder_type: binderType,
      activator_type: activatorType,
      fiber_present: fiberPresent,
      organic_modifier: organicModifier,
      target_property: targetProperty,
      estimated_class: estimatedClass,
    };
  }
  function notebookImportNormalizeRecipe(raw, sourceName) {
    var src = raw && typeof raw === "object" ? raw : {};
    var code = String(notebookImportPick(src, ["code", "recipeCode", "recipe_code", "id"]) || "").trim();
    if (!code) return null;
    var title = String(notebookImportPick(src, ["title", "recipeTitle", "recipe_title", "name"]) || "").trim();
    var goal = String(notebookImportPick(src, ["goal", "targetProperty", "target_property", "property", "target"]) || "").trim();
    var targetProduct = String(notebookImportPick(src, ["targetProduct", "target_product", "product", "applicationType"]) || "").trim();
    var application = String(notebookImportPick(src, ["application", "usage", "domain"]) || "").trim();
    var formulaRaw = notebookImportPick(src, ["formula", "formulation", "formulation1kg", "formulationRaw", "batchFormula"]);
    var processRaw = notebookImportPick(src, ["process", "method", "sop", "procedure", "steps"]);
    var materialsRaw = notebookImportPick(src, ["materials", "materialList", "ingredients", "keyIngredients"]);
    var formulaText = notebookImportValueToText(formulaRaw);
    var processText = notebookImportValueToText(processRaw);
    var materialTokens = notebookImportSplitTokens(materialsRaw);
    var notebookName = String(notebookImportPick(src, ["notebookName", "notebook", "sourceFile"]) || sourceName || "").trim();
    var analysis = analyzeRecipeMeta({
      title: title,
      goal: goal,
      materials: materialTokens,
      keyIngredientsRaw: materialTokens.join(", "),
    });
    return {
      code: code,
      title: title || ("Notebook Import " + code),
      targetProduct: targetProduct || "-",
      targetProperty: goal || "-",
      application: application || "-",
      outcome: String(notebookImportPick(src, ["outcome", "result", "status"]) || "").trim(),
      outcomeReason: String(notebookImportPick(src, ["outcomeReason", "reason", "notes", "summary"]) || "").trim(),
      keyIngredientsRaw: materialTokens.join(", "),
      ingredientsRaw: materialTokens.join(", "),
      formulation1kg: formulaText,
      formulationRaw: formulaText,
      processSopRaw: processText,
      risks: String(notebookImportPick(src, ["risks", "risk", "cautions"]) || "").trim(),
      source: String(notebookImportPick(src, ["source", "origin"]) || "NotebookLM").trim(),
      notebookName: notebookName,
      importedAt: String(src.importedAt || new Date().toISOString()),
      analysisMeta: analysis,
      searchable: true,
      strictIsComplete: false,
      promotedToA: false,
      qualityTier: "B2",
      tier: "B",
      partialReasons: [],
      keyIngredients: materialTokens.slice(0, 16),
      sopSteps: processText ? processText.split(/[|;\n]+/).map(norm).filter(Boolean).slice(0, 20) : [],
      materialHits: [],
      materialHitCount: 0,
      materialLinked: false,
      materialFacets: [],
      storeShape: {
        code: code,
        title: title || ("Notebook Import " + code),
        source: String(notebookImportPick(src, ["source", "origin"]) || "NotebookLM").trim() || "NotebookLM",
        importedAt: String(src.importedAt || new Date().toISOString()),
        notebookName: notebookName,
        goal: goal || "-",
        materials: materialTokens,
        formula: notebookImportFormulaObj(formulaRaw),
        process: processText ? processText.split(/[|;\n]+/).map(norm).filter(Boolean).slice(0, 20) : [],
        meta: analysis,
      },
    };
  }
  function parseNotebookRecipePayload(text) {
    var src = String(text || "").trim();
    if (!src) return { rows: [], parsedCount: 0, errors: ["empty_payload"], mode: "empty" };
    var parsed = [];
    var errors = [];
    var mode = "jsonl";
    var jsonParseFailed = false;
    if (src.charAt(0) === "[" || src.charAt(0) === "{") {
      try {
        var root = JSON.parse(src);
        var arr = [];
        if (Array.isArray(root)) arr = root;
        else if (root && typeof root === "object" && Array.isArray(root.recipes)) arr = root.recipes;
        else if (root && typeof root === "object" && Array.isArray(root.items)) arr = root.items;
        else if (root && typeof root === "object" && Array.isArray(root.data)) arr = root.data;
        else if (root && typeof root === "object") arr = [root];
        arr.forEach(function (item) { parsed.push(item); });
        mode = "json";
      } catch (_e) {
        jsonParseFailed = true;
      }
    }
    if (!parsed.length) {
      src.split(/\r?\n/).forEach(function (line, idx) {
        var ln = String(line || "").trim();
        if (!ln) return;
        try {
          parsed.push(JSON.parse(ln));
        } catch (_e) {
          errors.push("line_" + (idx + 1) + "_parse_failed");
        }
      });
      mode = "jsonl";
    }
    if (jsonParseFailed && !parsed.length) errors.push("json_parse_failed");
    return {
      rows: parsed,
      parsedCount: parsed.length,
      errors: errors.slice(0, 12),
      mode: mode,
    };
  }
  function persistentStoreRecipeToRow(raw) {
    var src = raw && typeof raw === "object" ? raw : {};
    var code = String(src.code || "").trim();
    if (!code) return null;
    var formulaObj = src.formula && typeof src.formula === "object" ? src.formula : {};
    var formulaText = notebookImportValueToText(formulaObj);
    var processText = Array.isArray(src.process)
      ? src.process.map(norm).filter(Boolean).join(" | ")
      : notebookImportValueToText(src.process || "");
    var materials = notebookImportSplitTokens(src.materials || "");
    return normalizeRow({
      code: code,
      title: String(src.title || "").trim() || ("Imported " + code),
      targetProduct: String(src.targetProduct || "-").trim() || "-",
      targetProperty: String(src.goal || src.targetProperty || "-").trim() || "-",
      application: String(src.application || src.goal || "-").trim() || "-",
      outcome: String(src.outcome || "").trim(),
      outcomeReason: String(src.outcomeReason || "").trim(),
      keyIngredientsRaw: materials.join(", "),
      ingredientsRaw: materials.join(", "),
      formulation1kg: formulaText,
      formulationRaw: formulaText,
      processSopRaw: processText,
      risks: String(src.risks || "").trim(),
      source: String(src.source || "NotebookLM").trim() || "NotebookLM",
      searchable: true,
      strictIsComplete: false,
      promotedToA: false,
      qualityTier: "B2",
      tier: "B",
      partialReasons: [],
      keyIngredients: materials.slice(0, 16),
      sopSteps: processText ? processText.split(/[|;\n]+/).map(norm).filter(Boolean).slice(0, 20) : [],
      materialHits: [],
      materialHitCount: 0,
      materialLinked: false,
      materialFacets: [],
      notebookName: String(src.notebookName || "").trim(),
      importedAt: String(src.importedAt || "").trim(),
      analysisMeta: src.meta && typeof src.meta === "object" ? src.meta : analyzeRecipeMeta({ goal: src.goal || "", materials: materials }),
    });
  }
  function persistentStoreApply(store) {
    var src = store && typeof store === "object" ? store : {};
    var recipesRaw = Array.isArray(src.recipes) ? src.recipes : [];
    var historyRaw = Array.isArray(src.history) ? src.history : [];
    PERSISTENT_STORE = { recipes: recipesRaw.slice(), history: historyRaw.slice() };
    PERSISTENT_RECIPES = recipesRaw.map(persistentStoreRecipeToRow).filter(Boolean);
    PERSISTENT_HISTORY = historyRaw.slice();
    persistentStoreSnapshotS(PERSISTENT_STORE);
  }
  function persistentStoreRecipesG() {
    return PERSISTENT_RECIPES.slice();
  }
  function persistentStoreHistoryG() {
    return PERSISTENT_HISTORY.slice();
  }
  function persistentStoreLoadPromise() {
    var api = recipeStoreApiG();
    if (api && typeof api.loadRecipeStore === "function") {
      try {
        return Promise.resolve(api.loadRecipeStore()).then(function (store) {
          var safe = store && typeof store === "object" ? store : { recipes: [], history: [] };
          persistentStoreApply(safe);
          return safe;
        }).catch(function () {
          var fallback = persistentStoreSnapshotG();
          persistentStoreApply(fallback);
          return fallback;
        });
      } catch (_e) {
        var fallback2 = persistentStoreSnapshotG();
        persistentStoreApply(fallback2);
        return Promise.resolve(fallback2);
      }
    }
    var fallbackStore = persistentStoreSnapshotG();
    persistentStoreApply(fallbackStore);
    return Promise.resolve(fallbackStore);
  }
  function recipeProvenanceFor(code) {
    var key = String(code || "").trim();
    if (!key) return { source: "Dataset", importedAt: "-", notebookName: "-" };
    var local = notebookImportRowsG().find(function (x) { return x.code === key; });
    if (local) {
      return {
        source: local.source || "Manual entry",
        importedAt: local.importedAt || "-",
        notebookName: local.notebookName || "-",
      };
    }
    var persistent = persistentStoreRecipesG().find(function (x) { return x.code === key; });
    if (persistent) {
      return {
        source: persistent.source || "NotebookLM",
        importedAt: persistent.importedAt || "-",
        notebookName: persistent.notebookName || "-",
      };
    }
    var dataset = by(key);
    if (dataset) return { source: dataset.source || "Dataset", importedAt: "-", notebookName: "-" };
    return { source: "Dataset", importedAt: "-", notebookName: "-" };
  }
  function recipeAnalysisMetaFor(code) {
    var key = String(code || "").trim();
    if (!key) return null;
    var local = notebookImportRowsG().find(function (x) { return x.code === key; });
    if (local && local.analysisMeta) return local.analysisMeta;
    var persistent = persistentStoreRecipesG().find(function (x) { return x.code === key; });
    if (persistent && persistent.analysisMeta) return persistent.analysisMeta;
    return null;
  }
  function mergeRuntimeWithNotebookImports(baseRows) {
    var base = Array.isArray(baseRows) ? baseRows.slice() : [];
    var persistentMap = {};
    persistentStoreRecipesG().forEach(function (row) { persistentMap[row.code] = row; });
    var localMap = {};
    notebookImportRowsG().forEach(function (row) { localMap[row.code] = row; });
    var customMap = {};
    customRecipeRowsG().forEach(function (row) { customMap[row.code] = row; });
    var out = base.map(function (row) {
      if (customMap[row.code]) {
        var customHit = customMap[row.code];
        delete customMap[row.code];
        if (localMap[row.code]) delete localMap[row.code];
        if (persistentMap[row.code]) delete persistentMap[row.code];
        return customHit;
      }
      if (localMap[row.code]) {
        var localHit = localMap[row.code];
        delete localMap[row.code];
        if (persistentMap[row.code]) delete persistentMap[row.code];
        return localHit;
      }
      if (persistentMap[row.code]) {
        var persistentHit = persistentMap[row.code];
        delete persistentMap[row.code];
        return persistentHit;
      }
      return row;
    });
    Object.keys(persistentMap).sort().forEach(function (code) {
      if (localMap[code] || customMap[code]) return;
      out.push(persistentMap[code]);
    });
    Object.keys(customMap).sort().forEach(function (code) {
      out.push(customMap[code]);
    });
    Object.keys(localMap).sort().forEach(function (code) {
      out.push(localMap[code]);
    });
    return out;
  }
  function rebuildRuntimeRecipeCollections() {
    customRecipes = customRecipeRawG();
    R = mergeRuntimeWithNotebookImports(R_BASE);
    A = R.filter(function (x) { return x.searchable && x.tier === "A"; });
    B = R.filter(function (x) { return x.searchable && x.tier === "B"; });
    rebuildMaterialIndexes();
  }
  function datasetCheckMaterialList(recipe) {
    var r = recipe || {};
    if (Array.isArray(r.materials)) {
      return r.materials.map(function (x) {
        if (x && typeof x === "object") return String(x.name || x.material || x.label || "").trim();
        return String(x || "").trim();
      }).filter(Boolean);
    }
    if (Array.isArray(r.materialHits) && r.materialHits.length) {
      return r.materialHits.map(function (x) {
        return String((x && (x.standardName || x.materialId)) || "").trim();
      }).filter(Boolean);
    }
    if (Array.isArray(r.keyIngredients) && r.keyIngredients.length) {
      return r.keyIngredients.map(function (x) { return String(x || "").trim(); }).filter(Boolean);
    }
    return pp(r.keyIngredientsRaw || r.ingredientsRaw || "");
  }
  function datasetCheckAdditiveRange(recipe) {
    var r = recipe || {};
    if (Array.isArray(r.additiveRange) && r.additiveRange.length >= 2) {
      return [Number(r.additiveRange[0]), Number(r.additiveRange[1])];
    }
    var txt = String(r.additiveRange || r.formulationRange || r.rangeText || "").trim();
    if (!txt) return null;
    var nums = txt.match(/-?\d+(\.\d+)?/g);
    if (!nums || nums.length < 2) return null;
    return [Number(nums[0]), Number(nums[1])];
  }
  function runDatasetCheck(recipes) {
    var rows = Array.isArray(recipes) ? recipes : [];
    var report = {
      duplicateRecipes: [],
      rangeErrors: [],
      missingFields: [],
    };
    var seen = new Set();
    rows.forEach(function (recipe) {
      var r = recipe || {};
      var name = String(r.name || r.title || r.code || "-").trim();
      var materials = datasetCheckMaterialList(r);
      var key = materials.join("-");
      if (key) {
        if (seen.has(key)) report.duplicateRecipes.push(name);
        else seen.add(key);
      }
      var range = datasetCheckAdditiveRange(r);
      if (range && range.length >= 2) {
        var min = Number(range[0]);
        var max = Number(range[1]);
        if (Number.isFinite(min) && Number.isFinite(max)) {
          if (min < 0 || max > 20 || min > max) report.rangeErrors.push(name);
        }
      }
      if (!name || !materials.length) {
        report.missingFields.push({
          code: String(r.code || ""),
          title: String(r.title || r.name || ""),
        });
      }
    });
    return report;
  }
  function runDatasetQualityGuard(recipes) {
    var rows = Array.isArray(recipes) ? recipes : [];
    var report = {
      duplicate: [],
      missing: [],
      rangeErrors: [],
      sumErrors: [],
      score: 0,
    };
    var keys = new Set();
    rows.forEach(function (recipe) {
      var r = recipe || {};
      var code = String(r.code || r.title || r.name || "-");
      var materials = Array.isArray(r.materials) ? r.materials : [];
      var key = materials.map(function (m) {
        if (m && typeof m === "object") return String(m.name || m.material || m.label || "").trim();
        return String(m || "").trim();
      }).filter(Boolean).sort().join("-");
      if (key) {
        if (keys.has(key)) report.duplicate.push(code);
        keys.add(key);
      }
      if (!r.title || !materials.length) report.missing.push(code);
      var sum = 0;
      materials.forEach(function (m) {
        var value = null;
        if (m && typeof m === "object") value = Number(m.value);
        if (!Number.isFinite(value) && m && typeof m === "object") value = Number(m.amount);
        if (Number.isFinite(value)) {
          sum += value;
          if (value < 0 || value > 100) report.rangeErrors.push(code);
        }
      });
      if (sum > 120 || sum < 60) report.sumErrors.push(code);
    });
    var totalIssues = report.duplicate.length + report.missing.length + report.rangeErrors.length + report.sumErrors.length;
    var total = rows.length || 1;
    report.score = Math.max(0, 100 - Math.round((totalIssues / total) * 50));
    return report;
  }
  function renderDatasetGuard(report, target) {
    var root = target || document.getElementById("dataset-guard") || document.querySelector("[data-results-dataset-guard]");
    if (!root || !report) return;
    root.innerHTML = ""
      + "<div class=\"dataset-guard\">"
      + "  <div class=\"guard-title\">Dataset Quality Score : " + esc(String(report.score)) + "</div>"
      + "  <div class=\"guard-grid\">"
      + "    <div class=\"guard-box\">Duplicate Recipes<br>" + esc(String(report.duplicate.length)) + "</div>"
      + "    <div class=\"guard-box\">Missing Fields<br>" + esc(String(report.missing.length)) + "</div>"
      + "    <div class=\"guard-box\">Range Errors<br>" + esc(String(report.rangeErrors.length)) + "</div>"
      + "    <div class=\"guard-box\">Sum Errors<br>" + esc(String(report.sumErrors.length)) + "</div>"
      + "  </div>"
      + "</div>";
  }
  function runDatasetGuard() {
    var data = Array.isArray(window.recipeDataset) ? window.recipeDataset : R;
    var report = runDatasetQualityGuard(data);
    renderDatasetGuard(report);
    return report;
  }
  function renderPredeployReport(report) {
    var root = document.getElementById("predeploy-report");
    if (!root) return;
    function row(name, ok) {
      return ""
        + "<div class=\"predeploy-row\">"
        + "<span>" + esc(String(name || "")) + "</span>"
        + "<span class=\"" + (ok ? "pass" : "fail") + "\">" + (ok ? "PASS" : "FAIL") + "</span>"
        + "</div>";
    }
    root.innerHTML = ""
      + "<div class=\"predeploy-panel\">"
      + row("Compare Engine", !!report.compare)
      + row("Experiment Record", !!report.experiment)
      + row("Variant Generator", !!report.variant)
      + row("Explain Engine", !!report.explain)
      + row("Dataset Guard", !!report.datasetGuard)
      + "</div>";
  }
  function runPredeployCheck() {
    var report = {
      compare: false,
      experiment: false,
      variant: false,
      explain: false,
      datasetGuard: false,
    };
    report.compare = typeof toggleCompare === "function";
    report.experiment = typeof startExperiment === "function";
    report.variant = typeof generateVariants === "function";
    report.explain = typeof explainRecipe === "function";
    report.datasetGuard = typeof runDatasetQualityGuard === "function";
    renderPredeployReport(report);
    return report;
  }
  function computeWorkflowState() {
    var flowState = {
      compare: false,
      variant: false,
      explain: false,
      experiment: false,
    };
    if (Array.isArray(compareList) && compareList.length > 0) flowState.compare = true;
    var variantPanel = document.getElementById("variant-panel");
    if (variantPanel && String(variantPanel.innerHTML || "").trim()) flowState.variant = true;
    var explainPanel = document.getElementById("explain-panel");
    if (explainPanel && String(explainPanel.innerHTML || "").trim()) flowState.explain = true;
    var exp = jget(K.experimentDB, []);
    if (Array.isArray(exp) && exp.length > 0) flowState.experiment = true;
    return flowState;
  }
  function renderResearchWorkflow() {
    var root = document.getElementById("research-workflow-panel");
    if (!root) return;
    var s = computeWorkflowState();
    function step(name, done, icon) {
      return ""
        + "<div class=\"workflow-step icon-card" + (done ? " done" : "") + "\">"
        + "<div class=\"icon-circle\">" + esc(String(icon || "")) + "</div>"
        + "<div class=\"workflow-step-label\">" + esc(String(name || "")) + "</div>"
        + "</div>";
    }
    root.innerHTML = ""
      + "<section class=\"workflow-panel\">"
      + "<div class=\"workflow-title\">Research Workflow</div>"
      + "<div class=\"workflow-grid\">"
      + step("Compare", s.compare, "⚖")
      + step("Variant", s.variant, "🧪")
      + step("Explain", s.explain, "📊")
      + step("Experiment", s.experiment, "📒")
      + "</div>"
      + "<div class=\"workflow-guide\">"
      + "<p><strong>연구 작업 흐름</strong></p>"
      + "<ol>"
      + "<li><strong>검색</strong> 원하는 물질 또는 성능 조건으로 레시피 검색</li>"
      + "<li><strong>비교</strong> 여러 레시피 성능 비교</li>"
      + "<li><strong>Variant 생성</strong> 새로운 배합 자동 생성</li>"
      + "<li><strong>실험 기록</strong> 실험 결과 기록 및 성공률 학습</li>"
      + "</ol>"
      + "</div>"
      + "</section>";
  }
  function recipeSimilarity(a, b) {
    function materialNames(row) {
      var r = row || {};
      var seen = {};
      var out = [];
      var mats = Array.isArray(r.materials) ? r.materials : [];
      mats.forEach(function (m) {
        var name = "";
        if (m && typeof m === "object") name = String(m.name || m.material || m.label || "").trim().toLowerCase();
        else name = String(m || "").trim().toLowerCase();
        if (!name || seen[name]) return;
        seen[name] = true;
        out.push(name);
      });
      if (!out.length) {
        var fallbackRaw = String(r.keyIngredientsRaw || r.ingredientsRaw || "").trim().toLowerCase();
        fallbackRaw.split(/[|,;/\n]+/).map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (name) {
          if (seen[name]) return;
          seen[name] = true;
          out.push(name);
        });
      }
      return out;
    }

    var ma = materialNames(a);
    var mb = materialNames(b);
    if (!ma.length || !mb.length) return 0;
    var bset = {};
    mb.forEach(function (x) { bset[x] = true; });
    var inter = ma.filter(function (x) { return !!bset[x]; }).length;
    var union = Object.keys((function () {
      var u = {};
      ma.forEach(function (x) { u[x] = true; });
      mb.forEach(function (x) { u[x] = true; });
      return u;
    })()).length;
    if (!union) return 0;
    return inter / union;
  }
  function graphClusterAssign(nodes, links) {
    var byId = {};
    (nodes || []).forEach(function (n, idx) {
      byId[String(n.id || "")] = idx;
    });
    var adjacency = [];
    for (var i = 0; i < nodes.length; i += 1) adjacency.push([]);
    (links || []).forEach(function (l) {
      var s = byId[String(l.source || "")];
      var t = byId[String(l.target || "")];
      if (typeof s !== "number" || typeof t !== "number") return;
      adjacency[s].push(t);
      adjacency[t].push(s);
    });
    var visited = {};
    var compIndex = 0;
    for (var n = 0; n < nodes.length; n += 1) {
      if (visited[n]) continue;
      var stack = [n];
      visited[n] = true;
      while (stack.length) {
        var cur = stack.pop();
        nodes[cur].cluster = compIndex;
        var row = adjacency[cur] || [];
        for (var k = 0; k < row.length; k += 1) {
          var next = row[k];
          if (visited[next]) continue;
          visited[next] = true;
          stack.push(next);
        }
      }
      compIndex += 1;
    }
    return compIndex;
  }
  function buildRecipeGraph(recipes) {
    var rows = Array.isArray(recipes) ? recipes : [];
    var nodes = [];
    var links = [];
    var degrees = {};
    rows.forEach(function (r) {
      var id = String((r && r.code) || "");
      nodes.push({ id: id, label: String((r && (r.title || r.code)) || id) });
      degrees[id] = 0;
    });
    rows.forEach(function (r1, i) {
      rows.slice(i + 1).forEach(function (r2) {
        var sim = recipeSimilarity(r1, r2);
        if (sim > 0.35) {
          var source = String((r1 && r1.code) || "");
          var target = String((r2 && r2.code) || "");
          links.push({
            source: source,
            target: target,
            weight: sim,
          });
          degrees[source] = Number(degrees[source] || 0) + 1;
          degrees[target] = Number(degrees[target] || 0) + 1;
        }
      });
    });
    var centerId = "";
    var centerDegree = -1;
    nodes.forEach(function (n, idx) {
      var d = Number(degrees[n.id] || 0);
      n.degree = d;
      if (d > centerDegree) {
        centerDegree = d;
        centerId = n.id;
      }
      if (!n.label) n.label = n.id || ("recipe-" + String(idx + 1));
    });
    var clusterCount = graphClusterAssign(nodes, links);
    nodes.forEach(function (n) {
      var cid = Number(n.cluster || 0);
      n.color = "hsl(" + String((cid * 47) % 360) + ",60%,55%)";
    });
    return {
      nodes: nodes,
      links: links,
      centerId: centerId,
      center: centerId,
      clusterCount: clusterCount,
    };
  }
  function showNodeTooltip(node, x, y) {
    var tip = document.getElementById("graph-tooltip");
    if (!tip) {
      tip = document.createElement("div");
      tip.id = "graph-tooltip";
      document.body.appendChild(tip);
    }
    tip.innerHTML = ""
      + "<b>" + esc(String((node && node.label) || "-")) + "</b>"
      + "<br>Cluster : " + esc(String((node && node.cluster != null) ? node.cluster : "-"))
      + "<br>Links : " + esc(String((node && node.degree != null) ? node.degree : 0));
    tip.style.left = (x + 12) + "px";
    tip.style.top = (y + 12) + "px";
    tip.style.display = "block";
  }
  function hideNodeTooltip() {
    var tip = document.getElementById("graph-tooltip");
    if (!tip) return;
    tip.style.display = "none";
  }
  function graphSearchValue() {
    var el = document.getElementById("graph-search");
    return String((el && el.value) || "").trim();
  }
  function graphClusterValue() {
    var el = document.getElementById("cluster-filter");
    return String((el && el.value) || "all");
  }
  function initClusterFilter(graph, onChange) {
    var sel = document.getElementById("cluster-filter");
    if (!sel) return;
    var prev = String(sel.value || "all");
    var clusters = Array.from(new Set((graph && graph.nodes || []).map(function (n) {
      return String(n && n.cluster != null ? n.cluster : "0");
    }))).sort(function (a, b) { return Number(a) - Number(b); });
    sel.innerHTML = "<option value=\"all\">All clusters</option>";
    clusters.forEach(function (c) {
      var opt = document.createElement("option");
      opt.value = String(c);
      opt.innerText = "Cluster " + String(c);
      sel.appendChild(opt);
    });
    sel.value = clusters.indexOf(prev) >= 0 || prev === "all" ? prev : "all";
    sel.onchange = function () {
      if (typeof onChange === "function") onChange(sel.value || "all");
    };
  }
  function initGraphSearch(onChange) {
    var input = document.getElementById("graph-search");
    if (!input) return;
    input.oninput = function () {
      if (typeof onChange === "function") onChange(String(input.value || ""));
    };
  }
  function renderForceGraph(graph, clusterFilter, searchQuery) {
    var canvas = document.getElementById("graph-canvas");
    if (!canvas) return;
    hideNodeTooltip();
    var host = canvas.parentElement || canvas;
    var width = Math.max(640, Math.floor(host.clientWidth || 1200));
    var height = 600;
    var dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var state = canvas.__graphState || {
      zoom: 1,
      panX: 0,
      panY: 0,
      hoveredId: "",
      dragging: false,
      dragMoved: false,
      dragStartX: 0,
      dragStartY: 0,
      raf: 0,
      nodes: [],
      links: [],
      centerId: "",
    };
    if (typeof state.zoom !== "number" || !Number.isFinite(state.zoom)) state.zoom = 1;
    if (typeof state.panX !== "number" || !Number.isFinite(state.panX)) state.panX = 0;
    if (typeof state.panY !== "number" || !Number.isFinite(state.panY)) state.panY = 0;

    if (state.raf) {
      cancelAnimationFrame(state.raf);
      state.raf = 0;
    }

    var activeCluster = String(clusterFilter == null ? "all" : clusterFilter);
    var query = String(searchQuery || "").trim().toLowerCase();
    var sourceNodes = (graph && graph.nodes || []).filter(function (n) {
      if (activeCluster === "all") return true;
      return String(n && n.cluster != null ? n.cluster : "") === activeCluster;
    });
    var allowed = {};
    sourceNodes.forEach(function (n) { allowed[String(n.id || "")] = true; });
    var sourceLinks = (graph && graph.links || []).filter(function (l) {
      return !!allowed[String(l.source || "")] && !!allowed[String(l.target || "")];
    });

    var nodes = sourceNodes.map(function (n, i) {
      var match = !query || String(n.label || "").toLowerCase().indexOf(query) >= 0;
      return {
        id: String(n.id || ""),
        label: String(n.label || n.id || ""),
        cluster: n.cluster != null ? n.cluster : 0,
        color: String(n.color || ("hsl(" + String((i * 47) % 360) + ",60%,55%)")),
        degree: Number(n.degree || 0),
        highlight: !!match,
        x: width * (0.15 + (Math.random() * 0.7)),
        y: height * (0.15 + (Math.random() * 0.7)),
        vx: 0,
        vy: 0,
      };
    });
    var byId = {};
    for (var i = 0; i < nodes.length; i += 1) byId[nodes[i].id] = i;
    var links = sourceLinks.map(function (l) {
      var si = byId[String(l.source || "")];
      var ti = byId[String(l.target || "")];
      return {
        si: typeof si === "number" ? si : -1,
        ti: typeof ti === "number" ? ti : -1,
        weight: Number(l.weight || 0.6),
      };
    }).filter(function (l) { return l.si >= 0 && l.ti >= 0; });

    state.nodes = nodes;
    state.links = links;
    state.centerId = String((graph && graph.centerId) || "");
    state.width = width;
    state.height = height;
    state.dpr = dpr;
    canvas.__graphState = state;

    function screenToWorld(x, y) {
      return {
        x: (x - state.panX) / state.zoom,
        y: (y - state.panY) / state.zoom,
      };
    }
    function findNodeAt(screenX, screenY) {
      var p = screenToWorld(screenX, screenY);
      for (var idx = state.nodes.length - 1; idx >= 0; idx -= 1) {
        var n = state.nodes[idx];
        var r = Math.min(12, 5 + (n.degree * 0.2));
        var d = Math.hypot(n.x - p.x, n.y - p.y);
        if (d <= r + 2) return n;
      }
      return null;
    }
    function keepInBounds(n) {
      var m = 22;
      if (n.x < m) { n.x = m; n.vx *= -0.55; }
      if (n.y < m) { n.y = m; n.vy *= -0.55; }
      if (n.x > width - m) { n.x = width - m; n.vx *= -0.55; }
      if (n.y > height - m) { n.y = height - m; n.vy *= -0.55; }
    }

    function drawFrame() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      if (!state.nodes.length) {
        ctx.fillStyle = "#6b7280";
        ctx.font = "14px Inter, sans-serif";
        ctx.fillText("표시할 노드가 없습니다. 클러스터/검색 조건을 확인하세요.", 20, 32);
        state.raf = requestAnimationFrame(drawFrame);
        return;
      }

      for (var li = 0; li < state.links.length; li += 1) {
        var lk = state.links[li];
        var a = state.nodes[lk.si];
        var b = state.nodes[lk.ti];
        var dx = b.x - a.x;
        var dy = b.y - a.y;
        var dist = Math.max(1, Math.hypot(dx, dy));
        var target = 70 + (1 - Math.min(1, lk.weight)) * 70;
        var spring = (dist - target) * 0.0025;
        var fx = (dx / dist) * spring;
        var fy = (dy / dist) * spring;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }

      for (var ni = 0; ni < state.nodes.length; ni += 1) {
        var n = state.nodes[ni];
        for (var s = 0; s < 6; s += 1) {
          if (state.nodes.length < 2) break;
          var pj = (ni * 31 + s * 13 + Date.now()) % state.nodes.length;
          if (pj === ni) continue;
          var p = state.nodes[pj];
          var ddx = n.x - p.x;
          var ddy = n.y - p.y;
          var d2 = (ddx * ddx) + (ddy * ddy);
          if (d2 <= 0.01) continue;
          if (d2 < 3200) {
            var repel = 10 / d2;
            n.vx += ddx * repel;
            n.vy += ddy * repel;
          }
        }
        n.vx += (width * 0.5 - n.x) * 0.00045;
        n.vy += (height * 0.5 - n.y) * 0.00045;
        n.vx *= 0.93;
        n.vy *= 0.93;
        n.x += n.vx;
        n.y += n.vy;
        keepInBounds(n);
      }

      ctx.save();
      ctx.translate(state.panX, state.panY);
      ctx.scale(state.zoom, state.zoom);

      ctx.lineWidth = 1;
      for (var ll = 0; ll < state.links.length; ll += 1) {
        var l = state.links[ll];
        var sa = state.nodes[l.si];
        var sb = state.nodes[l.ti];
        ctx.beginPath();
        ctx.moveTo(sa.x, sa.y);
        ctx.lineTo(sb.x, sb.y);
        ctx.strokeStyle = "rgba(168,179,197,0.55)";
        ctx.stroke();
      }

      state.nodes.forEach(function (n) {
        var isCenter = !!state.centerId && n.id === state.centerId;
        var isHover = !!state.hoveredId && n.id === state.hoveredId;
        var r = Math.min(12, 5 + (n.degree * 0.2) + (isCenter ? 2 : 0) + (isHover ? 1 : 0));
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        if (isCenter) ctx.fillStyle = "#ff6b6b";
        else if (n.highlight) ctx.fillStyle = "#ffd54f";
        else ctx.fillStyle = n.color || "#4a90e2";
        ctx.fill();
        if (isCenter || isHover) {
          ctx.lineWidth = 2;
          ctx.strokeStyle = isCenter ? "rgba(17,24,39,0.7)" : "rgba(31,78,140,0.9)";
          ctx.stroke();
        }
      });

      ctx.restore();
      state.raf = requestAnimationFrame(drawFrame);
    }

    if (!canvas.__graphEventsBound) {
      canvas.addEventListener("mousedown", function (e) {
        var st = canvas.__graphState || {};
        st.dragging = true;
        st.dragMoved = false;
        st.dragStartX = e.clientX;
        st.dragStartY = e.clientY;
        canvas.__graphState = st;
      });
      canvas.addEventListener("mouseup", function () {
        var st = canvas.__graphState || {};
        st.dragging = false;
        canvas.__graphState = st;
      });
      canvas.addEventListener("mouseleave", function () {
        var st = canvas.__graphState || {};
        st.dragging = false;
        st.hoveredId = "";
        canvas.style.cursor = "default";
        canvas.__graphState = st;
        hideNodeTooltip();
      });
      canvas.addEventListener("mousemove", function (e) {
        var st = canvas.__graphState || {};
        var rect = canvas.getBoundingClientRect();
        var x = e.clientX - rect.left;
        var y = e.clientY - rect.top;
        if (st.dragging) {
          var dx = e.clientX - Number(st.dragStartX || e.clientX);
          var dy = e.clientY - Number(st.dragStartY || e.clientY);
          st.panX = Number(st.panX || 0) + dx;
          st.panY = Number(st.panY || 0) + dy;
          st.dragStartX = e.clientX;
          st.dragStartY = e.clientY;
          if (Math.abs(dx) + Math.abs(dy) > 2) st.dragMoved = true;
          canvas.style.cursor = "grabbing";
          canvas.__graphState = st;
          hideNodeTooltip();
          return;
        }
        var hit = findNodeAt(x, y);
        st.hoveredId = hit ? hit.id : "";
        canvas.style.cursor = hit ? "pointer" : "default";
        canvas.__graphState = st;
        if (hit) showNodeTooltip(hit, e.clientX, e.clientY);
        else hideNodeTooltip();
      });
      canvas.addEventListener("wheel", function (e) {
        e.preventDefault();
        var st = canvas.__graphState || {};
        var rect = canvas.getBoundingClientRect();
        var mx = e.clientX - rect.left;
        var my = e.clientY - rect.top;
        var oldZoom = Number(st.zoom || 1);
        var newZoom = oldZoom * (1 + (-e.deltaY * 0.001));
        if (newZoom < 0.5) newZoom = 0.5;
        if (newZoom > 3) newZoom = 3;
        var wx = (mx - Number(st.panX || 0)) / oldZoom;
        var wy = (my - Number(st.panY || 0)) / oldZoom;
        st.zoom = newZoom;
        st.panX = mx - (wx * newZoom);
        st.panY = my - (wy * newZoom);
        canvas.__graphState = st;
      }, { passive: false });
      canvas.addEventListener("click", function (e) {
        var st = canvas.__graphState || {};
        if (st.dragMoved) {
          st.dragMoved = false;
          canvas.__graphState = st;
          return;
        }
        var rect = canvas.getBoundingClientRect();
        var x = e.clientX - rect.left;
        var y = e.clientY - rect.top;
        var hit = findNodeAt(x, y);
        if (!hit || !hit.id) return;
        window.location.href = "./results.html?focus=" + encodeURIComponent(hit.id);
      });
      canvas.__graphEventsBound = true;
    }

    drawFrame();
  }
  function additiveDbNormalized() {
    var raw = window.additiveEffectDB && typeof window.additiveEffectDB === "object" ? window.additiveEffectDB : {};
    var map = {};
    Object.keys(raw).forEach(function (key) {
      var dbRow = raw[key] || {};
      var k = String(key || "").trim().toLowerCase();
      if (!k) return;
      map[k] = {
        name: String(key || "").trim(),
        effects: Array.isArray(dbRow.effects) ? dbRow.effects.slice(0, 8) : [],
        risks: Array.isArray(dbRow.risks) ? dbRow.risks.slice(0, 8) : [],
      };
    });
    return map;
  }
  function additiveMaterialNamesFromRecipe(recipe) {
    var r = recipe || {};
    var out = [];
    var seen = {};
    function pushName(v) {
      var nm = String(v || "").trim();
      if (!nm) return;
      var key = nm.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      out.push(nm);
    }
    var mats = Array.isArray(r.materials) ? r.materials : [];
    mats.forEach(function (m) {
      if (m && typeof m === "object") pushName(m.name || m.material || m.label || "");
      else pushName(m);
    });
    var keys = Array.isArray(r.keyIngredients) ? r.keyIngredients : [];
    keys.forEach(pushName);
    var rawText = String(r.keyIngredientsRaw || r.ingredientsRaw || "").trim();
    if (rawText) {
      rawText.split(/[|,;/\n]+/).forEach(function (part) {
        var clean = String(part || "").replace(/\([^)]*\)/g, "").trim();
        if (clean) pushName(clean);
      });
    }
    return out;
  }
  function ensureRecipeGraphForInsights() {
    var ds = Array.isArray(window.recipeDataset) ? window.recipeDataset : R;
    var dsLen = ds.length;
    var current = window.recipeGraph;
    if (current && current.__datasetLength === dsLen) return current;
    var graph = buildRecipeGraph(ds);
    graph.__datasetLength = dsLen;
    window.recipeGraph = graph;
    return graph;
  }
  function generateAdditiveInsights(recipe) {
    var effects = [];
    var risks = [];
    var db = additiveDbNormalized();
    additiveMaterialNamesFromRecipe(recipe).forEach(function (name) {
      var row = db[String(name || "").trim().toLowerCase()];
      if (!row) return;
      (row.effects || []).forEach(function (x) { effects.push(x); });
      (row.risks || []).forEach(function (x) { risks.push(x); });
    });
    var uniqEffects = Array.from(new Set(effects)).slice(0, 8);
    var uniqRisks = Array.from(new Set(risks)).slice(0, 8);
    return { effects: uniqEffects, risks: uniqRisks };
  }
  function suggestAdditivesByCluster(recipe) {
    var r = recipe || {};
    if (!r.code) return [];
    var graph = ensureRecipeGraphForInsights();
    if (!graph || !Array.isArray(graph.nodes) || !graph.nodes.length) return [];
    var node = graph.nodes.find(function (n) { return String(n && n.id || "") === String(r.code || ""); });
    if (!node) return [];
    var cluster = node.cluster;
    var clusterRecipes = graph.nodes.filter(function (n) { return n && n.cluster === cluster; });
    var materials = {};
    var dataset = Array.isArray(window.recipeDataset) ? window.recipeDataset : R;
    clusterRecipes.forEach(function (n) {
      var row = dataset.find(function (x) { return String(x && x.code || "") === String(n.id || ""); });
      additiveMaterialNamesFromRecipe(row).forEach(function (name) {
        if (!name) return;
        materials[name] = Number(materials[name] || 0) + 1;
      });
    });
    return Object.entries(materials)
      .sort(function (a, b) { return b[1] - a[1]; })
      .slice(0, 5)
      .map(function (x) { return x[0]; });
  }
  function renderAdditiveIntelligence(recipe) {
    var root = document.getElementById("additive-intelligence");
    if (!root) return;
    var insight = generateAdditiveInsights(recipe);
    var clusterSuggest = suggestAdditivesByCluster(recipe);
    var effectsHtml = (insight.effects || []).length
      ? insight.effects.map(function (x) { return "<li>" + esc(String(x || "")) + "</li>"; }).join("")
      : "<li>효과 데이터 없음</li>";
    var risksHtml = (insight.risks || []).length
      ? insight.risks.map(function (x) { return "<li>" + esc(String(x || "")) + "</li>"; }).join("")
      : "<li>리스크 데이터 없음</li>";
    var clusterHtml = (clusterSuggest || []).length
      ? clusterSuggest.map(function (x) { return "<li>" + esc(String(x || "")) + "</li>"; }).join("")
      : "<li>클러스터 추천 없음</li>";
    root.innerHTML = ""
      + "<section class=\"ai-panel\">"
      + "<div class=\"ai-title\">Additive Intelligence</div>"
      + "<div class=\"ai-grid\">"
      + "<article class=\"ai-box\"><div class=\"ai-head\">Expected Effects</div><ul>" + effectsHtml + "</ul></article>"
      + "<article class=\"ai-box\"><div class=\"ai-head\">Risks</div><ul>" + risksHtml + "</ul></article>"
      + "<article class=\"ai-box\"><div class=\"ai-head\">Cluster Suggestions</div><ul>" + clusterHtml + "</ul></article>"
      + "</div>"
      + "</section>";
  }
  function renderRecipeGraph() {
    var root = document.getElementById("recipe-graph");
    if (!root) return;
    var data = Array.isArray(window.recipeDataset) ? window.recipeDataset : R;
    var graph = buildRecipeGraph(data);
    window.recipeGraph = graph;
    root.innerHTML = ""
      + "<section class=\"graph-panel\">"
      + "  <div class=\"graph-title\">Recipe Network Map</div>"
      + "  <div class=\"graph-summary\">"
      + "    Nodes : " + esc(String(graph.nodes.length))
      + "    <br>"
      + "    Links : " + esc(String(graph.links.length))
      + "    <br>"
      + "    Clusters : " + esc(String(graph.clusterCount || 0))
      + "    <br>"
      + "    Center Recipe : " + esc(String(graph.centerId || "-"))
      + "  </div>"
      + "</section>";
    initClusterFilter(graph, function () {
      renderForceGraph(graph, graphClusterValue(), graphSearchValue());
    });
    initGraphSearch(function () {
      renderForceGraph(graph, graphClusterValue(), graphSearchValue());
    });
    renderForceGraph(graph, graphClusterValue(), graphSearchValue());
  }
  function recipeGraphPage() {
    var root = document.getElementById("recipe-graph");
    if (!root) return;
    renderRecipeGraph();
  }
  function recipeEditorRecipeListHtml(rows) {
    var items = Array.isArray(rows) ? rows : [];
    if (!items.length) return '<div class="empty-row">저장된 커스텀 레시피가 없습니다.</div>';
    return items.map(function (r) {
      var code = String((r && r.code) || "");
      var title = String((r && r.title) || code || "-");
      var mCount = Array.isArray(r && r.materials) ? r.materials.length : 0;
      var updatedAt = r && r.updatedAt ? new Date(r.updatedAt).toLocaleString("ko-KR", { hour12: false }) : "-";
      return ''
        + '<article class="editor-list-item">'
        + '<div><strong>' + esc(code) + '</strong><p>' + esc(title) + '</p><span>원료 ' + esc(String(mCount)) + '개 | 수정 ' + esc(updatedAt) + '</span></div>'
        + '<button type="button" class="ghost-btn" data-editor-load="' + esc(code) + '">불러오기</button>'
        + "</article>";
    }).join("");
  }
  function renderEditorPreview(recipe) {
    var root = document.getElementById("editor-preview");
    if (!root) return;
    if (!recipe || !recipe.code) {
      root.innerHTML = '<div class="empty-row">레시피를 입력하고 저장하면 미리보기가 표시됩니다.</div>';
      return;
    }
    var materials = customMaterialNormalize(recipe.materials);
    var rows = materials.length
      ? materials.map(function (m) {
        return "<tr><td>" + esc(m.name) + "</td><td>" + esc(m.value == null ? "-" : String(m.value)) + "</td></tr>";
      }).join("")
      : "<tr><td colspan='2'>원료 정보 없음</td></tr>";
    root.innerHTML = ""
      + "<h3>" + esc(String(recipe.title || recipe.code)) + "</h3>"
      + "<p class='inline-note'>Recipe Code: " + esc(String(recipe.code || "-")) + "</p>"
      + "<table class='recipe-table'><thead><tr><th>원료</th><th>배합량</th></tr></thead><tbody>" + rows + "</tbody></table>";
  }
  function renderRecipeEditorList() {
    var root = document.getElementById("editor-list");
    if (!root) return;
    root.innerHTML = recipeEditorRecipeListHtml(customRecipeRawG());
  }
  function recipeEditorSetForm(recipe) {
    var codeEl = document.getElementById("recipe-code");
    var titleEl = document.getElementById("recipe-title");
    var materialsEl = document.getElementById("recipe-materials");
    if (!codeEl || !titleEl || !materialsEl) return;
    var row = recipe && typeof recipe === "object" ? recipe : {};
    codeEl.value = String(row.code || "");
    titleEl.value = String(row.title || "");
    var mats = customMaterialNormalize(row.materials);
    materialsEl.value = mats.length
      ? JSON.stringify(mats.map(function (m) { return { name: m.name, value: m.value }; }), null, 2)
      : "";
  }
  function saveRecipe() {
    var codeEl = document.getElementById("recipe-code");
    var titleEl = document.getElementById("recipe-title");
    var materialsEl = document.getElementById("recipe-materials");
    if (!codeEl || !titleEl || !materialsEl) return;
    var code = String(codeEl.value || "").trim();
    var title = String(titleEl.value || "").trim();
    var rawText = String(materialsEl.value || "").trim();
    if (!code) {
      alert("Recipe Code를 입력하세요.");
      return;
    }
    if (!rawText) {
      alert("materials JSON을 입력하세요.");
      return;
    }
    var parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (_e) {
      alert("materials JSON 형식이 올바르지 않습니다.");
      return;
    }
    if (!Array.isArray(parsed)) {
      alert("materials JSON은 배열 형식이어야 합니다.");
      return;
    }
    var materials = customMaterialNormalize(parsed);
    if (!materials.length) {
      alert("유효한 원료가 없습니다. name 필드를 확인하세요.");
      return;
    }
    var rows = customRecipeRawG();
    var now = new Date().toISOString();
    var idx = rows.findIndex(function (r) { return String((r && r.code) || "").trim() === code; });
    var prev = idx >= 0 ? rows[idx] : null;
    var next = {
      code: code,
      title: title || (prev && prev.title) || code,
      materials: materials,
      createdAt: prev && prev.createdAt ? prev.createdAt : now,
      updatedAt: now,
    };
    if (idx >= 0) rows[idx] = next;
    else rows.unshift(next);
    customRecipeRawS(rows);
    customRecipes = rows;
    rebuildRuntimeRecipeCollections();
    window.recipeDataset = R.slice();
    renderRecipeEditorList();
    renderEditorPreview(next);
    alert(idx >= 0 ? "Recipe Updated" : "Recipe Saved");
  }
  function recipeEditorPage() {
    var root = document.querySelector("[data-recipe-editor-root]");
    if (!root) return;
    renderRecipeEditorList();
    renderEditorPreview(null);
    var qs = new URLSearchParams(location.search);
    var targetCode = String(qs.get("code") || "").trim();
    var initial = targetCode ? customRecipeFindRaw(targetCode) : null;
    if (initial) {
      recipeEditorSetForm(initial);
      renderEditorPreview(initial);
    }
    root.addEventListener("click", function (ev) {
      var t = ev.target;
      if (!(t instanceof HTMLElement)) return;
      var code = t.getAttribute("data-editor-load");
      if (!code) return;
      var row = customRecipeFindRaw(code);
      if (!row) return;
      recipeEditorSetForm(row);
      renderEditorPreview(row);
    });
  }
  function renderDatasetCheck() {
    var root = document.querySelector(".dataset-report");
    if (!root) return;
    var source = Array.isArray(window.recipeDataset) ? window.recipeDataset : R;
    var report = runDatasetCheck(source);
    var dupList = report.duplicateRecipes.length
      ? ("<ul class='plain-list'>" + report.duplicateRecipes.slice(0, 10).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>")
      : "<p>중복 없음</p>";
    var rangeList = report.rangeErrors.length
      ? ("<ul class='plain-list'>" + report.rangeErrors.slice(0, 10).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>")
      : "<p>범위 오류 없음</p>";
    var missingList = report.missingFields.length
      ? ("<ul class='plain-list'>" + report.missingFields.slice(0, 10).map(function (x) {
        return "<li>" + esc((x.code || "-") + " | " + (x.title || "-")) + "</li>";
      }).join("") + "</ul>")
      : "<p>누락 필드 없음</p>";
    root.innerHTML =
      '<div class="dataset-section"><h3>Duplicate Recipes</h3><p>' + esc(String(report.duplicateRecipes.length)) + "</p>" + dupList + "</div>"
      + '<div class="dataset-section"><h3>Range Errors</h3><p>' + esc(String(report.rangeErrors.length)) + "</p>" + rangeList + "</div>"
      + '<div class="dataset-section"><h3>Missing Fields</h3><p>' + esc(String(report.missingFields.length)) + "</p>" + missingList + "</div>";
  }
  function datasetCheckPage() {
    var root = document.querySelector(".dataset-report");
    if (!root) return;
    renderDatasetCheck();
    runDatasetGuard();
  }
  function importNotebookRecipes(jsonlText, sourceName) {
    var parsed = parseNotebookRecipePayload(jsonlText);
    var source = String(sourceName || "manual-text").trim() || "manual-text";
    var normalizedRows = parsed.rows.map(function (raw) {
      return notebookImportNormalizeRecipe(raw, source);
    }).filter(Boolean);
    var storeCandidates = normalizedRows.map(function (row) {
      return row.storeShape || {
        code: row.code,
        title: row.title,
        source: row.source || "NotebookLM",
        importedAt: row.importedAt || new Date().toISOString(),
        notebookName: row.notebookName || source,
        goal: row.targetProperty || "-",
        materials: notebookImportSplitTokens(row.keyIngredientsRaw || ""),
        formula: notebookImportFormulaObj(row.formulation1kg || row.formulationRaw || ""),
        process: row.sopSteps || [],
        meta: row.analysisMeta || analyzeRecipeMeta(row),
      };
    });
    var api = recipeStoreApiG();
    var currentStore = PERSISTENT_STORE && typeof PERSISTENT_STORE === "object"
      ? PERSISTENT_STORE
      : persistentStoreSnapshotG();
    var mergeResult = null;
    if (api && typeof api.mergeImportedRecipes === "function") {
      mergeResult = api.mergeImportedRecipes(currentStore, storeCandidates, { source: source, threshold: 0.9 });
    }
    if (!mergeResult || !mergeResult.store) {
      var fallbackStore = currentStore && typeof currentStore === "object" ? currentStore : { recipes: [], history: [] };
      var fbRecipes = Array.isArray(fallbackStore.recipes) ? fallbackStore.recipes.slice() : [];
      var fbMap = {};
      fbRecipes.forEach(function (row, idx) {
        if (!row || !row.code) return;
        fbMap[String(row.code)] = idx;
      });
      var fbStat = { imported: 0, updated: 0, skipped: 0, updateCandidates: 0 };
      storeCandidates.forEach(function (row) {
        if (!row || !row.code) {
          fbStat.skipped += 1;
          return;
        }
        var idx = fbMap[String(row.code)];
        if (idx >= 0) {
          fbRecipes[idx] = Object.assign({}, fbRecipes[idx], row, { updatedAt: new Date().toISOString() });
          fbStat.updated += 1;
        } else {
          fbMap[String(row.code)] = fbRecipes.length;
          fbRecipes.push(Object.assign({}, row, { updatedAt: new Date().toISOString() }));
          fbStat.imported += 1;
        }
      });
      fallbackStore.recipes = fbRecipes;
      mergeResult = { store: fallbackStore, result: fbStat };
    }
    var stat = {
      source: source,
      mode: parsed.mode,
      parsed: Number(parsed.parsedCount || 0),
      imported: Number((mergeResult.result || {}).imported || 0),
      updated: Number((mergeResult.result || {}).updated || 0),
      skipped: Number((mergeResult.result || {}).skipped || 0) + Math.max(0, normalizedRows.length - storeCandidates.length),
      updateCandidates: Number((mergeResult.result || {}).updateCandidates || 0),
      errors: parsed.errors.slice(0, 12),
      ts: Date.now(),
    };
    var storeNext = mergeResult.store && typeof mergeResult.store === "object" ? mergeResult.store : { recipes: [], history: [] };
    var historyRows = Array.isArray(storeNext.history) ? storeNext.history.slice() : [];
    historyRows.unshift({
      source: source,
      timestamp: new Date(stat.ts).toISOString(),
      imported: stat.imported,
      updated: stat.updated,
      skipped: stat.skipped,
      parsed: stat.parsed,
      mode: stat.mode,
    });
    storeNext.history = historyRows.slice(0, 120);
    if (api && typeof api.saveRecipeStore === "function") {
      try {
        storeNext = api.saveRecipeStore(storeNext);
      } catch (_e) {}
    }
    persistentStoreApply(storeNext);
    notebookImportRowsS(normalizedRows);
    var logs = notebookImportLogsG();
    logs.unshift(stat);
    notebookImportLogsS(logs);
    rebuildRuntimeRecipeCollections();
    return stat;
  }

  function normalizeMaterial(x) {
    var m = {
      materialId: norm(x.materialId),
      materialKey: norm(x.materialKey),
      standardName: norm(x.standardName),
      standardNameVariants: norm(x.standardNameVariants),
      aliases: norm(x.aliases),
      categoryTags: norm(x.categoryTags),
      roles: norm(x.roles),
      physchemSummary: norm(x.physchemSummary),
      formulationRange: norm(x.formulationRange),
      effectsRisks: norm(x.effectsRisks),
      processSensitivity: norm(x.processSensitivity),
      validationTests: norm(x.validationTests),
      facets: Array.isArray(x.facets) ? x.facets.map(norm).filter(Boolean) : [],
    };
    m.searchBlob = [
      m.standardName,
      m.standardNameVariants,
      m.aliases,
      m.categoryTags,
      m.roles,
      m.physchemSummary,
      m.effectsRisks,
      m.formulationRange,
    ].join(" ").toLowerCase();
    return m;
  }
  function rebuildMaterialIndexes() {
    MM = {};
    MU = {};
    ME = {};
    M.forEach(function (m) {
      MM[m.materialId] = m;
      MU[m.materialId] = 0;
      ME[m.materialId] = { usage: 0, success: 0, failure: 0, pending: 0, unknown: 0 };
    });
    function outcomeClass(row) {
      var txt = [row.outcome || "", row.outcomeReason || ""].join(" ").toLowerCase();
      if (any(txt, ["실패", "fail", "불량", "균열", "crack", "delamination", "박리"])) return "failure";
      if (any(txt, ["성공", "success", "pass", "합격", "양호", "ok"])) return "success";
      if (any(txt, ["보완", "pending", "partial", "개선"])) return "pending";
      return "unknown";
    }
    R.forEach(function (r) {
      if (!r.searchable) return;
      var oc = outcomeClass(r);
      var seenIds = {};
      (r.materialHits || []).forEach(function (h) {
        if (!h.materialId) return;
        if (seenIds[h.materialId]) return;
        seenIds[h.materialId] = true;
        if (!MU[h.materialId]) MU[h.materialId] = 0;
        MU[h.materialId] += 1;
        if (!ME[h.materialId]) ME[h.materialId] = { usage: 0, success: 0, failure: 0, pending: 0, unknown: 0 };
        ME[h.materialId].usage += 1;
        ME[h.materialId][oc] += 1;
      });
    });
  }

  function by(code) {
    return R.find(function (x) { return x.code === code; });
  }
  function similarityApiG() {
    var api = window.CERAKO_RECIPE_SIMILARITY;
    if (!api || typeof api !== "object") return null;
    return api;
  }
  function similarRecipesForRecipe(recipe, limit) {
    var r = recipe || null;
    if (!r || !r.code) return [];
    var api = similarityApiG();
    if (!api || typeof api.findSimilarRecipes !== "function") return [];
    try {
      return api.findSimilarRecipes(r, R, { limit: Number(limit || 5), threshold: 0.6 }) || [];
    } catch (_e) {
      return [];
    }
  }
  function additiveFoundationRows(recipe, limit) {
    var r = recipe || null;
    var api = similarityApiG();
    if (!r || !api || typeof api.recommendAdditives !== "function") return [];
    try {
      var rows = api.recommendAdditives(r) || [];
      return rows.slice(0, Number(limit || 3));
    } catch (_e) {
      return [];
    }
  }
  function similarityScoreText(v) {
    var n = Number(v || 0);
    if (!Number.isFinite(n)) n = 0;
    if (n < 0) n = 0;
    if (n > 1) n = 1;
    return n.toFixed(2);
  }
  function formulationApiG() {
    var api = window.CERAKO_FORMULATION_ENGINE;
    if (!api || typeof api !== "object") return null;
    return api;
  }
  function formulationGoalText(s) {
    var st = s || {};
    return norm(st.formulationGoal || st.aiQuery || "");
  }
  function buildFormulationBundle(goalText, rows) {
    var api = formulationApiG();
    var goal = norm(goalText || "");
    if (!goal || !api) return { goalMeta: null, goalProfile: null, candidates: [] };
    if (typeof api.parseGoalInput !== "function" || typeof api.buildConstraintProfile !== "function" || typeof api.generateCandidateRecipes !== "function") {
      return { goalMeta: null, goalProfile: null, candidates: [] };
    }
    try {
      var goalMeta = api.parseGoalInput(goal) || {};
      goalMeta.goal_text = goal;
      var goalProfile = api.buildConstraintProfile(goalMeta) || {};
      var candidates = api.generateCandidateRecipes(goalProfile, rows || R) || [];
      return {
        goalMeta: goalMeta,
        goalProfile: goalProfile,
        candidates: Array.isArray(candidates) ? candidates.slice(0, 3) : [],
      };
    } catch (_e) {
      return { goalMeta: null, goalProfile: null, candidates: [] };
    }
  }
  function formulationLevelLabel(v) {
    var n = Number(v || 0);
    if (n >= 80) return "High";
    if (n >= 55) return "Mid";
    return "Low";
  }
  function formulationPropertyBar(label, value) {
    var n = Number(value || 0);
    if (!Number.isFinite(n)) n = 0;
    if (n < 0) n = 0;
    if (n > 100) n = 100;
    return "<div class='property-bar'><span>" + esc(label) + "</span><div class='property-track'><i style='width:" + esc(String(n)) + "%'></i></div><strong>" + esc(String(Math.round(n))) + " (" + esc(formulationLevelLabel(n)) + ")</strong></div>";
  }
  function formulationPrefillPayload(candidate, baseRecipe, goalLabel) {
    var c = candidate || null;
    var r = baseRecipe || null;
    if (!c || !r || !r.code) return null;
    var reproPack = recipeReproPack(r);
    var additives = Array.isArray(c.recommended_additives) ? c.recommended_additives.slice(0, 3) : [];
    var additiveLine = additives.length ? additives.join(", ") : "-";
    return {
      ts: Date.now(),
      code: r.code,
      variantName: String(c.title || c.strategy || "Generated Formulation"),
      variantTargetProperty: String(goalLabel || r.targetProperty || ""),
      variantCoreAdditives: additives,
      variantReasonLines: [
        "AI Generated Formulation (" + String(c.strategy || "-") + ")",
        String(c.formula_adjustment || "배합 후보안 조정 포인트"),
      ],
      variantExpectedBenefit: "예측 물성: Flex " + String((c.estimated_property || {}).flexibility_score || 0) + " / Insulation " + String((c.estimated_property || {}).insulation_score || 0),
      variantExpectedRisk: "Heuristic 기반 후보안으로 단계 검증 필요",
      variantDifficulty: String(c.strategy || "Balanced"),
      variantDirections: [String(c.formula_adjustment || "기존 배합 대비 단계 조정")],
      variantDirectionLabel: c.strategy === "Aggressive" ? "치환" : (c.strategy === "Balanced" ? "증가/감소" : "증가"),
      variantStartLine: "기준 " + r.code + "에서 " + additiveLine + " 중심 " + String(c.strategy || "Balanced") + "안을 1차 검증",
      variantTestPoint: String(goalLabel || r.targetProperty || "핵심 물성") + " 추세 확인",
      variantSourceLabel: "AI Formulation",
      baseRecipeCode: r.code,
      materialLabel: additiveLine,
      expected: String(c.formula_adjustment || ""),
      risk: "Heuristic estimate",
      difficulty: String(c.strategy || "Balanced"),
      variantType: String(c.strategy || ""),
      reproStatus: reproPack.statusKey || "not_convertible",
      oneKgBatchTable: (reproPack.rows || []).map(function (x) {
        return {
          name: x.name || "-",
          ratioText: x.ratioText || "-",
          grams: Number(x.grams || 0),
          note: x.note || "-",
        };
      }),
      rawFormulaSummary: (reproPack.rawSummary || []).slice(0, 8),
      processSteps: (reproPack.processSteps || []).slice(0, 16),
      reproWarnings: (reproPack.warnings || []).slice(0, 12),
    };
  }
  function pool(includePartial) {
    return includePartial ? A.concat(B) : A.slice();
  }
  function normalizeCompareCode(raw) {
    if (!raw) return "";
    if (typeof raw === "string") return norm(raw);
    if (typeof raw === "object") return norm(raw.code);
    return "";
  }
  function cmpCodesNormalize(codes) {
    var seen = {};
    return (codes || []).map(normalizeCompareCode).filter(function (code) {
      if (!code || seen[code]) return false;
      if (!by(code)) return false;
      seen[code] = true;
      return true;
    }).slice(0, 5);
  }
  function cmpG() {
    return cmpCodesNormalize(jget(K.compare, []));
  }
  function cmpCtxG() {
    var raw = jget(K.compareCtx, {});
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    return raw;
  }
  function cmpCtxS(map) {
    jset(K.compareCtx, map || {});
  }
  function cmpCtxTrim(codes) {
    var keep = {};
    var src = cmpCtxG();
    (codes || []).forEach(function (code) {
      if (!Array.isArray(src[code])) return;
      keep[code] = src[code].slice(0, 5);
    });
    cmpCtxS(keep);
  }
  function cmpCtxFor(code) {
    var map = cmpCtxG();
    return Array.isArray(map[code]) ? map[code] : [];
  }
  function cmpCtxA(code, ctx) {
    if (!code || !ctx || !ctx.materialId) return;
    var map = cmpCtxG();
    var rows = Array.isArray(map[code]) ? map[code].slice() : [];
    var sig = String(ctx.source || "unknown") + "|" + String(ctx.materialId);
    var normalized = {
      ts: Date.now(),
      source: String(ctx.source || "unknown"),
      materialId: String(ctx.materialId || ""),
      materialLabel: String(ctx.materialLabel || ""),
      recommendationTier: String(ctx.recommendationTier || "bronze").toLowerCase(),
      recommendationTierLabel: String(ctx.recommendationTierLabel || recommendationTierLabel(ctx.recommendationTier || "bronze")),
      role: String(ctx.role || ""),
      expected: String(ctx.expected || ""),
      risk: String(ctx.risk || ""),
      avoidWhen: String(ctx.avoidWhen || ""),
      binderFit: String(ctx.binderFit || ""),
      rangeText: String(ctx.rangeText || ""),
      reviewPoint: String(ctx.reviewPoint || ""),
      difficulty: String(ctx.difficulty || "보통"),
      evidenceSuccess: Number(ctx.evidenceSuccess || 0),
      alternatives: Array.isArray(ctx.alternatives) ? ctx.alternatives.map(String).filter(Boolean) : [],
      goalLabel: String(ctx.goalLabel || ""),
      targetProduct: String(ctx.targetProduct || ""),
      sourceLabel: String(ctx.sourceLabel || ""),
      signature: sig,
    };
    var next = [normalized].concat(rows.filter(function (x) {
      return String(x.signature || "") !== sig;
    })).slice(0, 5);
    map[code] = next;
    cmpCtxS(map);
  }
  function cmpS(codes) {
    var normalized = cmpCodesNormalize(codes || []).slice(0, 3);
    jset(K.compare, normalized);
    compareState.selected = normalized.slice(0, 3);
    compareList = compareState.selected.slice(0, 3);
    cmpCtxTrim(normalized);
    document.querySelectorAll("[data-compare-count]").forEach(function (n) { n.textContent = String(normalized.length); });
  }
  function cmpA(code, ctx) {
    var safeCode = norm(code);
    if (!safeCode) return "레시피 코드가 없습니다.";
    var cur = cmpG();
    if (cur.indexOf(safeCode) >= 0) {
      if (ctx) cmpCtxA(safeCode, ctx);
      return ctx ? "이미 비교셋에 포함되어 있습니다. 추가 물질 컨텍스트를 갱신했습니다." : "이미 비교셋에 포함되어 있습니다.";
    }
    if (cur.length >= 3) return "비교는 최대 3개까지 가능합니다.";
    cur.push(safeCode);
    cmpS(cur);
    if (ctx) cmpCtxA(safeCode, ctx);
    return ctx ? "비교셋에 추가했습니다. 추가 물질 컨텍스트도 저장했습니다." : "비교셋에 추가했습니다.";
  }
  function compareStateSync() {
    compareState.selected = cmpG().slice(0, 3);
    compareList = compareState.selected.slice(0, 3);
  }
  function compareIsSelected(code) {
    var safe = norm(code);
    return !!safe && compareList.indexOf(safe) >= 0;
  }
  function compareRecipeMaterials(recipe) {
    var r = recipe || {};
    var picks = previewIngredients(r, 5);
    if (picks.length) return picks;
    var raw = String(r.keyIngredientsRaw || r.ingredientsRaw || "").trim();
    if (!raw) return [];
    return raw.split(",").map(function (x) { return norm(x); }).filter(Boolean).slice(0, 5);
  }
  function compareFormulaSummary(recipe) {
    var r = recipe || {};
    var raw = String(r.formulation1kg || r.formulationRaw || "").trim();
    if (raw) return raw.slice(0, 110);
    var picks = previewIngredients(r, 3);
    if (picks.length) return picks.join(" / ");
    return "-";
  }
  function buildExplainData(recipe) {
    var r = recipe || {};
    var materials = Array.isArray(r.materials) && r.materials.length
      ? r.materials
      : compareRecipeMaterials(r).map(function (name) { return { name: name }; });
    var effects = [];
    var risks = [];
    var signals = [];
    materials.forEach(function (m) {
      var label = "";
      if (m && typeof m === "object") label = String(m.name || m.material || m.label || "");
      else label = String(m || "");
      var name = label.toLowerCase();
      if (!name) return;
      if (name.indexOf("metakaolin") >= 0 || name.indexOf("메타카올린") >= 0) effects.push("Al-Si network 형성으로 강도 증가");
      if (name.indexOf("fly ash") >= 0 || name.indexOf("플라이 애시") >= 0) effects.push("미세 충전 + 장기 강도 향상");
      if (name.indexOf("slag") >= 0 || name.indexOf("슬래그") >= 0) effects.push("초기 강도 상승");
      if (name.indexOf("silica") >= 0 || name.indexOf("실리카") >= 0) effects.push("구조 치밀화");
      if (name.indexOf("pva") >= 0 || name.indexOf("polyvinyl alcohol") >= 0) risks.push("유기물로 인한 내열성 저하 가능");
      if (name.indexOf("koh") >= 0 || name.indexOf("naoh") >= 0 || name.indexOf("수산화나트륨") >= 0) risks.push("알칼리 농도 과다 시 취성 증가");
    });
    signals.push("배합 원료 수: " + String(materials.length));
    signals.push("재현성 신호: " + (r.tier ? String(r.tier) : "-"));
    signals.push("추천 점수: " + recipeScoreLabel(r));
    if (!effects.length) effects.push("핵심 효과는 상세 원료 조합에서 추가 검토 필요");
    if (!risks.length) risks.push("중대 리스크 신호 없음 (실험 전 원료별 검토 권장)");
    return {
      effects: effects.slice(0, 6),
      risks: risks.slice(0, 6),
      signals: signals.slice(0, 6),
    };
  }
  function renderExplainPanel(recipe, explain) {
    var root = document.getElementById("explain-panel");
    if (!root) return;
    var r = recipe || {};
    var ex = explain || { effects: [], risks: [], signals: [] };
    var effectHtml = (ex.effects || []).map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("");
    var riskHtml = (ex.risks || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("");
    var signalHtml = (ex.signals || []).map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("");
    root.innerHTML = "<section class='explain-panel'><div class='explain-title'>Recommendation Explain — " + esc(r.title || r.code || "-") + "</div><div class='explain-grid'><article class='explain-box'><h4 class='explain-head'>예상 효과</h4><ul>" + effectHtml + "</ul></article><article class='explain-box'><h4 class='explain-head'>리스크</h4><ul>" + riskHtml + "</ul></article><article class='explain-box'><h4 class='explain-head'>배합 신호</h4><ul>" + signalHtml + "</ul></article></div></section>";
    renderAdditiveIntelligence(recipe);
    renderResearchWorkflow();
  }
  function clearExplainPanel() {
    var root = document.getElementById("explain-panel");
    if (!root) return;
    root.innerHTML = "";
    var aiRoot = document.getElementById("additive-intelligence");
    if (aiRoot) aiRoot.innerHTML = "";
    renderResearchWorkflow();
  }
  function explainRecipe(code) {
    var safe = normalizeCompareCode(code);
    if (!safe) return;
    var recipe = by(safe);
    if (!recipe && Array.isArray(window.recipeDataset)) {
      recipe = window.recipeDataset.find(function (r) { return normalizeCompareCode(r && r.code) === safe; }) || null;
    }
    if (!recipe) return;
    var explain = buildExplainData(recipe);
    renderExplainPanel(recipe, explain);
  }
  window.explainRecipe = explainRecipe;
  function variantBaseMaterials(recipe) {
    var rows = recipeFormulaRows(recipe || {});
    if (!rows.length) rows = (previewIngredients(recipe || {}, 5) || []).map(function (name) {
      return { material: String(name || "-"), amount: "-" };
    });
    return rows.map(function (row) {
      var name = String((row && row.material) || (row && row.name) || "-").trim() || "-";
      var amountText = String((row && row.amount) || (row && row.value) || "").trim();
      var match = amountText.match(/-?\d+(?:\.\d+)?/);
      var numeric = match ? Number(match[0]) : null;
      var unit = "";
      if (match) {
        var idx = amountText.indexOf(match[0]);
        unit = String(amountText.slice(idx + match[0].length)).trim();
      }
      return {
        name: name,
        value: numeric,
        unit: unit,
        raw: amountText || "-",
      };
    }).slice(0, 10);
  }
  function variantShiftValue(base, pct) {
    if (!base || typeof base.value !== "number" || Number.isNaN(base.value)) return base.raw || "-";
    var next = +(base.value * (1 + pct)).toFixed(2);
    return String(next) + (base.unit ? (" " + base.unit) : "");
  }
  function buildVariantSet(recipe) {
    var base = variantBaseMaterials(recipe || {});
    return [
      {
        type: "conservative",
        title: "보수안",
        materials: base.map(function (m) { return { name: m.name, value: variantShiftValue(m, -0.05) }; }),
      },
      {
        type: "balanced",
        title: "균형안",
        materials: base.map(function (m) { return { name: m.name, value: variantShiftValue(m, 0) }; }),
      },
      {
        type: "aggressive",
        title: "공격안",
        materials: base.map(function (m) { return { name: m.name, value: variantShiftValue(m, 0.08) }; }),
      },
    ];
  }
  function renderVariantCard(v) {
    var rows = (v && Array.isArray(v.materials) ? v.materials : []).map(function (m) {
      return "<tr><td>" + esc((m && m.name) || "-") + "</td><td>" + esc((m && m.value) || "-") + "</td></tr>";
    }).join("");
    return "<article class='variant-card'><div class='variant-header'>" + esc((v && v.title) || "-") + "</div>"
      + "<table class='variant-table'><thead><tr><th>Material</th><th>Ratio</th></tr></thead><tbody>" + rows + "</tbody></table></article>";
  }
  function renderVariantPanel(variants, recipe) {
    var root = document.getElementById("variant-panel");
    if (!root) return;
    var recipeTitle = String((recipe && (recipe.title || recipe.code)) || "-");
    var cards = (variants || []).map(renderVariantCard).join("");
    root.innerHTML = "<section class='variant-panel'><div class='variant-title'>Variant Suggestions — " + esc(recipeTitle) + "</div><div class='variant-grid'>" + cards + "</div></section>";
    renderResearchWorkflow();
  }
  function clearVariantPanel() {
    var root = document.getElementById("variant-panel");
    if (!root) return;
    root.innerHTML = "";
    renderResearchWorkflow();
  }
  function generateCompareVariantsByCode(code) {
    var safe = normalizeCompareCode(code);
    if (!safe) return;
    var recipe = by(safe);
    if (!recipe && Array.isArray(window.recipeDataset)) {
      recipe = window.recipeDataset.find(function (r) { return normalizeCompareCode(r && r.code) === safe; }) || null;
    }
    if (!recipe) return;
    var variants = buildVariantSet(recipe);
    renderVariantPanel(variants, recipe);
  }
  window.generateVariants = generateCompareVariantsByCode;
  function renderCompareCard(recipe) {
    var r = recipe || {};
    var scoreText = String(r.score || recipeScoreLabel(r) || "-");
    var rate = getRecipeSuccessRate(r.code);
    var reproText = r.tier === "A" ? "A (재현 가능)" : (r.tier ? (String(r.tier) + " (재현 검토)") : "-");
    var materials = compareRecipeMaterials(r);
    var formula = compareFormulaSummary(r);
    var jsCode = String(r.code || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    return '<article class="compare-card">'
      + '<h4 class="compare-header">' + esc(r.title || r.code || "-") + "</h4>"
      + '<p class="compare-row"><b>Code</b> : ' + esc(r.code || "-") + "</p>"
      + '<p class="compare-row"><b>배합</b> : ' + esc(formula) + "</p>"
      + '<p class="compare-row"><b>Score</b> : ' + esc(scoreText) + "</p>"
      + '<p class="compare-row success-rate"><b>Success Rate</b> : ' + esc(rate == null ? "No Data" : (String(rate) + "%")) + "</p>"
      + '<p class="compare-row"><b>재현성</b> : ' + esc(reproText) + "</p>"
      + '<div class="compare-row"><b>핵심 원료</b><div class="compare-materials">'
      + (materials.length
        ? materials.map(function (m) { return '<span class="tag">' + esc(m) + "</span>"; }).join("")
        : '<span class="tag">-</span>')
      + '</div></div><div class="compare-actions"><button type="button" class="ghost-btn explain-btn" onclick="explainRecipe(\'' + jsCode + '\')">근거 보기</button><button type="button" class="ghost-btn variant-btn" onclick="generateVariants(\'' + jsCode + '\')">Variant 생성</button><button type="button" class="secondary-btn start-exp-btn" onclick="startExperiment(\'' + jsCode + '\')">실험 시작</button></div></article>';
  }
  function renderComparePanel() {
    var panel = document.getElementById("compare-panel");
    if (!panel) return;
    compareList = compareList.map(normalizeCompareCode).filter(Boolean).slice(0, 3);
    if (!compareList.length) {
      panel.innerHTML = "";
      clearVariantPanel();
      clearExplainPanel();
      return;
    }
    var recipes = compareList.map(by).filter(Boolean);
    panel.innerHTML = '<section class="compare-panel-inline"><div class="compare-title">Recipe Compare (' + esc(String(recipes.length)) + ')</div><div class="compare-grid">'
      + recipes.map(renderCompareCard).join("")
      + "</div></section>";
  }
  function toggleCompare(code) {
    var safe = normalizeCompareCode(code);
    if (!safe) return;
    compareStateSync();
    compareList = compareState.selected.slice(0, 3);
    if (compareList.indexOf(safe) >= 0) {
      compareList = compareList.filter(function (x) { return x !== safe; });
    } else {
      if (compareList.length >= 3) {
        alert("최대 3개 레시피만 비교 가능합니다.");
        return;
      }
      compareList.push(safe);
    }
    compareState.selected = compareList.slice(0, 3);
    cmpS(compareState.selected.slice());
    updateComparePanel();
    renderComparePanel();
    renderResearchWorkflow();
  }
  window.toggleCompare = toggleCompare;
  function compareToggleHtml(code) {
    var safe = norm(code);
    var checked = compareIsSelected(safe) ? " checked" : "";
    var jsCode = String(safe || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    return '<label class="compare-check compare-toggle"><input type="checkbox" data-compare-select data-inline-toggle="1" data-recipe-id="'
      + esc(safe) + '" onchange="toggleCompare(\'' + jsCode + '\')"' + checked + ">Compare</label>";
  }
  function comparePropertyBand(recipe, keysHigh, keysLow) {
    var src = String([
      recipe && recipe.targetProperty,
      recipe && recipe.title,
      recipe && recipe.keyIngredientsRaw,
      recipe && recipe.ingredientsRaw,
      recipe && recipe.outcomeReason
    ].join(" ")).toLowerCase();
    var high = (keysHigh || []).some(function (k) { return src.indexOf(String(k).toLowerCase()) >= 0; });
    var low = (keysLow || []).some(function (k) { return src.indexOf(String(k).toLowerCase()) >= 0; });
    if (high && !low) return "High";
    if (low && !high) return "Low";
    return "Medium";
  }
  function buildCompareMatrix(recipes) {
    return (recipes || []).map(function (r) {
      return {
        id: r.code || r.id || "-",
        strength: comparePropertyBand(r, ["고강도", "강도", "압축", "hardness"], ["유연", "경량"]),
        density: comparePropertyBand(r, ["경량", "저밀도", "foam", "porous"], ["고밀도", "치밀"]),
        durability: comparePropertyBand(r, ["내수", "내산", "난연", "내화", "내구", "표면경도"], ["취성", "균열", "흡수"]),
      };
    });
  }
  function compareMatrixTableHtml(matrixRows) {
    if (!matrixRows.length) return "<div class='empty-row'>선택된 레시피가 없습니다.</div>";
    var rowsHtml = matrixRows.map(function (x) {
      return "<tr><td><strong>" + esc(x.id) + "</strong></td><td>" + esc(x.strength) + "</td><td>" + esc(x.density) + "</td><td>" + esc(x.durability) + "</td></tr>";
    }).join("");
    return "<table class='compare-matrix-table'><thead><tr><th>Recipe</th><th>Strength</th><th>Density</th><th>Durability</th></tr></thead><tbody>" + rowsHtml + "</tbody></table>";
  }
  function updateComparePanel() {
    var panel = document.getElementById("comparePanel");
    compareState.selected = compareState.selected.map(normalizeCompareCode).filter(Boolean).slice(0, 3);
    compareList = compareState.selected.slice(0, 3);
    if (panel) {
      if (!compareState.selected.length) {
        panel.classList.add("hidden");
      } else {
        panel.classList.remove("hidden");
        var recipes = compareState.selected.map(by).filter(Boolean);
        var matrixRows = buildCompareMatrix(recipes);
        var table = document.getElementById("compareTable");
        if (table) table.innerHTML = compareMatrixTableHtml(matrixRows);
        var openBtn = panel.querySelector("[data-compare-open]");
        if (openBtn && !openBtn.dataset.bound) {
          openBtn.dataset.bound = "1";
          openBtn.addEventListener("click", function () {
            cmpS(compareState.selected.slice(0, 3));
            location.href = "./compare.html";
          });
        }
      }
    }
    document.querySelectorAll("[data-compare-select]").forEach(function (node) {
      var code = normalizeCompareCode(node.getAttribute("data-recipe-id") || (node.closest(".recipe-card") || {}).dataset && node.closest(".recipe-card").dataset.recipeId);
      if (!code) return;
      node.checked = compareIsSelected(code);
    });
    renderComparePanel();
  }
  function bindCompareSelectionRuntime(root) {
    if (!root || root.dataset.compareRuntimeBound) return;
    root.dataset.compareRuntimeBound = "1";
    compareStateSync();
    updateComparePanel();
    root.addEventListener("change", function (ev) {
      var target = ev.target;
      if (!(target instanceof HTMLElement) || !target.matches("[data-compare-select]")) return;
      var card = target.closest(".recipe-card");
      var code = normalizeCompareCode(target.getAttribute("data-recipe-id") || (card && card.dataset ? card.dataset.recipeId : ""));
      if (!code) return;
      var before = compareIsSelected(code);
      var now = !!target.checked;
      if (before === now) {
        updateComparePanel();
        return;
      }
      toggleCompare(code);
      target.checked = compareIsSelected(code);
    });
  }
  function recG() { return jget(K.recent, []); }
  function recS(code) {
    if (!code) return;
    var arr = recG().filter(function (x) { return x !== code; });
    arr.unshift(code);
    jset(K.recent, arr.slice(0, 12));
  }
  function favG() { return jget(K.fav, []); }
  function favT(code) {
    var a = favG();
    if (a.indexOf(code) >= 0) {
      jset(K.fav, a.filter(function (x) { return x !== code; }));
      return false;
    }
    a.unshift(code);
    jset(K.fav, a.slice(0, 60));
    return true;
  }
  function logG() { return jget(K.logs, []); }
  function logS(rows) { jset(K.logs, rows.slice(0, 60)); }
  function recipeVariantTimestamp(v) {
    var n = Number(v || 0);
    if (Number.isFinite(n) && n > 0) return n;
    var p = Date.parse(String(v || ""));
    return Number.isFinite(p) && p > 0 ? p : 0;
  }
  function recipeVariantNormalize(raw) {
    var src = raw && typeof raw === "object" ? raw : {};
    var baseCode = String(src.baseRecipeCode || src.recipeCode || "").trim();
    var createdMs = recipeVariantTimestamp(src.createdAt) || Date.now();
    var variantCode = String(src.variantCode || "").trim();
    if (!variantCode) {
      variantCode = baseCode ? (baseCode + "-VAR-000") : ("VAR-" + String(createdMs));
    }
    var effectText = String(src.expectedEffect || src.effect || "").trim();
    return {
      variantCode: variantCode,
      baseRecipeCode: baseCode,
      strategy: String(src.strategy || "Balanced").trim() || "Balanced",
      additive: String(src.additive || "-").trim() || "-",
      expectedEffect: effectText || "-",
      effect: effectText || "-",
      risk: String(src.risk || "medium").trim() || "medium",
      difficulty: String(src.difficulty || "medium").trim() || "medium",
      createdAt: new Date(createdMs).toISOString(),
    };
  }
  function recipeVariantsSort(rows) {
    return (rows || []).slice().sort(function (a, b) {
      var bt = recipeVariantTimestamp(b && b.createdAt);
      var at = recipeVariantTimestamp(a && a.createdAt);
      if (bt !== at) return bt - at;
      return String(a && a.variantCode || "").localeCompare(String(b && b.variantCode || ""));
    });
  }
  function recipeVariantsG() {
    var raw = jget(K.recipeVariants, []);
    var rows = Array.isArray(raw) ? raw.map(recipeVariantNormalize) : [];
    var seen = {};
    var out = [];
    recipeVariantsSort(rows).forEach(function (row) {
      if (!row.baseRecipeCode || !row.variantCode) return;
      var key = String(row.variantCode).toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      out.push(row);
    });
    return out;
  }
  function recipeVariantsS(rows) {
    var normalized = (rows || []).map(recipeVariantNormalize);
    jset(K.recipeVariants, recipeVariantsSort(normalized).slice(0, 300));
  }
  function recipeVariantsForBase(baseRecipeCode) {
    var code = String(baseRecipeCode || "").trim();
    if (!code) return [];
    return recipeVariantsG().filter(function (x) { return x.baseRecipeCode === code; });
  }
  function recipeVariantByCode(variantCode) {
    var code = String(variantCode || "").trim();
    if (!code) return null;
    return recipeVariantsG().find(function (x) { return x.variantCode === code; }) || null;
  }
  function nextRecipeVariantCode(baseRecipeCode) {
    var base = String(baseRecipeCode || "").trim();
    if (!base) return "VAR-001";
    var maxIdx = 0;
    recipeVariantsForBase(base).forEach(function (x) {
      var m = String(x.variantCode || "").match(/-VAR-(\d+)$/i);
      if (!m) return;
      var n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxIdx) maxIdx = n;
    });
    var next = maxIdx + 1;
    return base + "-VAR-" + String(next).padStart(3, "0");
  }
  function createRecipeVariant(recipe, recommendation) {
    var r = recipe || {};
    if (!r.code) return null;
    var rec = recommendation || {};
    var effectText = String(rec.effect || rec.expectedEffect || "").trim() || "-";
    var row = recipeVariantNormalize({
      variantCode: nextRecipeVariantCode(r.code),
      baseRecipeCode: r.code,
      strategy: String(rec.strategy || "Balanced"),
      additive: String(rec.additive || "-"),
      expectedEffect: effectText,
      effect: effectText,
      risk: String(rec.risk || "medium"),
      difficulty: String(rec.difficulty || "medium"),
      createdAt: new Date().toISOString(),
    });
    var nextRows = recipeVariantsG();
    nextRows.unshift(row);
    recipeVariantsS(nextRows);
    return row;
  }
  function recipeVariantPrefillPayload(variant, recipe) {
    var v = variant || null;
    var r = recipe || null;
    if (!v || !r || !r.code) return null;
    var reproPack = recipeReproPack(r);
    var additiveLabel = String(v.additive || "-");
    var startLine = "기준 배합에서 " + additiveLabel + " 중심으로 " + String(v.strategy || "Balanced") + " variant를 1차 검증";
    return {
      ts: Date.now(),
      code: r.code,
      variantName: String(v.strategy || "Balanced") + " Variant",
      variantTargetProperty: String(r.targetProperty || ""),
      variantCoreAdditives: additiveLabel && additiveLabel !== "-" ? [additiveLabel] : [],
      variantReasonLines: [
        "Generated Variant " + String(v.variantCode || "") + " 기반",
        String(v.expectedEffect || "Additive 효과 검증"),
      ],
      variantExpectedBenefit: String(v.expectedEffect || ""),
      variantExpectedRisk: String(v.risk || ""),
      variantDifficulty: String(v.difficulty || "medium"),
      variantDirections: ["증가/감소/치환 방향은 Variant 메모 기준으로 점검"],
      variantDirectionLabel: "치환",
      variantStartLine: startLine,
      variantTestPoint: String(r.targetProperty || "핵심 물성") + " 변화와 공정 안정성 확인",
      variantSourceLabel: "Recipe Variant",
      baseRecipeCode: r.code,
      materialLabel: additiveLabel,
      expected: String(v.expectedEffect || ""),
      risk: String(v.risk || ""),
      difficulty: String(v.difficulty || "medium"),
      variantType: String(v.strategy || ""),
      reproStatus: reproPack.statusKey || "not_convertible",
      oneKgBatchTable: (reproPack.rows || []).map(function (x) {
        return {
          name: x.name || "-",
          ratioText: x.ratioText || "-",
          grams: Number(x.grams || 0),
          note: x.note || "-",
        };
      }),
      rawFormulaSummary: (reproPack.rawSummary || []).slice(0, 8),
      processSteps: (reproPack.processSteps || []).slice(0, 16),
      reproWarnings: (reproPack.warnings || []).slice(0, 12),
    };
  }
  function expStatusDefs() {
    return [
      { key: "pending", label: "대기", chip: "pending" },
      { key: "planned", label: "계획", chip: "pending" },
      { key: "in_progress", label: "진행중", chip: "success" },
      { key: "done", label: "완료", chip: "success" },
      { key: "paused", label: "보류", chip: "failure" },
    ];
  }
  function expStatusLabel(status) {
    var s = expStatusDefs().find(function (x) { return x.key === status; });
    return s ? s.label : "계획";
  }
  function expStatusChip(status) {
    var s = expStatusDefs().find(function (x) { return x.key === status; }) || expStatusDefs()[0];
    return '<span class="summary-chip ' + esc(s.chip) + '">' + esc(s.label) + "</span>";
  }
  function expSessionId() {
    return "sess_" + Date.now() + "_" + Math.floor(Math.random() * 100000);
  }
  function expSessionGoalKeyFromLabel(goalLabel, recipe) {
    var byLabel = materialGoalDefByLabel(String(goalLabel || "").trim());
    if (byLabel) return byLabel.key;
    var byRecipe = inferGoalDefForRecipe(recipe || {});
    if (byRecipe) return byRecipe.key;
    return "";
  }
  function expSessionNormalize(raw) {
    var now = Date.now();
    var status = String(raw && raw.status || "planned");
    if (["pending", "planned", "in_progress", "done", "paused"].indexOf(status) < 0) status = "planned";
    return {
      sessionId: String(raw && raw.sessionId || expSessionId()),
      createdAt: Number(raw && raw.createdAt || now),
      updatedAt: Number(raw && raw.updatedAt || now),
      status: status,
      goalKey: String(raw && raw.goalKey || ""),
      goal: String(raw && raw.goal || raw && raw.goalLabel || ""),
      materialId: String(raw && raw.materialId || ""),
      baseRecipeCode: String(raw && raw.baseRecipeCode || ""),
      recipeCode: String(raw && raw.recipeCode || raw && raw.baseRecipeCode || ""),
      variantType: String(raw && raw.variantType || ""),
      primaryPickTitle: String(raw && raw.primaryPickTitle || ""),
      actualFormulaText: String(raw && raw.actualFormulaText || ""),
      formula: String(raw && raw.formula || raw && raw.actualFormulaText || ""),
      changePointsText: String(raw && raw.changePointsText || ""),
      processMemoText: String(raw && raw.processMemoText || ""),
      process: String(raw && raw.process || raw && raw.processMemoText || ""),
      curing: String(raw && raw.curing || ""),
      batch: String(raw && raw.batch || ""),
      observationText: String(raw && raw.observationText || ""),
      resultSignalText: String(raw && raw.resultSignalText || ""),
      resultStatus: String(raw && raw.resultStatus || ""),
      resultNotes: String(raw && raw.resultNotes || ""),
      operator: String(raw && raw.operator || ""),
      nextActionText: String(raw && raw.nextActionText || ""),
      reExperimentFlag: String(raw && raw.reExperimentFlag || ""),
      holdReasonText: String(raw && raw.holdReasonText || ""),
      watchPoints: Array.isArray(raw && raw.watchPoints) ? raw.watchPoints.map(String).filter(Boolean).slice(0, 6) : [],
      stopSignals: Array.isArray(raw && raw.stopSignals) ? raw.stopSignals.map(String).filter(Boolean).slice(0, 6) : [],
      materialLabel: String(raw && raw.materialLabel || ""),
      goalLabel: String(raw && raw.goalLabel || ""),
      coreAdditives: Array.isArray(raw && raw.coreAdditives) ? raw.coreAdditives.map(String).filter(Boolean).slice(0, 4) : [],
      reproStatus: String(raw && raw.reproStatus || ""),
      oneKgBatchTable: Array.isArray(raw && raw.oneKgBatchTable) ? raw.oneKgBatchTable.slice(0, 30) : [],
      rawFormulaSummary: Array.isArray(raw && raw.rawFormulaSummary) ? raw.rawFormulaSummary.map(String).filter(Boolean).slice(0, 8) : [],
      processSteps: Array.isArray(raw && raw.processSteps) ? raw.processSteps.map(String).filter(Boolean).slice(0, 16) : [],
      reproWarnings: Array.isArray(raw && raw.reproWarnings) ? raw.reproWarnings.map(String).filter(Boolean).slice(0, 12) : [],
      evaluation: String(raw && raw.evaluation || "보완"),
    };
  }
  function expSessionsSort(rows) {
    return (rows || []).slice().sort(function (a, b) {
      if (b.updatedAt !== a.updatedAt) return b.updatedAt - a.updatedAt;
      return String(a.sessionId).localeCompare(String(b.sessionId));
    });
  }
  function expSessionsG() {
    var raw = jget(K.expSessions, []);
    var rows = Array.isArray(raw) ? raw.map(expSessionNormalize) : [];
    return expSessionsSort(rows);
  }
  function expSessionsS(rows) {
    var normalized = expSessionsSort((rows || []).map(expSessionNormalize)).slice(0, 120);
    jset(K.expSessions, normalized);
    jset(K.experimentSessions, normalized.map(function (x) {
      return {
        sessionId: x.sessionId,
        recipeCode: x.recipeCode || x.baseRecipeCode || "",
        goal: x.goal || x.goalLabel || "",
        formula: x.formula || x.actualFormulaText || "",
        process: x.process || x.processMemoText || "",
        curing: x.curing || "",
        batch: x.batch || "",
        createdAt: x.createdAt,
        updatedAt: x.updatedAt,
        status: x.status || "pending",
        resultStatus: x.resultStatus || "",
        notes: x.resultNotes || "",
        operator: x.operator || "",
      };
    }));
  }
  function expSessionLastIdG() {
    return String(localStorage.getItem(K.expSessionLast) || "");
  }
  function expSessionLastIdS(sessionId) {
    if (!sessionId) return;
    localStorage.setItem(K.expSessionLast, String(sessionId));
  }
  function expSessionTitle(session) {
    if (!session) return "-";
    if (session.primaryPickTitle) return session.primaryPickTitle;
    if (session.baseRecipeCode) return session.baseRecipeCode + " 세션";
    return "실험 세션";
  }
  function experimentLogNormalize(raw) {
    var src = raw && typeof raw === "object" ? raw : {};
    return {
      id: Number(src.id || Date.now()),
      recipeCode: String(src.recipeCode || src.code || ""),
      recipe: String(src.recipe || src.recipeTitle || src.recipeCode || "-"),
      title: String(src.title || src.recipe || src.recipeTitle || src.recipeCode || "-"),
      purpose: String(src.purpose || src.objective || ""),
      recipeUsed: String(src.recipeUsed || src.recipeCode || src.code || ""),
      additives: Array.isArray(src.additives) ? src.additives.map(String).filter(Boolean).slice(0, 4) : [],
      date: String(src.date || new Date().toISOString()),
      status: String(src.status || "in-progress"),
      note: String(src.note || src.notes || ""),
      notes: String(src.notes || src.note || ""),
      observation: String(src.observation || src.observationResult || ""),
      reproducibility: src.reproducibility == null ? null : String(src.reproducibility),
    };
  }
  function experimentLogsG() {
    var rows = Array.isArray(experimentDB) ? experimentDB : [];
    return rows.map(experimentLogNormalize).sort(function (a, b) {
      return Number(b.id || 0) - Number(a.id || 0);
    });
  }
  function experimentLogsS(rows) {
    experimentDB = (Array.isArray(rows) ? rows : []).map(experimentLogNormalize).slice(0, 200);
    jset(K.experimentDB, experimentDB);
  }
  function createExperimentLog(recipe) {
    var r = recipe || {};
    var additives = previewAdditives(r, null, 2);
    var record = experimentLogNormalize({
      id: Date.now(),
      recipeCode: String(r.code || ""),
      recipe: String(r.title || r.code || "Unknown Recipe"),
      title: String(r.title || r.code || "실험"),
      purpose: String((r.targetProperty || "").trim() ? (r.targetProperty + " 성능 확인") : "추천 레시피 검증"),
      recipeUsed: String(r.code || ""),
      additives: additives,
      date: new Date().toISOString(),
      status: "in-progress",
      note: "",
      observation: "",
    });
    var rows = experimentLogsG();
    rows.unshift(record);
    experimentLogsS(rows);
    return record;
  }
  function createExperiment(recipe) {
    var r = recipe || {};
    var base = createExperimentLog(r);
    var rows = experimentLogsG();
    var next = rows.map(function (row) {
      if (Number(row.id) !== Number(base.id)) return row;
      return experimentLogNormalize({
        id: row.id,
        recipeCode: row.recipeCode || String(r.code || ""),
        recipe: row.recipe || String(r.title || r.code || "Unknown Recipe"),
        title: String(r.title || row.recipe || r.code || ""),
        purpose: row.purpose || String((r.targetProperty || "").trim() ? (r.targetProperty + " 성능 확인") : "추천 레시피 검증"),
        recipeUsed: row.recipeUsed || String(r.code || row.recipeCode || ""),
        additives: row.additives,
        date: row.date,
        status: row.status || "in-progress",
        note: row.note || "",
        notes: row.note || "",
        observation: row.observation || "",
        reproducibility: r.tier || null,
      });
    });
    experimentLogsS(next);
    return base;
  }
  function startExperiment(code) {
    var safe = norm(code);
    if (!safe) return;
    var row = by(safe);
    if (!row && Array.isArray(window.recipeDataset)) {
      row = window.recipeDataset.find(function (x) { return String(x && x.code || "").trim() === safe; }) || null;
    }
    if (!row) return;
    createExperiment(row);
    renderResearchWorkflow();
    alert("실험 기록이 생성되었습니다.");
    location.href = "./experiment-log.html?code=" + encodeURIComponent(safe);
  }
  window.startExperiment = startExperiment;
  function learningDbNormalize(raw) {
    var src = raw && typeof raw === "object" ? raw : {};
    var out = {};
    Object.keys(src).forEach(function (code) {
      var row = src[code] && typeof src[code] === "object" ? src[code] : {};
      out[String(code || "")] = {
        success: Math.max(0, Number(row.success || 0)),
        fail: Math.max(0, Number(row.fail || 0)),
      };
    });
    return out;
  }
  function learningDbSave() {
    learningDB = learningDbNormalize(learningDB);
    jset(K.learningDB, learningDB);
  }
  function updateLearning(recipeCode, status, prevStatus) {
    var code = String(recipeCode || "").trim();
    if (!code) return;
    if (!learningDB || typeof learningDB !== "object") learningDB = {};
    if (!learningDB[code]) learningDB[code] = { success: 0, fail: 0 };
    var row = learningDB[code];
    var before = String(prevStatus || "").toLowerCase();
    var next = String(status || "").toLowerCase();
    if (before === next) return;
    if (before === "success" && row.success > 0) row.success -= 1;
    if (before === "fail" && row.fail > 0) row.fail -= 1;
    if (next === "success") row.success += 1;
    if (next === "fail") row.fail += 1;
    learningDbSave();
  }
  function getRecipeSuccessRate(code) {
    var key = String(code || "").trim();
    if (!key) return null;
    var row = learningDB && learningDB[key];
    if (!row) return null;
    var success = Math.max(0, Number(row.success || 0));
    var fail = Math.max(0, Number(row.fail || 0));
    var total = success + fail;
    if (!total) return null;
    return Math.round((success / total) * 100);
  }
  function updateExperimentLog(logId, patch) {
    var idNum = Number(logId || 0);
    if (!idNum) return;
    var rows = experimentLogsG();
    var prev = rows.find(function (row) { return Number(row.id) === idNum; }) || null;
    var next = rows.map(function (row) {
      if (Number(row.id) !== idNum) return row;
      return experimentLogNormalize({
        id: row.id,
        recipeCode: row.recipeCode,
        recipe: row.recipe,
        title: patch && patch.title != null ? patch.title : (row.title || row.recipe),
        purpose: patch && patch.purpose != null ? patch.purpose : row.purpose,
        recipeUsed: patch && patch.recipeUsed != null ? patch.recipeUsed : (row.recipeUsed || row.recipeCode),
        additives: row.additives,
        date: row.date,
        status: patch && patch.status != null ? patch.status : row.status,
        note: patch && patch.note != null ? patch.note : row.note,
        notes: patch && patch.notes != null ? patch.notes : (row.notes || row.note),
        observation: patch && patch.observation != null ? patch.observation : row.observation,
        reproducibility: patch && patch.reproducibility != null ? patch.reproducibility : row.reproducibility,
      });
    });
    experimentLogsS(next);
    if (patch && patch.status != null && prev && !patch.__skipLearning) {
      updateLearning(
        prev.recipeCode || prev.code || "",
        String(patch.status || ""),
        String(prev.status || "")
      );
    }
  }
  function experimentDateLabel(isoString) {
    var d = new Date(isoString || "");
    if (Number.isNaN(d.getTime())) return "-";
    return d.toISOString().slice(0, 16).replace("T", " ");
  }
  function renderExperimentLogs(target) {
    if (!target) return;
    var rows = experimentLogsG();
    if (!rows.length) {
      target.innerHTML = '<div class="empty-row">아직 생성된 실험 로그가 없습니다.</div>';
      return;
    }
    target.innerHTML = rows.map(function (exp) {
      var additives = Array.isArray(exp.additives) && exp.additives.length ? exp.additives.join(", ") : "-";
      var selected = String(exp.status || "in-progress");
      return '<article class="experiment-card" data-exp-id="' + esc(String(exp.id)) + '">'
        + '<div class="exp-recipe">' + esc(exp.recipe) + (exp.recipeCode ? (" (" + esc(exp.recipeCode) + ")") : "") + "</div>"
        + '<div class="exp-date">' + esc(experimentDateLabel(exp.date)) + "</div>"
        + '<label class="field"><span>실험 제목</span><input class="exp-title" type="text" placeholder="실험 제목 입력 (예: Fly Ash 30% 경량화 테스트)" value="' + esc(exp.title || "") + '"></label>'
        + '<label class="field"><span>실험 목적</span><input class="exp-purpose" type="text" placeholder="실험 목적 입력 (예: 경량화와 강도 균형 확인)" value="' + esc(exp.purpose || "") + '"></label>'
        + '<label class="field"><span>사용 레시피</span><input class="exp-recipe-used" type="text" placeholder="사용 레시피 코드 입력" value="' + esc(exp.recipeUsed || exp.recipeCode || "") + '"></label>'
        + '<div class="exp-additives"><strong>핵심 추가 배합물질:</strong> ' + esc(additives) + "</div>"
        + '<label class="field"><span>상태</span><select class="exp-status">'
        + '<option value="in-progress"' + (selected === "in-progress" ? " selected" : "") + ">in-progress</option>"
        + '<option value="success"' + (selected === "success" ? " selected" : "") + ">success</option>"
        + '<option value="fail"' + (selected === "fail" ? " selected" : "") + ">fail</option>"
        + "</select></label>"
        + '<label class="field"><span>배합 메모</span><textarea class="exp-note" placeholder="배합 메모를 기록하세요">' + esc(exp.note || "") + "</textarea></label>"
        + '<label class="field"><span>관찰 결과</span><textarea class="exp-observation" placeholder="관찰 결과를 기록하세요">' + esc(exp.observation || "") + "</textarea></label>"
        + "</article>";
    }).join("");
  }
  function bindRecipeDetailBridge() {
    if (detailBridgeBound) return;
    detailBridgeBound = true;
    document.addEventListener("click", function (ev) {
      var t = ev.target;
      if (!(t instanceof HTMLElement)) return;
      var btn = t.closest(".detail-btn");
      if (!btn) return;
      ev.preventDefault();
      var code = String(btn.getAttribute("data-recipe-id") || btn.dataset.recipeId || "").trim();
      if (!code) return;
      localStorage.setItem(K.selectedRecipeId, code);
      location.href = "./recipe-detail.html";
    });
  }
  function goDetail(code) {
    var safeCode = String(code || "").trim();
    if (!safeCode) return;
    localStorage.setItem(K.selectedRecipeId, safeCode);
    location.href = "./recipe-detail.html";
  }
  window.goDetail = goDetail;
  function recipeFormulaRows(recipe) {
    var r = recipe || {};
    var pack = recipeReproPack(r);
    if (pack && Array.isArray(pack.rows) && pack.rows.length) {
      return pack.rows.slice(0, 16).map(function (row) {
        var grams = Number(row.grams || 0);
        var qty = grams > 0 ? (Math.round(grams * 10) / 10) + " g" : (row.ratioText || "-");
        return { material: row.name || "-", amount: qty };
      });
    }
    var raw = String(r.formulation1kg || r.formulationRaw || "").trim();
    if (!raw) return [];
    return splitFormulaChunks(raw).map(parseFormulaChunk).filter(Boolean).slice(0, 16).map(function (item) {
      return { material: item.name || "-", amount: item.valueText || "-" };
    });
  }
  function renderRecipeTable(recipe) {
    if (!recipe) return "";
    var rows = recipeFormulaRows(recipe);
    if (!rows.length) {
      rows = (recipe.materials || []).map(function (m) {
        if (!m || typeof m !== "object") {
          return { material: String(m || ""), amount: "" };
        }
        return {
          material: String(m.name || m.material || m.label || ""),
          amount: String(m.amount || m.ratio || m.value || ""),
        };
      });
    }
    if (!rows.length) return "";
    return "<table class='recipe-table'><tr><th>원료</th><th>배합량</th></tr>"
      + rows.map(function (row) {
        return "<tr><td>" + esc(row.material || "-") + "</td><td>" + esc(row.amount || "-") + "</td></tr>";
      }).join("")
      + "</table>";
  }
  function bindExperimentLogs(target) {
    if (!target || target.dataset.bound === "1") return;
    target.dataset.bound = "1";
    target.addEventListener("change", function (ev) {
      var t = ev.target;
      if (!(t instanceof HTMLElement)) return;
      if (!t.matches(".exp-status")) return;
      var card = t.closest("[data-exp-id]");
      if (!card) return;
      updateExperimentLog(card.getAttribute("data-exp-id"), { status: t.value });
    });
    target.addEventListener("input", function (ev) {
      var t = ev.target;
      if (!(t instanceof HTMLElement)) return;
      if (!t.matches(".exp-title, .exp-purpose, .exp-recipe-used, .exp-note, .exp-observation")) return;
      var card = t.closest("[data-exp-id]");
      if (!card) return;
      updateExperimentLog(card.getAttribute("data-exp-id"), {
        title: ((card.querySelector(".exp-title") || {}).value || "").trim(),
        purpose: ((card.querySelector(".exp-purpose") || {}).value || "").trim(),
        recipeUsed: ((card.querySelector(".exp-recipe-used") || {}).value || "").trim(),
        note: ((card.querySelector(".exp-note") || {}).value || "").trim(),
        observation: ((card.querySelector(".exp-observation") || {}).value || "").trim(),
      });
    });
  }
  function expSessionFromContext(ctx) {
    var recipe = ctx && ctx.recipe ? ctx.recipe : null;
    var prefill = ctx && ctx.prefill ? ctx.prefill : null;
    var launch = ctx && ctx.launch ? ctx.launch : null;
    var reproPack = recipeReproPack(recipe);
    var baseCode = String((ctx && ctx.baseRecipeCode) || (prefill && prefill.code) || (recipe && recipe.code) || "");
    var goalLabel = String((prefill && (prefill.goalLabel || prefill.variantTargetProperty)) || (launch && launch.goalLabel) || (recipe && recipe.targetProperty) || "");
    var goalKey = expSessionGoalKeyFromLabel(goalLabel, recipe || {});
    var variantType = String((prefill && (prefill.primaryVariantType || prefill.variantName)) || (launch && launch.variantType) || "보수안");
    var primaryPickTitle = String((prefill && (prefill.primaryPickTitle || prefill.variantName)) || (launch && launch.line1) || (baseCode ? (baseCode + " 실험") : "실험 1안"));
    var watchPoints = uniqueShortLines((prefill && (prefill.primaryObservationPoints || [])) || (launch && (launch.observationPoints || [])) || [], 3);
    var stopSignals = uniqueShortLines((prefill && (prefill.primaryStopSignals || [])) || (launch && (launch.stopSignals || [])) || [], 3);
    var materialId = String((prefill && prefill.materialId) || (launch && launch.selectedMaterialId) || "");
    var materialLabel = String((prefill && prefill.materialLabel) || (launch && launch.selectedMaterialLabel) || "");
    var coreAdditives = uniqueShortLines((prefill && prefill.variantCoreAdditives) || (launch && launch.coreAdditives) || [], 3);
    var changeText = uniqueShortLines((prefill && prefill.variantDirections) || [], 2).join(" / ");
    var processMemo = "";
    if (prefill && prefill.variantStartLine) processMemo = "[실험 시작] " + prefill.variantStartLine;
    return expSessionNormalize({
      sessionId: expSessionId(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      status: "planned",
      goalKey: goalKey,
      goalLabel: goalLabel,
      materialId: materialId,
      materialLabel: materialLabel,
      baseRecipeCode: baseCode,
      variantType: variantType,
      primaryPickTitle: primaryPickTitle,
      actualFormulaText: recipe ? cleanFormulationDisplay(recipe.formulation1kg || "") : "",
      changePointsText: changeText,
      processMemoText: processMemo,
      observationText: watchPoints.length
        ? ("관찰 포인트:\n- " + watchPoints.join("\n- ")
          + (stopSignals.length ? ("\n중단 신호:\n- " + stopSignals.join("\n- ")) : ""))
        : "",
      resultSignalText: stopSignals.length ? ("중단 신호:\n- " + stopSignals.join("\n- ")) : "",
      nextActionText: "",
      watchPoints: watchPoints,
      stopSignals: stopSignals,
      coreAdditives: coreAdditives,
      reproStatus: String((prefill && prefill.reproStatus) || reproPack.statusKey || ""),
      oneKgBatchTable: Array.isArray(prefill && prefill.oneKgBatchTable)
        ? prefill.oneKgBatchTable.slice(0, 30)
        : (reproPack.rows || []).map(function (x) { return { name: x.name, ratioText: x.ratioText, grams: Number(x.grams || 0), note: x.note }; }),
      rawFormulaSummary: Array.isArray(prefill && prefill.rawFormulaSummary)
        ? prefill.rawFormulaSummary.slice(0, 8)
        : (reproPack.rawSummary || []).slice(0, 8),
      processSteps: Array.isArray(prefill && prefill.processSteps)
        ? prefill.processSteps.slice(0, 16)
        : (reproPack.processSteps || []).slice(0, 16),
      reproWarnings: Array.isArray(prefill && prefill.reproWarnings)
        ? prefill.reproWarnings.slice(0, 12)
        : (reproPack.warnings || []).slice(0, 12),
      evaluation: "보완",
    });
  }
  function expSessionUpsert(row) {
    var list = expSessionsG();
    var normalized = expSessionNormalize(row);
    var kept = list.filter(function (x) { return x.sessionId !== normalized.sessionId; });
    kept.unshift(normalized);
    expSessionsS(kept);
    expSessionLastIdS(normalized.sessionId);
    return normalized;
  }
  function expSessionById(sessionId) {
    return expSessionsG().find(function (x) { return x.sessionId === sessionId; }) || null;
  }
  function expSessionClone(row) {
    var src = expSessionNormalize(row || {});
    return expSessionNormalize({
      sessionId: expSessionId(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      status: "planned",
      goalKey: src.goalKey,
      goal: src.goal || src.goalLabel,
      goalLabel: src.goalLabel,
      materialId: src.materialId,
      materialLabel: src.materialLabel,
      baseRecipeCode: src.baseRecipeCode,
      recipeCode: src.recipeCode || src.baseRecipeCode,
      variantType: src.variantType,
      primaryPickTitle: src.primaryPickTitle,
      actualFormulaText: src.actualFormulaText,
      formula: src.formula || src.actualFormulaText,
      changePointsText: src.changePointsText,
      processMemoText: src.processMemoText,
      process: src.process || src.processMemoText,
      curing: src.curing || "",
      batch: src.batch || "",
      observationText: src.observationText,
      resultSignalText: src.resultSignalText,
      resultStatus: src.resultStatus || "",
      resultNotes: src.resultNotes || "",
      operator: src.operator || "",
      nextActionText: src.nextActionText,
      reExperimentFlag: src.reExperimentFlag,
      holdReasonText: src.holdReasonText,
      watchPoints: src.watchPoints.slice(0, 6),
      stopSignals: src.stopSignals.slice(0, 6),
      coreAdditives: src.coreAdditives.slice(0, 4),
      reproStatus: src.reproStatus || "",
      oneKgBatchTable: (src.oneKgBatchTable || []).slice(0, 30),
      rawFormulaSummary: (src.rawFormulaSummary || []).slice(0, 8),
      processSteps: (src.processSteps || []).slice(0, 16),
      reproWarnings: (src.reproWarnings || []).slice(0, 12),
      evaluation: src.evaluation || "보완",
    });
  }
  function dataAdminPersistRecipeMeta(code, patch) {
    var key = String(code || "").trim();
    if (!key) return null;
    var map = dataAdminRecipeMetaG();
    var prev = map[key] && typeof map[key] === "object" ? map[key] : {};
    map[key] = Object.assign({}, prev, patch || {}, { updatedAt: Date.now() });
    dataAdminRecipeMetaS(map);
    return map[key];
  }
  function dataAdminQualityStepUp(status) {
    var s = dataAdminQualityStatusLabel(status);
    if (s === "blocked") return "weak";
    if (s === "weak") return "partial";
    if (s === "partial") return "ready";
    return "ready";
  }
  function calculateReproScore(successRate, experimentCount) {
    var rate = Number(successRate || 0);
    var count = Number(experimentCount || 0);
    if (!Number.isFinite(rate) || rate < 0) rate = 0;
    if (rate > 1) rate = 1;
    if (!Number.isFinite(count) || count < 0) count = 0;
    var score = (rate * 70) + (Math.log(count + 1) * 30);
    if (!Number.isFinite(score)) score = 0;
    if (score < 0) score = 0;
    if (score > 100) score = 100;
    return score;
  }
  function qualityStatusFromReproScore(score) {
    var n = Number(score || 0);
    if (!(n >= 0)) n = 0;
    if (n > 80) return "ready";
    if (n >= 50) return "partial";
    if (n >= 20) return "weak";
    return "blocked";
  }
  function calculateReproAnalytics(recipeCode) {
    var code = String(recipeCode || "").trim();
    if (!code) {
      return {
        experimentCount: 0,
        successCount: 0,
        failCount: 0,
        successRate: 0,
        successRatePct: 0,
        reproScore: 0,
        lastExperimentAt: 0,
      };
    }
    var rows = expSessionsG().filter(function (x) {
      return String(x.recipeCode || x.baseRecipeCode || "").trim() === code;
    });
    var successCount = 0;
    var failCount = 0;
    var lastTs = 0;
    rows.forEach(function (x) {
      var result = String(x.resultStatus || "").trim().toLowerCase();
      var evaluation = String(x.evaluation || "").trim();
      if (result === "success" || evaluation === "성공") successCount += 1;
      else if (result === "fail" || evaluation === "실패") failCount += 1;
      var ts = Number(x.updatedAt || x.createdAt || 0);
      if (ts > lastTs) lastTs = ts;
    });
    var experimentCount = rows.length;
    var successRate = experimentCount > 0 ? (successCount / experimentCount) : 0;
    var reproScore = calculateReproScore(successRate, experimentCount);
    return {
      experimentCount: experimentCount,
      successCount: successCount,
      failCount: failCount,
      successRate: successRate,
      successRatePct: Math.round(successRate * 1000) / 10,
      reproScore: Math.round(reproScore * 10) / 10,
      lastExperimentAt: lastTs,
    };
  }
  function rankingQualityWeight(status) {
    var key = String(status || "").toLowerCase();
    if (key === "ready") return 30;
    if (key === "partial") return 20;
    if (key === "weak") return 10;
    return 0;
  }
  function rankingQualityStatusForRecipe(recipeCode, analytics) {
    var code = String(recipeCode || "").trim();
    var map = dataAdminRecipeMetaG();
    var stored = map[code] && typeof map[code] === "object" ? map[code] : {};
    var status = String(stored.qualityStatus || "").trim().toLowerCase();
    if (status) return dataAdminQualityStatusLabel(status);
    if (analytics && Number(analytics.experimentCount || 0) > 0) {
      return qualityStatusFromReproScore(Number(analytics.reproScore || 0));
    }
    var row = by(code);
    if (row && row.tier === "A") return "ready";
    return "partial";
  }
  function rankingSessionIsVariant(session) {
    var s = session || {};
    var vt = String(s.variantType || "").toLowerCase();
    var title = String(s.primaryPickTitle || "").toLowerCase();
    if (vt.indexOf("variant") >= 0 || title.indexOf("variant") >= 0) return true;
    if (vt.indexOf("conservative") >= 0 || vt.indexOf("balanced") >= 0 || vt.indexOf("aggressive") >= 0) return true;
    if ((vt === "보수안" || vt === "균형안" || vt === "공격안") && title.indexOf("repro session") < 0 && title.indexOf("repro") < 0) return true;
    return false;
  }
  function rankingVariantStats(recipeCode) {
    var code = String(recipeCode || "").trim();
    if (!code) {
      return {
        variantCount: 0,
        variantExperimentCount: 0,
        variantSuccessCount: 0,
        variantSuccessRate: 0,
        variantSuccessRatePct: 0,
        variantPerformance: 0,
      };
    }
    var variants = recipeVariantsForBase(code);
    var sessions = expSessionsG().filter(function (x) {
      return String(x.baseRecipeCode || x.recipeCode || "").trim() === code && rankingSessionIsVariant(x);
    });
    var successCount = 0;
    sessions.forEach(function (x) {
      var result = String(x.resultStatus || "").trim().toLowerCase();
      var evaluation = String(x.evaluation || "").trim();
      if (result === "success" || evaluation === "성공") successCount += 1;
    });
    var variantSuccessRate = sessions.length ? (successCount / sessions.length) : 0;
    var variantPerformance = variantSuccessRate * 20;
    return {
      variantCount: variants.length,
      variantExperimentCount: sessions.length,
      variantSuccessCount: successCount,
      variantSuccessRate: variantSuccessRate,
      variantSuccessRatePct: Math.round(variantSuccessRate * 1000) / 10,
      variantPerformance: Math.round(variantPerformance * 10) / 10,
    };
  }
  function computeRecipeRanking(limit) {
    var rows = (R || []).filter(function (r) { return !!(r && r.code && r.searchable); }).map(function (r) {
      var analytics = calculateReproAnalytics(r.code);
      var qualityStatus = rankingQualityStatusForRecipe(r.code, analytics);
      var qualityWeight = rankingQualityWeight(qualityStatus);
      var vstats = rankingVariantStats(r.code);
      var score = (Number(analytics.reproScore || 0) * 0.5)
        + (Math.log(Number(analytics.experimentCount || 0) + 1) * 15)
        + Number(qualityWeight || 0)
        + Number(vstats.variantPerformance || 0);
      if (!Number.isFinite(score)) score = 0;
      return {
        recipeCode: r.code,
        recipeTitle: r.title || "-",
        rankingScore: Math.round(score * 10) / 10,
        experimentCount: Number(analytics.experimentCount || 0),
        successRate: Number(analytics.successRate || 0),
        successRatePct: Number(analytics.successRatePct || 0),
        reproScore: Number(analytics.reproScore || 0),
        qualityStatus: qualityStatus,
        qualityWeight: qualityWeight,
        variantCount: vstats.variantCount,
        variantExperimentCount: vstats.variantExperimentCount,
        variantSuccessRate: vstats.variantSuccessRate,
        variantSuccessRatePct: vstats.variantSuccessRatePct,
        variantPerformance: vstats.variantPerformance,
      };
    });
    rows.sort(function (a, b) {
      if (Number(b.rankingScore || 0) !== Number(a.rankingScore || 0)) return Number(b.rankingScore || 0) - Number(a.rankingScore || 0);
      if (Number(b.successRatePct || 0) !== Number(a.successRatePct || 0)) return Number(b.successRatePct || 0) - Number(a.successRatePct || 0);
      return String(a.recipeCode || "").localeCompare(String(b.recipeCode || ""));
    });
    rows.forEach(function (x, idx) { x.rank = idx + 1; });
    if (typeof limit === "number" && limit > 0) return rows.slice(0, limit);
    return rows;
  }
  function getRecipeExperimentCount(recipeCode) {
    var code = String(recipeCode || "").trim();
    if (!code) return 0;
    var row = learningDB && learningDB[code];
    if (!row || typeof row !== "object") return 0;
    var success = Math.max(0, Number(row.success || 0));
    var fail = Math.max(0, Number(row.fail || 0));
    return success + fail;
  }
  function getRecipeVariantScore(recipeCode) {
    var stats = rankingVariantStats(recipeCode);
    var rate = Number(stats.variantSuccessRate || 0);
    if (!Number.isFinite(rate) || rate < 0) rate = 0;
    if (rate > 1) rate = 1;
    return Math.round(rate * 100);
  }
  function calculateTopScore(recipe) {
    var r = recipe || {};
    var success = Number(getRecipeSuccessRate(r.code) || 0);
    var exp = Number(r.expCount || getRecipeExperimentCount(r.code) || 0);
    var variant = Number(r.variantScore || getRecipeVariantScore(r.code) || 0);
    return (success * 0.5) + (exp * 0.3) + (variant * 0.2);
  }
  function jsQuoted(v) {
    return String(v || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  }
  function openCompare(code) {
    var safe = norm(code);
    if (!safe) return;
    alert(cmpA(safe));
    compareStateSync();
    renderComparePanel();
    renderResearchWorkflow();
    if (pg() !== "results.html") {
      location.href = "./results.html?focus=" + encodeURIComponent(safe);
    }
  }
  function createVariant(code) {
    var safe = norm(code);
    if (!safe) return;
    var recipe = by(safe);
    if (!recipe) {
      location.href = "./results.html?focus=" + encodeURIComponent(safe);
      return;
    }
    var firstAdditive = (previewAdditives(recipe, null, 1)[0] || "추천 첨가물");
    var variant = createRecipeVariant(recipe, {
      strategy: "Balanced",
      additive: firstAdditive,
      effect: String(recipe.targetProperty || "핵심 물성") + " 개선",
      risk: "medium",
      difficulty: "medium",
    });
    if (variant && variant.variantCode) {
      alert("Variant 생성 완료: " + variant.variantCode);
    }
    location.href = "./detail.html?code=" + encodeURIComponent(safe);
  }
  function logExperiment(code) {
    startExperiment(code);
  }
  function renderTopRecipes(recipes) {
    var container = document.getElementById("top-recipe-list");
    if (!container) return;
    var rows = Array.isArray(recipes) ? recipes : [];
    if (!rows.length) {
      container.innerHTML = '<div class="empty-row">표시할 핵심 레시피가 없습니다.</div>';
      return;
    }
    container.innerHTML = "";
    rows.slice(0, 10).forEach(function (r) {
      var successRate = getRecipeSuccessRate(r.code);
      var successText = successRate == null ? "No Data" : (String(successRate) + "%");
      var expCount = Number(r.expCount || 0);
      var codeText = String(r.code || "-");
      var titleText = String(r.title || r.targetProduct || r.targetProperty || r.application || "").trim();
      var summaryParts = [];
      if (r.targetProperty) summaryParts.push("목표 " + String(r.targetProperty));
      if (r.targetProduct) summaryParts.push(String(r.targetProduct));
      if (r.application) summaryParts.push(String(r.application));
      var summaryText = summaryParts.length ? summaryParts.join(" · ") : "레시피 상세는 비교/상세에서 확인";
      var subTitle = titleText && titleText !== codeText ? titleText : summaryText;
      var titleLine = '<div class="top-recipe-title">' + esc(subTitle) + "</div>";
      var card = document.createElement("article");
      card.className = "top-recipe-card";
      card.innerHTML = ""
        + "<div class=\"recipe-title\">" + esc(codeText) + "</div>"
        + titleLine
        + "<div class=\"recipe-meta\">성공률 " + esc(successText) + " · 실험 " + esc(String(expCount)) + "건 · TopScore " + esc(String(Number(r.topScore || 0).toFixed(1))) + "</div>"
        + "<div class=\"recipe-actions\">"
        + "<button type=\"button\" onclick=\"openCompare('" + jsQuoted(r.code) + "')\">비교</button>"
        + "<button type=\"button\" onclick=\"createVariant('" + jsQuoted(r.code) + "')\">Variant</button>"
        + "<button type=\"button\" onclick=\"logExperiment('" + jsQuoted(r.code) + "')\">실험 기록</button>"
        + "</div>";
      container.appendChild(card);
    });
  }
  function buildTopRecipeList() {
    var arr = (window.recipeDataset || R || []).slice().filter(function (r) {
      return !!(r && r.code);
    });
    arr.forEach(function (r) {
      r.expCount = getRecipeExperimentCount(r.code);
      r.variantScore = getRecipeVariantScore(r.code);
      r.topScore = calculateTopScore(r);
    });
    arr.sort(function (a, b) {
      if (Number(b.topScore || 0) !== Number(a.topScore || 0)) return Number(b.topScore || 0) - Number(a.topScore || 0);
      return String(a.code || "").localeCompare(String(b.code || ""));
    });
    renderTopRecipes(arr);
    return arr;
  }
  function updateRecipeQualityFromExperiment(recipeCode, resultStatus, notes, operator) {
    var code = String(recipeCode || "").trim();
    if (!code) return null;
    var metaMap = dataAdminRecipeMetaG();
    var prev = metaMap[code] && typeof metaMap[code] === "object" ? metaMap[code] : {};
    var reasons = Array.isArray(prev.qualityReason) ? prev.qualityReason.slice() : [];
    var gaps = Array.isArray(prev.reproGap) ? prev.reproGap.slice() : [];
    var res = String(resultStatus || "").toLowerCase();
    if (res === "success") {
      gaps = dataAdminUnique(gaps.filter(function (x) { return x !== "evidence_weak"; }), 8);
      reasons = dataAdminUnique(
        ["실험 성공 기록 반영", "repro signal 증가"].concat(reasons),
        8
      );
    } else if (res === "fail") {
      reasons = dataAdminUnique(["실험 실패 기록 유지"].concat(reasons), 8);
    } else {
      return null;
    }
    var analytics = calculateReproAnalytics(code);
    var status = analytics.experimentCount > 0
      ? qualityStatusFromReproScore(analytics.reproScore)
      : dataAdminQualityStatusLabel(prev.qualityStatus || "partial");
    reasons = dataAdminUnique(
      [
        "실험 통계: " + analytics.successCount + "/" + analytics.experimentCount + " 성공",
        "Repro score " + analytics.reproScore.toFixed(1),
      ].concat(reasons),
      8
    );
    return dataAdminPersistRecipeMeta(code, {
      qualityStatus: status,
      qualityReason: reasons,
      reproGap: gaps,
      lastExperimentResult: res,
      lastExperimentAt: Date.now(),
      analytics: analytics,
      lastExperimentNote: String(notes || "").trim(),
      lastExperimentOperator: String(operator || "").trim(),
    });
  }
  function createExperimentSession(recipe) {
    var r = recipe || {};
    if (!r || !r.code) return null;
    var pack = generateReproPack(r);
    var statusKey = String((pack && pack.reproStatus) || "").toUpperCase();
    var isReadyLike = statusKey === "A" || statusKey === "B";
    var processLines = Array.isArray(pack && pack.process) ? pack.process : [];
    var processText = processLines.length ? processLines.join("\n") : "";
    var goalText = String((pack && pack.goal) || r.targetProperty || r.targetProduct || "").trim();
    var row = expSessionNormalize({
      sessionId: "EXP-" + Date.now(),
      recipeCode: String(r.code || "").trim(),
      baseRecipeCode: String(r.code || "").trim(),
      goal: goalText,
      goalLabel: goalText,
      goalKey: expSessionGoalKeyFromLabel(goalText, r),
      formula: String((pack && pack.formula) || "").trim(),
      actualFormulaText: String((pack && pack.formula) || "").trim(),
      process: processText,
      processMemoText: processText,
      curing: String((pack && pack.curing) || "-").trim(),
      batch: String((pack && pack.batch) || "-").trim(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      status: "pending",
      variantType: isReadyLike ? "보수안" : "탐색용",
      primaryPickTitle: String(r.code || "").trim() + " Repro Session",
      coreAdditives: Array.isArray(pack && pack.materials) ? pack.materials.slice(0, 2) : [],
      watchPoints: [],
      stopSignals: [],
      changePointsText: "Repro Pack 기반 기본 세션",
      reproStatus: statusKey || "C",
      oneKgBatchTable: Array.isArray(pack && pack.oneKgTable) ? pack.oneKgTable.slice(0, 30) : [],
      rawFormulaSummary: (pack && pack.formula) ? [String(pack.formula)] : [],
      processSteps: processLines.slice(0, 16),
      reproWarnings: Array.isArray(pack && pack.warnings) ? pack.warnings.slice(0, 12) : [],
      evaluation: "보완",
      resultStatus: "",
      resultNotes: "",
      operator: "",
    });
    return expSessionUpsert(row);
  }
  function recordExperimentResult(sessionId, resultPayload) {
    var sid = String(sessionId || "").trim();
    if (!sid) return null;
    var current = expSessionById(sid);
    if (!current) return null;
    var payload = typeof resultPayload === "string" ? { result: resultPayload } : (resultPayload || {});
    var resultStatus = String(payload.result || "").trim().toLowerCase();
    if (resultStatus !== "success" && resultStatus !== "fail") return null;
    var notes = String(payload.notes || "").trim();
    var operator = String(payload.operator || "").trim();
    var next = expSessionNormalize(Object.assign({}, current, {
      updatedAt: Date.now(),
      status: resultStatus === "success" ? "done" : "paused",
      evaluation: resultStatus === "success" ? "성공" : "실패",
      resultStatus: resultStatus,
      resultNotes: notes,
      operator: operator,
    }));
    if (notes) {
      var merged = [next.resultSignalText || "", "[실험결과] " + notes].filter(Boolean).join("\n");
      next.resultSignalText = tidyDisplayText(merged, "");
    }
    next = expSessionUpsert(next);
    updateRecipeQualityFromExperiment(next.recipeCode || next.baseRecipeCode, resultStatus, notes, operator);
    return next;
  }
  function ctr(filtered) {
    document.querySelectorAll("[data-counter-complete]").forEach(function (n) { n.textContent = A.length.toLocaleString(); });
    document.querySelectorAll("[data-counter-extended]").forEach(function (n) { n.textContent = (A.length + B.length).toLocaleString(); });
    document.querySelectorAll("[data-counter-filtered]").forEach(function (n) { n.textContent = filtered.toLocaleString(); });
  }
  function hash(text) {
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(function (buf) {
      return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    });
  }

  function aiSearchEndpoint() {
    return String(C.aiSearchEndpoint || "/api/ai-search");
  }
  function aiCacheG() {
    var raw = jget(K.aiSearchCache, {});
    return raw && typeof raw === "object" ? raw : {};
  }
  function aiCacheS(cacheObj) {
    var src = cacheObj && typeof cacheObj === "object" ? cacheObj : {};
    var keep = {};
    var now = Date.now();
    Object.keys(src).forEach(function (key) {
      var row = src[key];
      if (!row || typeof row !== "object") return;
      var ts = Number(row.ts || 0);
      if (!ts || now - ts > 1000 * 60 * 15) return;
      keep[key] = row;
    });
    jset(K.aiSearchCache, keep);
  }
  function aiCacheKey(payload) {
    var src = payload || {};
    return [
      String(src.query || "").trim().toLowerCase(),
      src.includePartial ? "1" : "0",
      String(src.currentMode || "").toLowerCase(),
      String(src.goalKey || "").toLowerCase(),
      String(src.materialIds || "").toLowerCase(),
    ].join("|");
  }
  function aiCacheRead(key) {
    if (!key) return null;
    var cache = aiCacheG();
    var row = cache[key];
    if (!row || typeof row !== "object") return null;
    var ts = Number(row.ts || 0);
    if (!ts || Date.now() - ts > 1000 * 60 * 15) return null;
    return row.payload || null;
  }
  function aiCacheWrite(key, payload) {
    if (!key || !payload) return;
    var cache = aiCacheG();
    cache[key] = { ts: Date.now(), payload: payload };
    aiCacheS(cache);
  }
  function aiSearchApi(payload) {
    return fetch(aiSearchEndpoint(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {}),
    }).then(function (res) {
      if (!res.ok) {
        return res.text().then(function (txt) {
          throw new Error("ai_api_" + res.status + (txt ? ":" + txt.slice(0, 120) : ""));
        });
      }
      return res.json();
    });
  }
  function aiNormalizeIntent(raw) {
    var src = raw && typeof raw === "object" ? raw : {};
    function arr(v) {
      return Array.isArray(v) ? v.map(function (x) { return String(x || "").trim(); }).filter(Boolean) : [];
    }
    return {
      goalTraits: arr(src.goalTraits),
      targetFunctions: arr(src.targetFunctions),
      candidateMaterials: arr(src.candidateMaterials),
      negativeConstraints: arr(src.negativeConstraints),
      productTypes: arr(src.productTypes),
      evidencePreference: String(src.evidencePreference || ""),
      desiredRecipeSignals: arr(src.desiredRecipeSignals),
    };
  }
  function aiNormalizeMaterialRow(raw) {
    var src = raw && typeof raw === "object" ? raw : {};
    return {
      materialId: String(src.materialId || "").trim(),
      materialLabel: String(src.materialLabel || src.materialId || "").trim(),
      tier: String(src.tier || "").trim(),
      matchReason: String(src.matchReason || "").trim(),
      caution: String(src.caution || "").trim(),
      relatedRecipeCount: Number(src.relatedRecipeCount || 0),
      successCount: Number(src.successCount || 0),
      topRecipeCodes: Array.isArray(src.topRecipeCodes) ? src.topRecipeCodes.map(function (x) { return String(x || "").trim(); }).filter(Boolean).slice(0, 5) : [],
    };
  }
  function aiNormalizeRecipeRow(raw) {
    var src = raw && typeof raw === "object" ? raw : {};
    return {
      code: String(src.code || "").trim(),
      title: String(src.title || "").trim(),
      targetProperty: String(src.targetProperty || "").trim(),
      targetProduct: String(src.targetProduct || "").trim(),
      tier: String(src.tier || "").trim(),
      outcome: String(src.outcome || "").trim(),
      repro: String(src.repro || "").trim(),
      reason: String(src.reason || "").trim(),
    };
  }
  function aiNormalizeSummary(raw) {
    var src = raw && typeof raw === "object" ? raw : {};
    return {
      queryInterpretation: String(src.queryInterpretation || ""),
      keyJudgement: String(src.keyJudgement || ""),
      recommendation: String(src.recommendation || ""),
      crosscheckSuggestion: String(src.crosscheckSuggestion || ""),
    };
  }
  function aiNormalizeResponse(raw) {
    var src = raw && typeof raw === "object" ? raw : {};
    return {
      parsedIntent: aiNormalizeIntent(src.parsedIntent || {}),
      aiSummary: aiNormalizeSummary(src.aiSummary || {}),
      recommendedMaterials: Array.isArray(src.recommendedMaterials) ? src.recommendedMaterials.map(aiNormalizeMaterialRow).filter(function (x) { return !!x.materialLabel; }).slice(0, 8) : [],
      relatedRecipes: Array.isArray(src.relatedRecipes) ? src.relatedRecipes.map(aiNormalizeRecipeRow).filter(function (x) { return !!x.code; }).slice(0, 24) : [],
      crosscheckMaterials: Array.isArray(src.crosscheckMaterials) ? src.crosscheckMaterials.map(aiNormalizeMaterialRow).filter(function (x) { return !!x.materialLabel; }).slice(0, 8) : [],
      warnings: Array.isArray(src.warnings) ? src.warnings.map(function (x) { return String(x || "").trim(); }).filter(Boolean).slice(0, 8) : [],
      tags: Array.isArray(src.tags) ? src.tags.map(function (x) { return String(x || "").trim(); }).filter(Boolean).slice(0, 5) : [],
      meta: src.meta && typeof src.meta === "object" ? src.meta : {},
    };
  }

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }
  function nowTs() { return Date.now(); }
  function goalScopeLabel(scope) {
    var hit = GOAL_SCOPE_DEFS.find(function (x) { return x.key === scope; });
    return hit ? hit.label : scope;
  }
  function goalStatusLabel(status) {
    var hit = GOAL_STATUS_DEFS.find(function (x) { return x.key === status; });
    return hit ? hit.label : status;
  }
  function goalPriorityLabel(priority) {
    var hit = GOAL_PRIORITY_DEFS.find(function (x) { return x.key === priority; });
    return hit ? hit.label : priority;
  }
  function goalPriorityRank(priority) {
    var hit = GOAL_PRIORITY_DEFS.find(function (x) { return x.key === priority; });
    return hit ? hit.rank : 0;
  }
  function goalValidScope(scope) {
    return GOAL_SCOPE_DEFS.some(function (x) { return x.key === scope; });
  }
  function goalValidStatus(status) {
    return GOAL_STATUS_DEFS.some(function (x) { return x.key === status; });
  }
  function goalValidPriority(priority) {
    return GOAL_PRIORITY_DEFS.some(function (x) { return x.key === priority; });
  }
  function goalNormalizeLinkType(linkedType) {
    var t = String(linkedType || "none").trim();
    if (["none", "recipe", "session", "page"].indexOf(t) >= 0) return t;
    return "none";
  }
  function goalItemNormalize(raw, fallbackScope) {
    var src = raw && typeof raw === "object" ? raw : {};
    var scope = goalValidScope(src.scope) ? src.scope : (goalValidScope(fallbackScope) ? fallbackScope : "daily");
    var createdAt = Number(src.createdAt || nowTs());
    var updatedAt = Number(src.updatedAt || createdAt || nowTs());
    var dueDate = String(src.dueDate || src.date || "").trim();
    return {
      id: Number(src.id || (nowTs() + Math.floor(Math.random() * 1000))),
      scope: scope,
      title: String(src.title || "").trim(),
      status: goalValidStatus(src.status) ? src.status : "planned",
      priority: goalValidPriority(src.priority) ? src.priority : "normal",
      dueDate: dueDate,
      linkedType: goalNormalizeLinkType(src.linkedType),
      linkedId: String(src.linkedId || "").trim(),
      note: String(src.note || "").trim(),
      createdAt: createdAt,
      updatedAt: updatedAt,
    };
  }
  function goalsEmpty() {
    return { daily: [], weekly: [], monthly: [] };
  }
  function goalsAll(goals) {
    return ["daily", "weekly", "monthly"].reduce(function (acc, scope) {
      return acc.concat(goals[scope] || []);
    }, []);
  }
  function goalsGet() {
    var g = jget(K.goals, null);
    if (!g || typeof g !== "object") return goalsEmpty();
    if (Array.isArray(g)) {
      var nextFromArray = goalsEmpty();
      g.forEach(function (row) {
        var item = goalItemNormalize(row, row && row.scope);
        if (!item.title) return;
        nextFromArray[item.scope].push(item);
      });
      return nextFromArray;
    }
    var map = {
      daily: Array.isArray(g.daily) ? g.daily : (Array.isArray(g.today) ? g.today : []),
      weekly: Array.isArray(g.weekly) ? g.weekly : (Array.isArray(g.week) ? g.week : []),
      monthly: Array.isArray(g.monthly) ? g.monthly : (Array.isArray(g.month) ? g.month : []),
    };
    var next = goalsEmpty();
    ["daily", "weekly", "monthly"].forEach(function (scope) {
      next[scope] = map[scope]
        .map(function (x) { return goalItemNormalize(x, scope); })
        .filter(function (x) { return !!x.title; });
    });
    return next;
  }
  function goalsSet(goals) {
    var payload = goalsEmpty();
    ["daily", "weekly", "monthly"].forEach(function (scope) {
      payload[scope] = (goals[scope] || []).map(function (x) { return goalItemNormalize(x, scope); });
    });
    jset(K.goals, payload);
  }
  function goalAdd(scope, payload) {
    var g = goalsGet();
    var item = goalItemNormalize({
      scope: scope,
      title: payload.title,
      status: payload.status || "planned",
      priority: payload.priority || "normal",
      dueDate: payload.dueDate || "",
      linkedType: payload.linkedType || "none",
      linkedId: payload.linkedId || "",
      note: payload.note || "",
      createdAt: nowTs(),
      updatedAt: nowTs(),
    }, scope);
    if (!item.title) return g;
    g[item.scope].unshift(item);
    goalsSet(g);
    return g;
  }
  function goalPatch(scope, id, patch) {
    var g = goalsGet();
    var targetScope = goalValidScope(scope) ? scope : "daily";
    var oldItem = (g[targetScope] || []).find(function (x) { return Number(x.id) === Number(id); });
    if (!oldItem) return g;
    var merged = goalItemNormalize({
      id: oldItem.id,
      scope: patch.scope || oldItem.scope,
      title: patch.title != null ? patch.title : oldItem.title,
      status: patch.status || oldItem.status,
      priority: patch.priority || oldItem.priority,
      dueDate: patch.dueDate != null ? patch.dueDate : oldItem.dueDate,
      linkedType: patch.linkedType != null ? patch.linkedType : oldItem.linkedType,
      linkedId: patch.linkedId != null ? patch.linkedId : oldItem.linkedId,
      note: patch.note != null ? patch.note : oldItem.note,
      createdAt: oldItem.createdAt,
      updatedAt: nowTs(),
    }, patch.scope || oldItem.scope);
    g[targetScope] = g[targetScope].filter(function (x) { return Number(x.id) !== Number(id); });
    var nextScope = merged.scope;
    g[nextScope].unshift(merged);
    goalsSet(g);
    return g;
  }
  function goalDelete(scope, id) {
    var g = goalsGet();
    var targetScope = goalValidScope(scope) ? scope : "daily";
    g[targetScope] = (g[targetScope] || []).filter(function (x) { return Number(x.id) !== Number(id); });
    goalsSet(g);
    return g;
  }
  function goalSearchMatch(row, query) {
    var q = String(query || "").trim().toLowerCase();
    if (!q) return true;
    var blob = [row.title, row.note, row.linkedId, goalStatusLabel(row.status), goalPriorityLabel(row.priority)].join(" ").toLowerCase();
    return blob.indexOf(q) >= 0;
  }
  function goalSortRows(rows, sortKey) {
    var copy = rows.slice();
    if (sortKey === "due") {
      copy.sort(function (a, b) {
        var ad = a.dueDate || "9999-12-31";
        var bd = b.dueDate || "9999-12-31";
        if (ad !== bd) return ad.localeCompare(bd);
        return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
      });
      return copy;
    }
    if (sortKey === "priority") {
      copy.sort(function (a, b) {
        var pa = goalPriorityRank(a.priority);
        var pb = goalPriorityRank(b.priority);
        if (pb !== pa) return pb - pa;
        return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
      });
      return copy;
    }
    copy.sort(function (a, b) { return Number(b.updatedAt || 0) - Number(a.updatedAt || 0); });
    return copy;
  }
  function goalScopeRows(goals, scope) {
    if (scope === "all") return goalsAll(goals);
    return (goals[scope] || []).slice();
  }
  function goalStats(rows) {
    var s = { total: rows.length, done: 0, inProgress: 0, planned: 0, paused: 0 };
    rows.forEach(function (x) {
      if (x.status === "done") s.done += 1;
      else if (x.status === "in_progress") s.inProgress += 1;
      else if (x.status === "paused") s.paused += 1;
      else s.planned += 1;
    });
    s.rate = s.total ? Math.round((s.done / s.total) * 100) : 0;
    return s;
  }
  function goalLinkHref(row) {
    if (!row || !row.linkedId) return "";
    if (row.linkedType === "recipe") return "./detail.html?code=" + encodeURIComponent(row.linkedId);
    if (row.linkedType === "session") return "./experiment-log.html?sessionId=" + encodeURIComponent(row.linkedId);
    if (row.linkedType === "page") {
      var v = row.linkedId;
      if (v.indexOf("./") === 0) return v;
      if (v.indexOf(".html") >= 0) return "./" + v.replace(/^\.\//, "");
      return "";
    }
    return "";
  }
  function goalLinkedLabel(row) {
    if (!row || !row.linkedId || row.linkedType === "none") return "-";
    if (row.linkedType === "recipe") return "레시피: " + row.linkedId;
    if (row.linkedType === "session") return "실험 세션: " + row.linkedId;
    if (row.linkedType === "page") return "페이지: " + row.linkedId;
    return row.linkedId;
  }
  function renderGoalProgress(rt, goals) {
    var box = rt.querySelector("[data-goal-progress-cards]");
    if (!box) return;
    box.innerHTML = GOAL_SCOPE_DEFS.map(function (def) {
      var rows = goals[def.key] || [];
      var s = goalStats(rows);
      return '<article class="goal-progress-card" data-goal-scope="' + esc(def.key) + '">'
        + '<header><h3>' + esc(def.label) + " 목표</h3><strong>" + esc(String(s.rate)) + '%</strong></header>'
        + '<div class="goal-progress-bar"><span style="width:' + esc(String(s.rate)) + '%;"></span></div>'
        + '<p class="goal-progress-meta">총 ' + esc(String(s.total)) + " / 완료 " + esc(String(s.done)) + " / 진행중 " + esc(String(s.inProgress)) + "</p>"
        + "</article>";
    }).join("");
  }
  function renderGoalRows(rt, goals, isUnlocked, view) {
    var box = rt.querySelector("[data-goal-list]");
    if (!box) return;
    if (!isUnlocked) {
      box.innerHTML = '<div class="empty-row">로그인 후 목표를 관리할 수 있습니다.</div>';
      return;
    }
    var scope = view.scope || "all";
    var query = view.query || "";
    var sortKey = view.sort || "recent";
    var rows = goalScopeRows(goals, scope).filter(function (x) { return goalSearchMatch(x, query); });
    rows = goalSortRows(rows, sortKey);
    if (!rows.length) {
      box.innerHTML = '<div class="empty-row">조건에 맞는 목표가 없습니다.</div>';
      return;
    }
    box.innerHTML = rows.map(function (row) {
      var href = goalLinkHref(row);
      var due = row.dueDate || "-";
      var updated = row.updatedAt ? new Date(row.updatedAt).toLocaleString("ko-KR", { hour12: false }) : "-";
      return '<article class="goal-task-item" data-goal-item-id="' + esc(String(row.id)) + '" data-goal-scope="' + esc(row.scope) + '" data-goal-status="' + esc(row.status) + '">'
        + '<div class="goal-task-head"><strong>' + esc(row.title) + '</strong><div class="chip-row">'
        + '<span class="chip goal-status-chip goal-status-' + esc(row.status) + '">' + esc(goalStatusLabel(row.status)) + "</span>"
        + '<span class="chip goal-priority-chip">' + esc(goalPriorityLabel(row.priority)) + "</span>"
        + '<span class="chip">' + esc(goalScopeLabel(row.scope)) + "</span>"
        + "</div></div>"
        + '<p class="goal-task-meta">마감: ' + esc(due) + " | 연결: " + esc(goalLinkedLabel(row)) + " | 최근 수정: " + esc(updated) + "</p>"
        + (row.note ? ('<p class="goal-task-note">' + esc(row.note) + "</p>") : "")
        + '<div class="goal-task-actions">'
        + (href ? ('<a class="ghost-btn" href="' + esc(href) + '">연결 열기</a>') : '<button class="ghost-btn" type="button" disabled>연결 없음</button>')
        + '<button class="ghost-btn" type="button" data-goal-action="progress" data-goal-scope="' + esc(row.scope) + '" data-goal-id="' + esc(String(row.id)) + '">진행중</button>'
        + '<button class="ghost-btn" type="button" data-goal-action="done" data-goal-scope="' + esc(row.scope) + '" data-goal-id="' + esc(String(row.id)) + '">완료 처리</button>'
        + '<button class="ghost-btn" type="button" data-goal-action="pause" data-goal-scope="' + esc(row.scope) + '" data-goal-id="' + esc(String(row.id)) + '">보류</button>'
        + '<button class="ghost-btn" type="button" data-goal-action="edit" data-goal-scope="' + esc(row.scope) + '" data-goal-id="' + esc(String(row.id)) + '">수정</button>'
        + '<button class="ghost-btn" type="button" data-goal-action="delete" data-goal-scope="' + esc(row.scope) + '" data-goal-id="' + esc(String(row.id)) + '">삭제</button>'
        + "</div></article>";
    }).join("");
  }
  function renderGoalTodayFocus(rt, goals, isUnlocked) {
    var box = rt.querySelector("[data-home-today-actions]");
    if (!box) return;
    if (!isUnlocked) {
      box.innerHTML = '<div class="empty-row">로그인 후 오늘 해야 할 일을 확인할 수 있습니다.</div>';
      return;
    }
    var today = todayIso();
    var rows = goalsAll(goals)
      .filter(function (x) { return x.status !== "done" && (x.dueDate === today || x.status === "in_progress"); })
      .sort(function (a, b) {
        var pa = goalPriorityRank(a.priority);
        var pb = goalPriorityRank(b.priority);
        if (pb !== pa) return pb - pa;
        return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
      })
      .slice(0, 6);
    if (!rows.length) {
      box.innerHTML = '<div class="empty-row">오늘 처리할 목표가 없습니다. 새 목표를 추가하세요.</div>';
      return;
    }
    box.innerHTML = rows.map(function (x) {
      return '<article class="list-link"><strong>' + esc(x.title) + '</strong><span>'
        + esc(goalScopeLabel(x.scope)) + " | " + esc(goalStatusLabel(x.status)) + " | 마감 " + esc(x.dueDate || "-")
        + "</span></article>";
    }).join("");
  }

  function renderTodayTasks(rt, isUnlocked) {
    var box = rt.querySelector("[data-widget-today-tasks]");
    if (!box) return;
    if (!isUnlocked) {
      box.innerHTML = '<div class="empty-row">인증 후 오늘 추천 작업이 표시됩니다.</div>';
      return;
    }
    var recent = recG();
    var sessions = expSessionsG();
    var logs = logG();
    var items = [];
    if (!recent.length) {
      items.push({ text: "복합재 검색부터 시작", href: "./search.html#mode-composite" });
      items.push({ text: "원료별 검색으로 대체 후보 탐색", href: "./search.html#mode-material" });
    } else if (recent.length && !sessions.length && !logs.length) {
      var rc = recent[0];
      items.push({ text: "재현 기록 작성 권장", href: "./experiment-log.html?code=" + encodeURIComponent(rc) });
      items.push({ text: "최근 본 레시피 상세 재검토", href: "./detail.html?code=" + encodeURIComponent(rc) });
    } else {
      var sessionCode = sessions[0] && sessions[0].baseRecipeCode ? sessions[0].baseRecipeCode : "";
      var lc = sessionCode || (logs[0] && logs[0].recipeCode) || recent[0] || "";
      items.push({ text: "비교 또는 다음 개선 검토", href: "./compare.html" });
      if (lc) items.push({ text: "최근 실험 레시피 상세 확인", href: "./detail.html?code=" + encodeURIComponent(lc) });
    }
    box.innerHTML = items.map(function (x) {
      return '<a class="list-link" href="' + esc(x.href) + '"><span>' + esc(x.text) + "</span></a>";
    }).join("");
  }
  function renderHomeTopRecipes(rt, isUnlocked) {
    var box = rt.querySelector("[data-home-top-recipes]");
    if (!box) return;
    if (!isUnlocked) {
      box.innerHTML = '<div class="empty-row">로그인 후 Top Recipe ranking이 표시됩니다.</div>';
      return;
    }
    var rows = computeRecipeRanking(10);
    if (!rows.length) {
      box.innerHTML = '<div class="empty-row">표시할 ranking 데이터가 없습니다.</div>';
      return;
    }
    function topRecipeBrief(row) {
      var r = by(row.recipeCode) || {};
      var title = String(row.recipeTitle || r.title || "").trim();
      if (title && title !== "-") return title;
      var parts = [];
      if (r.targetProperty) parts.push(String(r.targetProperty));
      if (r.targetProduct) parts.push(String(r.targetProduct));
      if (r.application) parts.push(String(r.application));
      if (parts.length) return parts.join(" · ");
      return "레시피 핵심 정보 확인 필요";
    }
    box.innerHTML = rows.map(function (row) {
      var href = "./detail.html?code=" + encodeURIComponent(row.recipeCode);
      var brief = topRecipeBrief(row);
      return "<article class='home-ranking-row' data-home-ranking-row='" + esc(row.recipeCode) + "'>"
        + "<div class='home-ranking-head'><span class='home-ranking-rank'>#" + esc(String(row.rank)) + "</span>"
        + "<div class='home-ranking-main'><a class='home-ranking-code' href='" + esc(href) + "'>" + esc(row.recipeCode) + "</a><span class='home-ranking-title'>" + esc(brief) + "</span></div>"
        + "<strong class='ranking-score-badge' data-home-ranking-score='" + esc(String(row.rankingScore.toFixed(1))) + "'>" + esc(row.rankingScore.toFixed(1)) + "</strong></div>"
        + "<p class='home-ranking-meta'>성공률 " + esc(row.successRatePct.toFixed(1)) + "% | 실험 " + esc(String(row.experimentCount)) + "건 | quality " + esc(row.qualityStatus) + " | variant " + esc(row.variantSuccessRatePct.toFixed(1)) + "%</p>"
        + "</article>";
    }).join("");
  }

  function setHomeLockState(rt, unlocked) {
    rt.classList.toggle("home-state-unlocked", !!unlocked);
    rt.classList.toggle("home-state-locked", !unlocked);
    rt.querySelectorAll("a.nav-link").forEach(function (a) {
      var href = a.getAttribute("href") || "";
      var lock = href !== "./home.html" && href !== "home.html";
      if (lock) a.classList.toggle("is-locked", !unlocked);
    });
    rt.querySelectorAll("[data-logout]").forEach(function (b) { b.disabled = !unlocked; });
    rt.querySelectorAll("[data-home-locked]").forEach(function (el) {
      if ("disabled" in el) el.disabled = !unlocked;
    });
  }

  function axis(target) {
    if (!target) return;
    target.innerHTML = (C.searchAxes || []).map(function (a) {
      return '<article class="axis-card"><h3>' + esc(a.label) + '</h3><p>' + esc(a.desc) + '</p></article>';
    }).join("");
  }
  function links(box, codes, emptyMsg) {
    if (!box) return;
    if (!codes.length) { box.innerHTML = '<div class="empty-row">' + esc(emptyMsg) + '</div>'; return; }
    box.innerHTML = codes.map(function (code) {
      var r = by(code);
      if (!r) return "";
      var prov = recipeProvenanceFor(r.code);
      var sourceLine = "Source: " + (prov.source || "Dataset");
      if (prov.importedAt && prov.importedAt !== "-") sourceLine += " | Imported: " + prov.importedAt;
      if (prov.notebookName && prov.notebookName !== "-") sourceLine += " | Notebook: " + prov.notebookName;
      return '<a class="list-link" href="./detail.html?code=' + encodeURIComponent(r.code) + '"><strong>' + esc(r.code) + '</strong><span>' + esc(r.title) + '</span><span class="source-chip">' + esc(sourceLine) + '</span></a>';
    }).join("");
  }

  function home() {
    var rt = document.querySelector("[data-home-root]");
    if (!rt) return;
    var counterBar = rt.querySelector(".home-counter-bar");
    var msg = rt.querySelector("[data-auth-message]");
    var authForm = rt.querySelector("[data-auth-form]");
    var authPanel = rt.querySelector(".home-auth-panel");
    var userSummary = rt.querySelector("[data-auth-user-summary]");
    var goalAddForm = rt.querySelector("[data-goal-add-form]");
    var goalSearchInput = rt.querySelector("[data-goal-search]");
    var goalScopeFilter = rt.querySelector("[data-goal-scope-filter]");
    var goalSortSelect = rt.querySelector("[data-goal-sort]");
    var goals = goalsGet();
    var goalView = { query: "", scope: "all", sort: "recent" };

    function showMessage(text, tone) {
      if (!msg) return;
      msg.textContent = text || "";
      msg.classList.remove("is-error", "is-success");
      if (tone) msg.classList.add(tone === "error" ? "is-error" : "is-success");
    }
    function renderHomeBlocks() {
      var unlocked = sv();
      setHomeLockState(rt, unlocked);
      if (counterBar) counterBar.style.display = unlocked ? "flex" : "none";
      if (authPanel) authPanel.classList.toggle("is-compact", unlocked);
      if (authForm) authForm.style.display = unlocked ? "none" : "grid";
      if (userSummary) {
        if (!unlocked) {
          userSummary.innerHTML = '<span class="home-pill">로그인 필요</span>';
        } else {
          var sInfo = ssn() || {};
          var email = String(sInfo.email || authAllowedEmail());
          userSummary.innerHTML = '<span class="home-pill">사용자: ' + esc(email) + '</span><span class="home-pill">세션: 활성</span>';
        }
      }

      if (unlocked) {
        links(rt.querySelector("[data-home-recent]"), recG(), "최근 본 레시피가 없습니다.");
        var lb = rt.querySelector("[data-home-logs]");
        var sessions = expSessionsG();
        lb.innerHTML = sessions.length
          ? sessions.slice(0, 5).map(function (x) {
            var goalLabel = x.goalLabel || ((materialGoalDefByKey(x.goalKey || "") || {}).label || "-");
            var when = x.updatedAt ? new Date(x.updatedAt).toLocaleString("ko-KR", { hour12: false }) : "-";
            var title = expSessionTitle(x);
            return '<article class="list-link"><strong>' + esc(title) + '</strong><span>기준 레시피: ' + esc(x.baseRecipeCode || "-") + " | 목표 물성: " + esc(goalLabel) + '</span><span class="additive-card-meta">상태: ' + esc(expStatusLabel(x.status)) + " | 최근 수정: " + esc(when) + '</span><div class="card-actions compact-actions"><a class="ghost-btn start-link" href="./experiment-log.html?sessionId=' + encodeURIComponent(x.sessionId) + '">이어하기</a></div></article>';
          }).join("")
          : '<div class="empty-row">최근 실험 세션이 없습니다.</div>';
      } else {
        var recentBox = rt.querySelector("[data-home-recent]");
        var logBox = rt.querySelector("[data-home-logs]");
        if (recentBox) recentBox.innerHTML = '<div class="empty-row">로그인 후 최근 본 레시피를 확인할 수 있습니다.</div>';
        if (logBox) logBox.innerHTML = '<div class="empty-row">로그인 후 최근 실험 이어하기가 표시됩니다.</div>';
      }
      renderTodayTasks(rt, unlocked);
      renderGoalTodayFocus(rt, goals, unlocked);
      renderHomeTopRecipes(rt, unlocked);
      buildTopRecipeList();
      renderGoalProgress(rt, goals);
      renderGoalRows(rt, goals, unlocked, goalView);
    }
    function initializeGoalControls() {
      if (goalScopeFilter && !goalScopeFilter.dataset.ready) {
        goalScopeFilter.innerHTML = '<option value="all">전체</option>'
          + GOAL_SCOPE_DEFS.map(function (x) { return '<option value="' + esc(x.key) + '">' + esc(x.label) + "</option>"; }).join("");
        goalScopeFilter.value = "all";
        goalScopeFilter.dataset.ready = "1";
      }
      if (goalSortSelect && !goalSortSelect.dataset.ready) {
        goalSortSelect.innerHTML = '<option value="recent">최근 수정순</option><option value="due">마감일순</option><option value="priority">우선순위순</option>';
        goalSortSelect.value = "recent";
        goalSortSelect.dataset.ready = "1";
      }
      if (goalAddForm && !goalAddForm.dataset.ready) {
        var scopeSel = goalAddForm.querySelector("[name='goalScope']");
        var statusSel = goalAddForm.querySelector("[name='goalStatus']");
        var prSel = goalAddForm.querySelector("[name='goalPriority']");
        var dueInput = goalAddForm.querySelector("[name='goalDueDate']");
        var linkSel = goalAddForm.querySelector("[name='goalLinkedType']");
        if (scopeSel) scopeSel.innerHTML = GOAL_SCOPE_DEFS.map(function (x) { return '<option value="' + esc(x.key) + '">' + esc(x.label) + "</option>"; }).join("");
        if (statusSel) statusSel.innerHTML = GOAL_STATUS_DEFS.map(function (x) { return '<option value="' + esc(x.key) + '"' + (x.key === "planned" ? " selected" : "") + ">" + esc(x.label) + "</option>"; }).join("");
        if (prSel) prSel.innerHTML = GOAL_PRIORITY_DEFS.map(function (x) { return '<option value="' + esc(x.key) + '"' + (x.key === "normal" ? " selected" : "") + ">" + esc(x.label) + "</option>"; }).join("");
        if (linkSel) linkSel.innerHTML = '<option value="none">없음</option><option value="recipe">레시피 코드</option><option value="session">실험 세션</option><option value="page">페이지</option>';
        if (dueInput && !dueInput.value) dueInput.value = todayIso();
        goalAddForm.dataset.ready = "1";
        goalAddForm.addEventListener("submit", function (ev) {
          ev.preventDefault();
          if (!sv()) return;
          var title = String((goalAddForm.querySelector("[name='goalTitle']") || {}).value || "").trim();
          if (!title) {
            showMessage("목표 제목을 입력하세요.", "error");
            return;
          }
          goals = goalAdd(
            String((goalAddForm.querySelector("[name='goalScope']") || {}).value || "daily"),
            {
              title: title,
              status: String((goalAddForm.querySelector("[name='goalStatus']") || {}).value || "planned"),
              priority: String((goalAddForm.querySelector("[name='goalPriority']") || {}).value || "normal"),
              dueDate: String((goalAddForm.querySelector("[name='goalDueDate']") || {}).value || ""),
              linkedType: String((goalAddForm.querySelector("[name='goalLinkedType']") || {}).value || "none"),
              linkedId: String((goalAddForm.querySelector("[name='goalLinkedId']") || {}).value || ""),
              note: String((goalAddForm.querySelector("[name='goalNote']") || {}).value || ""),
            }
          );
          goalAddForm.reset();
          if (scopeSel) scopeSel.value = "daily";
          if (statusSel) statusSel.value = "planned";
          if (prSel) prSel.value = "normal";
          if (linkSel) linkSel.value = "none";
          if (dueInput) dueInput.value = todayIso();
          showMessage("목표를 추가했습니다.", "success");
          renderHomeBlocks();
        });
      }
      if (goalSearchInput && !goalSearchInput.dataset.ready) {
        goalSearchInput.dataset.ready = "1";
        goalSearchInput.addEventListener("input", function () {
          goalView.query = goalSearchInput.value || "";
          renderHomeBlocks();
        });
      }
      if (goalScopeFilter && !goalScopeFilter.dataset.bind) {
        goalScopeFilter.dataset.bind = "1";
        goalScopeFilter.addEventListener("change", function () {
          goalView.scope = goalScopeFilter.value || "all";
          renderHomeBlocks();
        });
      }
      if (goalSortSelect && !goalSortSelect.dataset.bind) {
        goalSortSelect.dataset.bind = "1";
        goalSortSelect.addEventListener("change", function () {
          goalView.sort = goalSortSelect.value || "recent";
          renderHomeBlocks();
        });
      }
    }

    rt.addEventListener("click", function (ev) {
      var t = ev.target;
      if (!(t instanceof HTMLElement)) return;
      var action = t.getAttribute("data-goal-action");
      if (!action) return;
      if (!sv()) return;
      var scope = String(t.getAttribute("data-goal-scope") || "");
      var id = Number(t.getAttribute("data-goal-id") || "0");
      if (!id) return;
      if (action === "delete") {
        goals = goalDelete(scope, id);
        showMessage("목표를 삭제했습니다.", "success");
        renderHomeBlocks();
        return;
      }
      if (action === "done" || action === "pause" || action === "progress") {
        var statusKey = action === "done" ? "done" : (action === "pause" ? "paused" : "in_progress");
        goals = goalPatch(scope, id, { status: statusKey });
        showMessage("목표 상태를 " + goalStatusLabel(statusKey) + "로 변경했습니다.", "success");
        renderHomeBlocks();
        return;
      }
      if (action === "edit") {
        var current = goalScopeRows(goals, scope).find(function (x) { return Number(x.id) === id; });
        if (!current) return;
        var nt = prompt("목표 제목", current.title);
        if (nt == null) return;
        var nd = prompt("마감일 (YYYY-MM-DD, 비워둘 수 있음)", current.dueDate || "");
        if (nd == null) return;
        var nn = prompt("메모", current.note || "");
        if (nn == null) return;
        goals = goalPatch(scope, id, { title: nt, dueDate: nd, note: nn });
        showMessage("목표를 수정했습니다.", "success");
        renderHomeBlocks();
      }
    });

    if (authForm && !authForm.dataset.ready) {
      authForm.dataset.ready = "1";
      authForm.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var email = String((authForm.querySelector("[name='email']") || {}).value || "").trim().toLowerCase();
        var pw = String((authForm.querySelector("[name='password']") || {}).value || "").trim();
        if (!email) email = authAllowedEmail();
        if (email !== authAllowedEmail()) { showMessage("허용되지 않은 계정입니다.", "error"); return; }
        if (!pw) { showMessage("비밀번호를 입력하세요.", "error"); return; }
        if (!checkPassword(pw)) {
          showMessage("비밀번호가 일치하지 않습니다.", "error");
          return;
        }
        sg(email);
        showMessage("로컬 인증 완료. 대시보드를 사용할 수 있습니다.", "success");
        var n = new URLSearchParams(location.search).get("next");
        location.href = n || "./home.html";
      });
    }

    initializeGoalControls();
    renderHomeBlocks();
  }

  function mk(target, values, name, labels) {
    if (!target) return;
    target.innerHTML = values.map(function (v, i) {
      return '<label class="option-row"><input type="checkbox" name="' + name + '" value="' + esc(v) + '"><span>' + esc(labels ? labels[i] : v) + '</span></label>';
    }).join("");
  }
  function vals(rt, name) {
    return Array.from(rt.querySelectorAll('input[name="' + name + '"]:checked')).map(function (x) { return x.value; });
  }
  function hasKo(v) { return /[가-힣]/.test(String(v || "")); }
  function hasEn(v) { return /[A-Za-z]/.test(String(v || "")); }
  function firstChunk(v, re) {
    var raw = String(v || "");
    var parts = raw.split(/[|,;/]+/).map(function (x) { return x.trim(); }).filter(Boolean);
    for (var i = 0; i < parts.length; i += 1) {
      if (re.test(parts[i])) return parts[i];
    }
    return "";
  }
  function materialDisplayLabel(m) {
    var name = String((m && m.standardName) || "").trim();
    var aliases = String((m && m.aliases) || "").trim();
    if (!name) return "-";
    if (hasEn(name) && hasKo(name)) return name.replace(/\s*\(/g, " (");
    var en = hasEn(name) ? name : firstChunk(aliases, /[A-Za-z]/);
    var ko = hasKo(name) ? name : firstChunk(aliases, /[가-힣]/);
    if (en && ko && en !== ko) return en + " (" + ko + ")";
    return name;
  }
  function materialRoleSnippet(m) {
    var role = String((m && m.roles) || "").split(/[|,/]+/).map(function (x) { return x.trim(); }).filter(Boolean)[0] || "";
    var cat = String((m && m.categoryTags) || "").split(/[|,/]+/).map(function (x) { return x.trim(); }).filter(Boolean)[0] || "";
    return role || cat || "역할 정보 확인 필요";
  }
  function materialGoalDefs() {
    var defs = Array.isArray(C.materialGoalDefs) ? C.materialGoalDefs : [];
    return defs.map(function (d) {
      return {
        key: d.key,
        label: d.label,
        keywords: Array.isArray(d.keywords) ? d.keywords : [],
        facets: Array.isArray(d.facets) ? d.facets : [],
      };
    }).filter(function (d) { return !!d.key && !!d.label; });
  }
  function materialGoalDefByKey(key) {
    return materialGoalDefs().find(function (d) { return d.key === key; }) || null;
  }
  function materialGoalDefByLabel(label) {
    return materialGoalDefs().find(function (d) { return d.label === label; }) || null;
  }
  function materialGoalScoreProfiles() {
    return {
      flexibility: {
        directKeywords: ["유연", "인성", "탄성", "균열 저감", "ductile", "toughness", "flexibility", "연성"],
        roleKeywords: ["섬유보강", "polymer", "latex", "bio", "보강", "탄성", "flexible"],
        supportKeywords: ["균열", "crack", "strain", "변형"],
        oppositeKeywords: ["취성", "brittle", "경도만 증가", "과도 경화"],
        preferredFacets: ["fiber", "bio_hybrid", "surface_modifier"],
        topDirectMin: 10,
        topScoreMin: 70,
      },
      lightweight: {
        directKeywords: ["경량", "저밀도", "기공", "발포", "foam", "lightweight", "porous"],
        roleKeywords: ["발포", "foaming", "기공 제어", "경량화", "hollow"],
        supportKeywords: ["density", "밀도", "단열"],
        oppositeKeywords: ["고밀도", "densification", "치밀화만", "중량 증가"],
        preferredFacets: ["foaming", "byproduct", "bio_hybrid"],
        topDirectMin: 10,
        topScoreMin: 70,
      },
      fire_resistance: {
        directKeywords: ["내화", "고온", "열 안정", "refractory", "thermal stability", "heat resistance"],
        roleKeywords: ["세라믹", "무기질", "알루미나", "실리카", "난연", "내열"],
        supportKeywords: ["열충격", "char", "고온 구조"],
        oppositeKeywords: ["열분해", "저온 약화", "smoke", "연기 증가"],
        preferredFacets: ["functional_inorganic", "flame", "binder"],
        topDirectMin: 10,
        topScoreMin: 70,
      },
      flame_retardant: {
        directKeywords: ["난연", "방염", "화염 지연", "retardant", "flame resistance", "self-extinguish"],
        roleKeywords: ["halogen-free", "phosphate", "난연", "char", "smoke suppression"],
        supportKeywords: ["UL94", "LOI", "발연"],
        oppositeKeywords: ["가연성", "combustible", "연소 촉진"],
        preferredFacets: ["flame", "functional_inorganic", "coating"],
        topDirectMin: 10,
        topScoreMin: 70,
      },
      water_resistance: {
        directKeywords: ["내수", "방수", "발수", "소수성", "water resistance", "waterproof", "hydrophobic", "흡수 저감", "흡수율 저감", "수분 차단", "내수 안정화"],
        roleKeywords: ["표면개질", "surface modifier", "coating", "실란", "silane", "siloxane", "치밀화", "공극 제어", "seal"],
        supportKeywords: ["치밀", "공극", "흡수율", "moisture barrier", "permeability"],
        oppositeKeywords: ["친수", "hydrophilic", "흡수 증가", "water absorbent", "기공 증가", "발포 과다", "셀룰로오스", "cellulose", "전분", "starch"],
        preferredFacets: ["coating", "surface_modifier", "binder", "functional_inorganic"],
        topDirectMin: 12,
        topScoreMin: 80,
      },
      acid_resistance: {
        directKeywords: ["내산", "acid resistance", "chemical resistance", "산 저항", "부식 저항"],
        roleKeywords: ["표면개질", "치밀화", "silica", "alumina", "chemical barrier"],
        supportKeywords: ["용출 저감", "durability", "chemical stable"],
        oppositeKeywords: ["산 반응", "acid sensitive", "용해", "부식 증가"],
        preferredFacets: ["functional_inorganic", "surface_modifier", "binder"],
        topDirectMin: 10,
        topScoreMin: 70,
      },
      surface_hardness: {
        directKeywords: ["경도", "마모", "내스크래치", "hardness", "abrasion resistance", "wear"],
        roleKeywords: ["hardener", "coating", "ceramic", "silica", "강화"],
        supportKeywords: ["표면 강화", "scratch"],
        oppositeKeywords: ["연화", "softening", "가소화 과다"],
        preferredFacets: ["hardness", "coating", "functional_inorganic"],
        topDirectMin: 10,
        topScoreMin: 70,
      },
      insulation: {
        directKeywords: ["단열", "insulation", "열전도도 저감", "thermal conductivity", "저열전도"],
        roleKeywords: ["발포", "경량", "기공 제어", "fiber", "porous"],
        supportKeywords: ["heat flow", "thermal barrier", "density"],
        oppositeKeywords: ["열전도 상승", "conductive", "고밀도 충진"],
        preferredFacets: ["foaming", "fiber", "bio_hybrid"],
        topDirectMin: 10,
        topScoreMin: 70,
      },
      adsorption: {
        directKeywords: ["흡착", "adsorption", "비표면적", "기공", "sorption", "porosity"],
        roleKeywords: ["활성탄", "zeolite", "기능성 무기질", "표면적 증가"],
        supportKeywords: ["surface area", "pore", "capture"],
        oppositeKeywords: ["비흡착", "dense coating", "기공 폐쇄"],
        preferredFacets: ["functional_inorganic", "byproduct", "bio_hybrid"],
        topDirectMin: 10,
        topScoreMin: 70,
      },
      high_strength: {
        directKeywords: ["고강도", "압축 강도", "강도 향상", "strength", "compressive", "reinforcement"],
        roleKeywords: ["섬유보강", "binder", "silica", "slag", "강화"],
        supportKeywords: ["밀도", "치밀화", "bonding"],
        oppositeKeywords: ["강도 저하", "취성 파괴", "과도 발포"],
        preferredFacets: ["binder", "fiber", "functional_inorganic"],
        topDirectMin: 10,
        topScoreMin: 70,
      },
    };
  }
  function materialGoalScoreProfile(goalKey) {
    var map = materialGoalScoreProfiles();
    return map[goalKey] || {
      directKeywords: [],
      roleKeywords: [],
      supportKeywords: [],
      oppositeKeywords: [],
      preferredFacets: [],
      topDirectMin: 10,
      topScoreMin: 70,
    };
  }
  function textKeywordHits(text, keywords) {
    var src = String(text || "").toLowerCase();
    var seen = {};
    var out = [];
    (keywords || []).forEach(function (kw) {
      var low = String(kw || "").toLowerCase().trim();
      if (!low || seen[low]) return;
      if (src.indexOf(low) >= 0) {
        seen[low] = true;
        out.push(kw);
      }
    });
    return out;
  }
  function materialGoalScoreBreakdown(m, goalDef, profile) {
    var roleText = [m.standardName, m.aliases, m.categoryTags, m.roles].join(" ").toLowerCase();
    var directText = [m.effectsRisks, m.physchemSummary, m.validationTests, m.formulationRange, m.searchBlob].join(" ").toLowerCase();
    var riskText = [m.effectsRisks, m.processSensitivity].join(" ").toLowerCase();
    var directHits = textKeywordHits(directText, profile.directKeywords || []);
    var roleHits = textKeywordHits(roleText, profile.roleKeywords || []);
    var supportHits = textKeywordHits(directText, profile.supportKeywords || []);
    var oppositeHits = textKeywordHits(directText, profile.oppositeKeywords || []);
    var facetHits = (profile.preferredFacets || []).filter(function (f) { return (m.facets || []).indexOf(f) >= 0; });
    var riskHits = textKeywordHits(riskText, ["리스크", "위험", "주의", "저하", "감소", "불량", "risk", "warning", "unstable", "변동"]);
    var evidence = ME[m.materialId] || { usage: 0, success: 0, failure: 0, pending: 0, unknown: 0 };

    var directScore = Math.min(44, directHits.length * 10 + supportHits.length * 4 + facetHits.length * 3);
    var roleScore = Math.min(26, roleHits.length * 8 + facetHits.length * 4);
    var successScore = Math.min(22, evidence.success * 3 + Math.max(0, evidence.usage - evidence.success) * 1);
    var riskPenalty = -Math.min(24, riskHits.length * 6 + evidence.failure * 4);
    var oppositePenalty = -Math.min(72, oppositeHits.length * 28);
    var total = directScore * 4 + roleScore * 2 + successScore + riskPenalty + oppositePenalty;
    var topEligible = directScore >= Number(profile.topDirectMin || 10)
      && total >= Number(profile.topScoreMin || 70)
      && oppositeHits.length === 0;
    var reasonBits = [];
    if (directHits[0]) reasonBits.push("직접 적합: " + directHits[0]);
    if (roleHits[0]) reasonBits.push("역할 적합: " + roleHits[0]);
    reasonBits.push("성공 근거 " + evidence.success + "건");
    var caution = "";
    if (oppositeHits.length) caution = "주의: 반대 성향(" + oppositeHits[0] + ") 단서가 있어 상위 제외";
    else if (riskHits.length || evidence.failure > 0) caution = "주의: 리스크/실패 근거 점검 필요";
    else caution = "주의: 배합비/공정 조건에서 재확인 필요";
    return {
      total: total,
      topEligible: topEligible,
      directScore: directScore,
      roleScore: roleScore,
      successScore: successScore,
      riskPenalty: riskPenalty,
      oppositePenalty: oppositePenalty,
      evidence: evidence,
      directHits: directHits,
      roleHits: roleHits,
      supportHits: supportHits,
      oppositeHits: oppositeHits,
      reasonLine: reasonBits.join(" | "),
      cautionLine: caution,
      goalLabel: goalDef ? goalDef.label : "",
    };
  }
  function recommendationTierRank(tier) {
    if (tier === "gold") return 3;
    if (tier === "silver") return 2;
    return 1;
  }
  function recommendationTierLabel(tier) {
    if (tier === "gold") return "Gold";
    if (tier === "silver") return "Silver";
    return "Bronze";
  }
  function materialFacetKeyForMaterial(m) {
    var defs = materialFacetDefsOrdered();
    var facets = Array.isArray(m && m.facets) ? m.facets : [];
    for (var i = 0; i < defs.length; i += 1) {
      if (facets.indexOf(defs[i].key) >= 0) return defs[i].key;
    }
    var blob = [
      (m && m.categoryTags) || "",
      (m && m.roles) || "",
      (m && m.standardName) || "",
      (m && m.aliases) || "",
      (m && m.physchemSummary) || "",
    ].join(" ").toLowerCase();
    for (var j = 0; j < defs.length; j += 1) {
      var hit = defs[j].keywords.some(function (kw) {
        var low = String(kw || "").toLowerCase();
        return !!low && blob.indexOf(low) >= 0;
      });
      if (hit) return defs[j].key;
    }
    return "";
  }
  function materialCategoryGroups(list) {
    var defs = materialFacetDefsOrdered();
    var map = {};
    defs.forEach(function (d) { map[d.key] = []; });
    var uncategorized = [];
    (list || []).forEach(function (x) {
      var key = materialFacetKeyForMaterial(x.material);
      if (key && map[key]) map[key].push(x);
      else uncategorized.push(x);
    });
    var groups = defs.map(function (d) {
      return { key: d.key, label: d.label, items: map[d.key] || [] };
    }).filter(function (g) { return g.items.length > 0; });
    if (uncategorized.length) {
      groups.push({ key: "uncategorized", label: "기타 원료", items: uncategorized });
    }
    return groups;
  }
  function additiveFacetDefs() {
    var defs = Array.isArray(C.additiveFocusFacets) ? C.additiveFocusFacets : [];
    return defs.map(function (d) {
      return { key: d.key, label: d.label || d.key };
    }).filter(function (d) { return !!d.key; });
  }
  function additiveFacetMap() {
    var map = {};
    additiveFacetDefs().forEach(function (d) { map[d.key] = d.label; });
    return map;
  }
  function additiveFacetLabel(facetKey) {
    var d = additiveFacetDefs().find(function (x) { return x.key === facetKey; });
    return d ? d.label : flabel(facetKey);
  }
  function materialPrimaryAdditiveFacet(m) {
    var map = additiveFacetMap();
    var facets = (m && m.facets) || [];
    for (var i = 0; i < facets.length; i += 1) {
      if (map[facets[i]]) return facets[i];
    }
    return "";
  }
  function isAdditiveMaterial(m) {
    return !!materialPrimaryAdditiveFacet(m);
  }
  function firstPhrase(text) {
    var raw = String(text || "").trim();
    if (!raw) return "";
    var parts = raw.split(/[.|!?\n]/).map(function (x) { return x.trim(); }).filter(Boolean);
    return parts.length ? parts[0] : raw;
  }
  function materialRoleText(m) {
    return firstPhrase((m && m.roles) || "") || firstPhrase((m && m.categoryTags) || "") || "역할 정보 확인 필요";
  }
  function materialRoleDefs() {
    return [
      {
        key: "binder",
        keywords: ["binder", "결합", "결합제", "binding", "matrix", "polymer", "cementitious", "slurry"],
        goalHints: ["고강도", "강도", "내수", "내산", "표면경도"],
        expHints: ["분리", "박리", "점착", "결합", "층분리"],
      },
      {
        key: "filler",
        keywords: ["filler", "충전", "충진", "fill", "ash", "powder", "aggregate", "silica", "alumina"],
        goalHints: ["치밀", "강도", "내화", "표면경도"],
        expHints: ["수축", "공극", "밀도", "충진"],
      },
      {
        key: "reinforcement",
        keywords: ["reinforcement", "reinforce", "fiber", "섬유", "보강", "toughness", "인성"],
        goalHints: ["유연", "고강도", "강도"],
        expHints: ["균열", "crack", "파단", "인성"],
      },
      {
        key: "modifier",
        keywords: ["modifier", "modification", "surface", "개질", "silane", "siloxane", "latex", "dispersant"],
        goalHints: ["내수", "유연", "내산", "흡착"],
        expHints: ["흡수", "접착", "표면", "분산", "안정화"],
      },
      {
        key: "foaming_agent",
        keywords: ["foaming", "foam", "발포", "기포", "hollow", "porous", "gas"],
        goalHints: ["경량", "단열", "흡착"],
        expHints: ["기포", "팽창", "밀도", "경량"],
      },
      {
        key: "curing_accelerator",
        keywords: ["accelerator", "촉진", "curing", "경화", "hardener", "activation", "activator"],
        goalHints: ["고강도", "경도", "내화"],
        expHints: ["경화", "양생", "건조", "setting", "미경화"],
      },
    ];
  }
  function roleConfidenceLabel(conf) {
    var c = Number(conf || 0);
    if (!Number.isFinite(c)) c = 0;
    if (c < 0) c = 0;
    if (c > 1) c = 1;
    return Math.round(c * 100) + "%";
  }
  function inferMaterialRoleForMaterial(m, ctx) {
    var mm = m || {};
    var context = ctx || {};
    var textBlob = [
      mm.standardName || "",
      mm.aliases || "",
      mm.roles || "",
      mm.categoryTags || "",
      mm.effectsRisks || "",
      mm.searchBlob || "",
    ].join(" ").toLowerCase();
    var goalBlob = String(context.goalBlob || "").toLowerCase();
    var expBlob = String(context.expBlob || "").toLowerCase();
    var defs = materialRoleDefs();
    var best = { key: "modifier", score: 0, hits: [] };
    var secondScore = 0;
    defs.forEach(function (d) {
      var kwHits = textKeywordHits(textBlob, d.keywords || []);
      var goalHits = textKeywordHits(goalBlob, d.goalHints || []);
      var expHits = textKeywordHits(expBlob, d.expHints || []);
      var score = kwHits.length * 20 + goalHits.length * 7 + expHits.length * 5;
      if (String(mm.roles || "").toLowerCase().indexOf(d.key) >= 0) score += 22;
      if (String(mm.categoryTags || "").toLowerCase().indexOf(d.key.replace("_", " ")) >= 0) score += 10;
      if (score > best.score) {
        secondScore = best.score;
        best = { key: d.key, score: score, hits: kwHits.concat(goalHits).concat(expHits) };
      } else if (score > secondScore) {
        secondScore = score;
      }
    });
    var confidence = 0.32 + Math.min(0.56, best.score / 140) + Math.min(0.12, Math.max(0, best.score - secondScore) / 120);
    if (!Number.isFinite(confidence)) confidence = 0.35;
    if (confidence < 0.2) confidence = 0.2;
    if (confidence > 0.98) confidence = 0.98;
    return {
      role: best.key,
      confidence: confidence,
      confidenceText: roleConfidenceLabel(confidence),
      evidence: dataAdminUnique(best.hits, 4),
    };
  }
  function inferMaterialRoles(recipe) {
    var r = recipe || {};
    var expRows = expSessionsG().filter(function (s) {
      return String(s.baseRecipeCode || s.recipeCode || "") === String(r.code || "");
    });
    var expBlob = expRows.map(function (s) {
      return [
        s.evaluation || "",
        s.resultStatus || "",
        s.observationText || "",
        s.resultSignalText || "",
        s.processMemoText || "",
        s.resultNotes || "",
      ].join(" ");
    }).join(" ").toLowerCase();
    var goalBlob = [r.targetProperty || "", r.targetProduct || "", r.application || ""].join(" ").toLowerCase();
    var seen = {};
    var rows = [];
    (r.materialHits || []).forEach(function (h) {
      if (!h || !h.materialId || seen[h.materialId]) return;
      seen[h.materialId] = true;
      var mm = MM[h.materialId] || {
        materialId: h.materialId,
        standardName: h.standardName || h.materialId,
        aliases: "",
        roles: h.roles || "",
        categoryTags: h.categoryTags || "",
        effectsRisks: "",
        searchBlob: [h.standardName || "", h.roles || "", h.categoryTags || ""].join(" ").toLowerCase(),
      };
      var rolePack = inferMaterialRoleForMaterial(mm, { goalBlob: goalBlob, expBlob: expBlob });
      rows.push({
        material: materialDisplayLabel(mm),
        materialId: mm.materialId || h.materialId || "",
        role: rolePack.role,
        confidence: rolePack.confidence,
        confidenceText: rolePack.confidenceText,
        evidence: rolePack.evidence || [],
      });
    });
    rows.sort(function (a, b) {
      if (Number(b.confidence || 0) !== Number(a.confidence || 0)) return Number(b.confidence || 0) - Number(a.confidence || 0);
      return String(a.material || "").localeCompare(String(b.material || ""));
    });
    return rows.slice(0, 12);
  }
  function materialExpectedChangeText(m, goalDef) {
    var effects = firstPhrase((m && m.effectsRisks) || "");
    if (effects) return effects;
    if (goalDef && goalDef.label) return goalDef.label + " 향상 가능성";
    return "예상 물성 변화 정보 점검 필요";
  }
  function materialRiskText(m) {
    var raw = String((m && m.effectsRisks) || "");
    var pieces = raw.split(/[.|!?\n]/).map(function (x) { return x.trim(); }).filter(Boolean);
    for (var i = 0; i < pieces.length; i += 1) {
      if (any(pieces[i], ["리스크", "위험", "주의", "저하", "감소", "불량", "risk", "warning"])) return pieces[i];
    }
    return "리스크는 상세 검증 필요";
  }
  function materialFormulationRangeText(m) {
    var raw = String((m && m.formulationRange) || "").trim();
    if (!raw) return "배합 범위 데이터 없음 (소량 보수 시작 권장)";
    var first = raw.split(/[|;\n]/).map(function (x) { return x.trim(); }).filter(Boolean)[0] || raw;
    return first;
  }
  function materialReviewPointText(m) {
    var process = firstPhrase((m && m.processSensitivity) || "");
    if (process) return process;
    var test = firstPhrase((m && m.validationTests) || "");
    if (test) return test;
    return "소량 사전 테스트 후 본 실험에 반영";
  }
  function materialBinderMatch(m, binderDef) {
    if (!binderDef || !binderDef.key) {
      return { score: 0, level: "중립", line: "바인더 자동 해석: 상세 호환성은 레시피 기준으로 확인" };
    }
    var blob = String((m && m.searchBlob) || "").toLowerCase();
    var keys = Array.isArray(binderDef.keywords) ? binderDef.keywords : [];
    var hits = keys.filter(function (kw) {
      var low = String(kw || "").toLowerCase();
      return !!low && blob.indexOf(low) >= 0;
    });
    if (hits.length >= 2) {
      return { score: 12, level: "높음", line: binderDef.label + " 계열과 상대적으로 호환성이 높습니다." };
    }
    if (hits.length === 1) {
      return { score: 6, level: "보통", line: binderDef.label + " 계열에서 조건부 호환 가능성이 있습니다." };
    }
    return { score: -2, level: "낮음", line: binderDef.label + " 계열에서는 사전 소량 테스트가 필요합니다." };
  }
  function materialAvoidWhenText(m, goalDefs) {
    var risks = String((m && m.effectsRisks) || "");
    var pieces = risks.split(/[.|!?\n]/).map(function (x) { return x.trim(); }).filter(Boolean);
    for (var i = 0; i < pieces.length; i += 1) {
      if (any(pieces[i], ["주의", "위험", "저하", "감소", "불량", "risk", "warning", "unstable", "응집"])) {
        return pieces[i];
      }
    }
    var defs = goalDefs || [];
    for (var j = 0; j < defs.length; j += 1) {
      var profile = materialGoalScoreProfile(defs[j].key);
      var opposite = textKeywordHits((m && m.searchBlob) || "", profile.oppositeKeywords || []);
      if (opposite.length) {
        return defs[j].label + " 목표에서 '" + opposite[0] + "' 경향이 보이면 피하는 것이 안전합니다.";
      }
    }
    return "초기 배합에서는 고함량 투입을 피하고 단계적으로 검증하세요.";
  }
  function materialExperimentDifficulty(m, riskText, binderLevel, rangeText) {
    var riskSrc = [String(riskText || ""), String((m && m.processSensitivity) || ""), String((m && m.effectsRisks) || "")].join(" ").toLowerCase();
    var hardSignals = ["고위험", "위험", "주의", "warning", "unstable", "민감", "정밀", "strict", "불량", "crack"];
    var easySignals = ["안정", "stable", "low risk", "보편", "general", "easy"];
    var hard = hardSignals.filter(function (k) { return riskSrc.indexOf(k) >= 0; }).length;
    var easy = easySignals.filter(function (k) { return riskSrc.indexOf(k) >= 0; }).length;
    var hasRange = !!String(rangeText || "").trim() && String(rangeText || "").indexOf("데이터 없음") < 0;
    var score = hard * 3 - easy * 2 + (binderLevel === "낮음" ? 2 : 0) + (hasRange ? -1 : 1);
    if (score <= 1) return "낮음";
    if (score <= 4) return "보통";
    return "높음";
  }
  function materialEvidenceSummary(materialId) {
    var row = ME[materialId] || { usage: 0, success: 0, failure: 0, pending: 0, unknown: 0 };
    return row;
  }
  function alternativeMaterials(materialId, limit) {
    var me = MM[materialId];
    if (!me) return [];
    var myFacet = materialPrimaryAdditiveFacet(me);
    if (!myFacet) return [];
    var rows = M.filter(function (m) {
      if (m.materialId === materialId) return false;
      return m.facets.indexOf(myFacet) >= 0;
    }).sort(function (a, b) {
      var au = MU[a.materialId] || 0;
      var bu = MU[b.materialId] || 0;
      if (bu !== au) return bu - au;
      return materialDisplayLabel(a).localeCompare(materialDisplayLabel(b));
    });
    return rows.slice(0, limit || 2);
  }
  function additiveRecommendations(s, rows, matCtx) {
    var goalDef = materialGoalDefByKey(s.materialGoal || "");
    var selected = (s.materialIds || []).filter(Boolean);
    var selectedMap = {};
    selected.forEach(function (id) { selectedMap[id] = true; });
    var source = [];
    if (matCtx && matCtx.candidates && matCtx.candidates.length) {
      source = matCtx.candidates.slice();
    } else if (goalDef) {
      source = materialCandidatesForGoal(goalDef.key).slice();
    } else {
      source = M.map(function (m) { return { material: m, score: 0, reason: "기본 후보" }; });
    }
    var out = source.map(function (x) {
      var m = x.material;
      if (!isAdditiveMaterial(m)) return null;
      var score = Number(x.score || 0);
      if (selectedMap[m.materialId]) score += 8;
      var evidence = materialEvidenceSummary(m.materialId);
      var usage = evidence.usage || MU[m.materialId] || 0;
      score += Math.min(8, Math.floor(usage / 8));
      var alt = alternativeMaterials(m.materialId, 2);
      var facetKey = materialPrimaryAdditiveFacet(m);
      var rangeText = materialFormulationRangeText(m);
      var binderInfo = materialBinderMatch(m, null);
      var avoidText = materialAvoidWhenText(m, goalDef ? [goalDef] : []);
      var riskText = materialRiskText(m);
      return {
        material: m,
        score: score,
        facetKey: facetKey,
        facetLabel: additiveFacetLabel(facetKey),
        roleText: materialRoleText(m),
        expectedChange: materialExpectedChangeText(m, goalDef),
        riskText: riskText,
        avoidText: avoidText,
        rangeText: rangeText,
        binderText: binderInfo.line,
        difficulty: materialExperimentDifficulty(m, riskText, binderInfo.level, rangeText),
        alternatives: alt,
        recipeHits: usage,
        successHits: evidence.success || 0,
      };
    }).filter(Boolean).sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if ((b.successHits || 0) !== (a.successHits || 0)) return (b.successHits || 0) - (a.successHits || 0);
      if ((b.recipeHits || 0) !== (a.recipeHits || 0)) return (b.recipeHits || 0) - (a.recipeHits || 0);
      return materialDisplayLabel(a.material).localeCompare(materialDisplayLabel(b.material));
    });

    var seen = {};
    var dedup = [];
    out.forEach(function (x) {
      if (seen[x.material.materialId]) return;
      seen[x.material.materialId] = true;
      dedup.push(x);
    });

    if (rows && rows.length) {
      var rowMat = {};
      rows.forEach(function (r) {
        (r.materialHits || []).forEach(function (h) {
          rowMat[h.materialId] = true;
        });
      });
      dedup = dedup.filter(function (x) {
        return rowMat[x.material.materialId] || selectedMap[x.material.materialId];
      }).concat(dedup.filter(function (x) {
        return !rowMat[x.material.materialId] && !selectedMap[x.material.materialId];
      }));
    }
    return dedup.slice(0, 12);
  }
  function renderAdditiveEngineList(target, rows) {
    if (!target) return;
    if (!rows.length) {
      target.innerHTML = '<div class="empty-row">조건에 맞는 추가 배합물질 제안이 없습니다.</div>';
      return;
    }
    target.innerHTML = rows.map(function (x) {
      var m = x.material;
      var altText = x.alternatives.length
        ? x.alternatives.map(function (a) { return materialDisplayLabel(a); }).join(", ")
        : "대체 후보 탐색 필요";
      return '<article class="list-link"><strong>' + esc(materialDisplayLabel(m)) + ' | ' + esc(x.facetLabel) + '</strong><span>왜 맞는지: ' + esc(x.roleText) + " | " + esc(x.expectedChange) + '</span><span class="additive-card-meta">언제 피해야 하는지: ' + esc(x.avoidText) + '</span><span class="additive-card-meta">실험 시작 난이도: ' + esc(x.difficulty || "보통") + '</span><details class="card-more"><summary>더보기</summary><span class="additive-card-meta">배합 범위: ' + esc(x.rangeText || "-") + '</span><span class="additive-card-meta">대체 물질: ' + esc(altText) + '</span><span class="additive-card-meta">근거 레시피: 성공 ' + esc(String(x.successHits || 0)) + '건 / 전체 ' + esc(String(x.recipeHits || 0)) + "건</span></details></article>";
    }).join("");
  }
  function topCoreAdditivesFromRows(rows, limit) {
    var score = {};
    rows.forEach(function (r) {
      (r.materialHits || []).forEach(function (h) {
        var m = MM[h.materialId];
        if (!m || !isAdditiveMaterial(m)) return;
        score[h.materialId] = (score[h.materialId] || 0) + 1;
      });
    });
    return Object.keys(score).map(function (id) {
      return { materialId: id, count: score[id], material: MM[id] };
    }).sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return materialDisplayLabel(a.material).localeCompare(materialDisplayLabel(b.material));
    }).slice(0, limit || 6);
  }
  function renderCoreAdditiveChips(target, rows) {
    if (!target) return;
    var top = topCoreAdditivesFromRows(rows, 8);
    if (!top.length) {
      target.innerHTML = '<span class="inactive-caption">현재 결과에서 핵심 추가 배합물질이 탐지되지 않았습니다.</span>';
      return;
    }
    target.innerHTML = top.map(function (x) {
      var label = materialDisplayLabel(x.material || { standardName: x.materialId });
      var facet = x.material ? additiveFacetLabel(materialPrimaryAdditiveFacet(x.material)) : "추가 물질";
      return '<span class="chip">' + esc(label) + " · " + esc(facet) + " (" + esc(String(x.count)) + ")</span>";
    }).join("");
  }
  function materialCandidatesForGoal(goalKey) {
    var def = materialGoalDefByKey(goalKey);
    if (!def) return [];
    var profile = materialGoalScoreProfile(goalKey);
    var out = M.map(function (m) {
      var bd = materialGoalScoreBreakdown(m, def, profile);
      if (bd.total <= 0) return null;
      var evidence = bd.evidence || materialEvidenceSummary(m.materialId);
      var goldDirectMin = Math.max(Number(profile.topDirectMin || 10) + 2, 12);
      var goldScoreMin = Math.max(Number(profile.topScoreMin || 70) + 10, 86);
      var silverDirectMin = Math.max(Number(profile.topDirectMin || 10) - 2, 8);
      var silverScoreMin = Math.max(Number(profile.topScoreMin || 70) - 8, 62);
      var tier = "bronze";
      if (bd.oppositeHits.length > 0) {
        tier = "bronze";
      } else if (bd.directScore >= goldDirectMin && bd.total >= goldScoreMin && (evidence.success || 0) >= 1) {
        tier = "gold";
      } else if (bd.directScore >= silverDirectMin && bd.total >= silverScoreMin) {
        tier = "silver";
      }
      var difficulty = materialExperimentDifficulty(m, bd.cautionLine, "중립", materialFormulationRangeText(m));
      var reason = bd.reasonLine + " | " + materialRoleSnippet(m);
      var addFacet = materialPrimaryAdditiveFacet(m) || materialFacetKeyForMaterial(m);
      if (addFacet) reason += " | " + additiveFacetLabel(addFacet);
      return {
        material: m,
        score: bd.total,
        recommendationTier: tier,
        bucket: tier === "gold" ? "top" : "extended",
        strengthLabel: recommendationTierLabel(tier),
        reasonLine: bd.reasonLine,
        cautionLine: bd.cautionLine,
        evidenceCount: evidence.success || 0,
        evidenceSuccess: evidence.success || 0,
        evidenceUsage: evidence.usage || 0,
        reviewPoint: materialReviewPointText(m),
        difficulty: difficulty,
        breakdown: bd,
        reason: reason,
      };
    }).filter(Boolean).sort(function (a, b) {
      var ab = a.breakdown;
      var bb = b.breakdown;
      var tr = recommendationTierRank(b.recommendationTier) - recommendationTierRank(a.recommendationTier);
      if (tr !== 0) return tr;
      if (bb.directScore !== ab.directScore) return bb.directScore - ab.directScore;
      if (bb.roleScore !== ab.roleScore) return bb.roleScore - ab.roleScore;
      if (bb.riskPenalty !== ab.riskPenalty) return bb.riskPenalty - ab.riskPenalty;
      if (bb.evidence.success !== ab.evidence.success) return bb.evidence.success - ab.evidence.success;
      if (bb.oppositePenalty !== ab.oppositePenalty) return bb.oppositePenalty - ab.oppositePenalty;
      if (b.score !== a.score) return b.score - a.score;
      return materialDisplayLabel(a.material).localeCompare(materialDisplayLabel(b.material));
    });
    var gold = out.filter(function (x) { return x.recommendationTier === "gold"; }).slice(0, 5);
    var goldMap = {};
    gold.forEach(function (x) { goldMap[x.material.materialId] = true; });
    var silver = out.filter(function (x) {
      return x.recommendationTier === "silver" && !goldMap[x.material.materialId];
    }).slice(0, 15);
    var used = {};
    gold.concat(silver).forEach(function (x) { used[x.material.materialId] = true; });
    var bronze = out.filter(function (x) { return !used[x.material.materialId]; });
    gold.forEach(function (x) { x.recommendationTier = "gold"; x.bucket = "top"; });
    silver.forEach(function (x) { x.recommendationTier = "silver"; x.bucket = "extended"; });
    bronze.forEach(function (x) { x.recommendationTier = "bronze"; x.bucket = "extended"; });
    return gold.concat(silver).concat(bronze).slice(0, 80);
  }
  function renderMaterialGoalOptions(selectEl, selectedKey) {
    if (!selectEl) return;
    var defs = materialGoalDefs();
    var html = ['<option value="">목표 물성을 선택하세요</option>'];
    defs.forEach(function (d) {
      html.push('<option value="' + esc(d.key) + '"' + (d.key === selectedKey ? " selected" : "") + '>' + esc(d.label) + "</option>");
    });
    selectEl.innerHTML = html.join("");
  }
  function recipeOutcomeBucket(r) {
    var t = [r.outcome || "", r.outcomeReason || ""].join(" ").toLowerCase();
    if (any(t, ["성공", "success", "pass", "합격", "ok", "양호"])) return "success";
    if (any(t, ["보완", "개선", "pending", "partial"])) return "pending";
    if (any(t, ["실패", "fail", "불량", "crack", "delamination"])) return "failure";
    return "unknown";
  }
  function recipeOutcomeRank(r) {
    var bucket = recipeOutcomeBucket(r);
    if (bucket === "success") return 4;
    if (bucket === "pending") return 3;
    if (bucket === "unknown") return 2;
    return 1;
  }
  function recipeOutcomeLabel(r) {
    var bucket = recipeOutcomeBucket(r);
    if (bucket === "success") return "성공";
    if (bucket === "pending") return "보완";
    if (bucket === "failure") return "실패";
    return "미분류";
  }
  function recipeGoalFitScoreByMaterialGoal(r, goalDef) {
    if (!goalDef) return 0;
    var text = [r.targetProperty || "", r.application || "", r.outcomeReason || "", r.title || ""].join(" ").toLowerCase();
    var score = 0;
    if ((r.targetProperty || "").toLowerCase().indexOf(String(goalDef.label || "").toLowerCase()) >= 0) score += 6;
    (goalDef.keywords || []).forEach(function (kw) {
      if (!kw) return;
      if (text.indexOf(String(kw).toLowerCase()) >= 0) score += 2;
    });
    return Math.min(16, score);
  }
  function recipeMaterialContributionScore(r, materialId, materialObj) {
    if (!materialId) return 0;
    var score = 0;
    var hits = (r.materialHits || []).filter(function (h) { return h.materialId === materialId; });
    if (hits.length) score += 6;
    var primary = recipePrimaryAdditive(r, null);
    if (primary && primary.materialId === materialId) score += 4;
    var tokenPool = [];
    if (materialObj) {
      tokenPool.push(materialDisplayLabel(materialObj).toLowerCase());
      csv(materialObj.aliases || "").forEach(function (x) { tokenPool.push(String(x || "").toLowerCase()); });
      csv(materialObj.standardNameVariants || "").forEach(function (x) { tokenPool.push(String(x || "").toLowerCase()); });
    }
    var keyText = String(r.keyIngredientsRaw || "").toLowerCase();
    var allText = String(r.ingredientsRaw || "").toLowerCase();
    tokenPool.forEach(function (tk) {
      if (!tk) return;
      if (keyText.indexOf(tk) >= 0) score += 2;
      else if (allText.indexOf(tk) >= 0) score += 1;
    });
    return Math.min(14, score);
  }
  function scoreMaterialShortlistRow(r, materialId, goalDef, materialObj) {
    var successRank = recipeOutcomeRank(r);
    var reproRank = reproPriority(r);
    var goalFitScore = recipeGoalFitScoreByMaterialGoal(r, goalDef);
    var contributionScore = recipeMaterialContributionScore(r, materialId, materialObj);
    var infoScore = infoCompletenessScore(r);
    return {
      successRank: successRank,
      reproRank: reproRank,
      goalFitScore: goalFitScore,
      contributionScore: contributionScore,
      infoScore: infoScore,
      outcomeLabel: recipeOutcomeLabel(r),
    };
  }
  function materialRecipeShortlist(materialId, goalKey, limit) {
    if (!materialId) return [];
    var rows = recipesByMaterial(materialId);
    if (!rows.length) return [];
    var goalDef = goalKey ? materialGoalDefByKey(goalKey) : null;
    var materialObj = MM[materialId] || null;
    var scored = rows.map(function (r) {
      return { row: r, score: scoreMaterialShortlistRow(r, materialId, goalDef, materialObj) };
    });
    scored.sort(function (a, b) {
      if (b.score.successRank !== a.score.successRank) return b.score.successRank - a.score.successRank;
      if (b.score.reproRank !== a.score.reproRank) return b.score.reproRank - a.score.reproRank;
      if (b.score.goalFitScore !== a.score.goalFitScore) return b.score.goalFitScore - a.score.goalFitScore;
      if (b.score.contributionScore !== a.score.contributionScore) return b.score.contributionScore - a.score.contributionScore;
      if (b.score.infoScore !== a.score.infoScore) return b.score.infoScore - a.score.infoScore;
      return a.row.code.localeCompare(b.row.code);
    });
    var maxRows = limit || 5;
    return scored.slice(0, maxRows);
  }
  function materialRecipeEvidence(materialId, goalKey) {
    var rows = recipesByMaterial(materialId);
    var success = rows.filter(function (r) { return recipeOutcomeBucket(r) === "success"; }).length;
    return {
      relatedCount: rows.length,
      successCount: success,
      top5: materialRecipeShortlist(materialId, goalKey, 5),
    };
  }
  function shortlistGoalFitLabel(score, goalLabel) {
    var g = String(goalLabel || "목표 물성");
    if (score >= 14) return g + " 높음";
    if (score >= 8) return g + " 보통";
    return g + " 확인필요";
  }
  function shortlistContributionLabel(score, materialLabel) {
    var m = String(materialLabel || "선택 물질");
    if (score >= 10) return m + " 기여 높음";
    if (score >= 6) return m + " 기여 보통";
    return m + " 기여 점검";
  }
  function shortlistReproLabel(row) {
    if (!row) return "재현B";
    return row.tier === "A" ? "재현A" : "재현B";
  }
  function shortlistEvidenceChips(entry, materialLabel, goalLabel) {
    if (!entry || !entry.row) return [];
    var row = entry.row;
    var score = entry.score || {};
    var outcome = String(score.outcomeLabel || recipeOutcomeLabel(row) || "미분류");
    return [
      outcome,
      shortlistReproLabel(row),
      shortlistGoalFitLabel(Number(score.goalFitScore || 0), goalLabel || row.targetProperty || "목표 물성"),
      shortlistContributionLabel(Number(score.contributionScore || 0), materialLabel || ""),
    ];
  }
  function shortlistEvidenceLine(entry, materialLabel, goalLabel) {
    return shortlistEvidenceChips(entry, materialLabel, goalLabel).join(" / ");
  }
  function shortlistEntryMeta(entry, rank, materialLabel, goalLabel) {
    if (!entry || !entry.row) return null;
    var chips = shortlistEvidenceChips(entry, materialLabel, goalLabel);
    return {
      code: entry.row.code,
      title: entry.row.title || "",
      rank: Number(rank || 0),
      chips: chips,
      line: chips.join(" / "),
      outcome: chips[0] || "",
      repro: chips[1] || "",
      goalFit: chips[2] || "",
      contribution: chips[3] || "",
    };
  }
  function shortlistSparseHint(relatedCount, successCount) {
    if (relatedCount <= 1) {
      return "근거가 적어 확장 탐색 권장 | Silver 후보까지 함께 검토 | 비슷한 역할 물질 비교";
    }
    if (successCount < 1) {
      return "성공 근거가 부족해 보수 실험 권장 | Silver 후보 병행 검토";
    }
    if (relatedCount < 3) {
      return "관련 레시피가 적어 단계적 확장 탐색을 권장합니다.";
    }
    return "";
  }
  function shortlistContextG() {
    var raw = jget(K.shortlistCtx, null);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    return raw;
  }
  function shortlistContextS(payload) {
    if (!payload) {
      localStorage.removeItem(K.shortlistCtx);
      return;
    }
    jset(K.shortlistCtx, payload);
  }
  function defaultMaterialResultLink(materialId, goalKey) {
    var q = new URLSearchParams();
    q.set("axis", "material");
    q.set("mode", "OR");
    q.set("materialIds", materialId);
    if (goalKey) q.set("materialGoal", goalKey);
    return "./results.html?" + q.toString();
  }
  function renderMaterialRecommendList(target, list, selectedIds, inputName, opts) {
    if (!target) return;
    var options = opts || {};
    var goalKey = norm(options.goalKey || "");
    var goalDef = materialGoalDefByKey(goalKey);
    var goalLabel = goalDef ? goalDef.label : "목표 물성";
    if (!list.length) {
      target.innerHTML = '<div class="empty-row">선택한 물성에 맞는 추천 원료가 없습니다.</div>';
      target.setAttribute("data-gold-count", "0");
      target.setAttribute("data-silver-count", "0");
      target.setAttribute("data-bronze-count", "0");
      return { goldRows: [], silverRows: [], bronzeRows: [], goldQuick: {}, validation: { countMismatch: false, evidenceMismatchCount: 0 } };
    }
    var selectedMap = {};
    (selectedIds || []).forEach(function (id) { selectedMap[id] = true; });
    var limited = list.slice(0, 80);
    var goldRows = limited.filter(function (x) { return x.recommendationTier === "gold"; }).slice(0, 5);
    var silverRows = limited.filter(function (x) { return x.recommendationTier === "silver"; }).slice(0, 15);
    var used = {};
    goldRows.concat(silverRows).forEach(function (x) { used[x.material.materialId] = true; });
    var bronzeRows = limited.filter(function (x) { return !used[x.material.materialId]; });
    var silverGroups = materialCategoryGroups(silverRows);
    var bronzeGroups = materialCategoryGroups(bronzeRows);
    var goldQuick = {};
    var evidenceMismatchCount = 0;
    var sidebarCompact = options.layout === "results-sidebar";

    function materialResultLinkByContext(materialId) {
      if (typeof options.resultHrefForMaterial === "function") {
        return options.resultHrefForMaterial(materialId);
      }
      return defaultMaterialResultLink(materialId, goalKey);
    }
    function detailHrefForShortlist(materialId, code, rank) {
      if (typeof options.detailHrefForShortlist === "function") {
        return options.detailHrefForShortlist(materialId, code, rank);
      }
      return "./detail.html?code=" + encodeURIComponent(code);
    }
    function materialEvidenceCounts(row) {
      var usage = Number(row.evidenceUsage || 0);
      var success = Number(row.evidenceSuccess || 0);
      if (usage > 0 || success > 0) return { usage: usage, success: success };
      var m = row && row.material ? row.material : null;
      if (!m || !m.materialId) return { usage: 0, success: 0 };
      var ev = materialRecipeEvidence(m.materialId, goalKey);
      return { usage: Number(ev.relatedCount || 0), success: Number(ev.successCount || 0) };
    }
    function compactSidebarRow(x, tierKey) {
      var m = x.material;
      var checked = selectedMap[m.materialId] ? " checked" : "";
      var counts = materialEvidenceCounts(x);
      return '<label class="results-material-row" data-sidebar-material-row data-material-tier="' + esc(tierKey) + '" data-material-id="' + esc(m.materialId) + '">'
        + '<input type="checkbox" name="' + esc(inputName) + '" value="' + esc(m.materialId) + '"' + checked + '>'
        + '<span class="results-material-main"><strong>' + esc(materialDisplayLabel(m)) + '</strong><em class="tier-chip" data-sidebar-tier>' + esc(x.strengthLabel || recommendationTierLabel(tierKey)) + "</em></span>"
        + '<span class="results-material-counts"><span class="chip" data-sidebar-related>관련 ' + esc(String(counts.usage)) + '</span><span class="chip" data-sidebar-success>성공 ' + esc(String(counts.success)) + "</span></span>"
        + "</label>";
    }
    if (sidebarCompact) {
      var maxGold = Math.max(3, Number(options.goldLimit || 5));
      var maxSilver = Math.max(5, Number(options.silverLimit || 15));
      var maxBronze = Math.max(5, Number(options.bronzeLimit || 24));
      var compactGold = goldRows.slice(0, maxGold);
      var compactSilver = silverRows.slice(0, maxSilver);
      var compactBronze = bronzeRows.slice(0, maxBronze);
      function compactTierSection(title, tierKey, rows, openByDefault, emptyText) {
        var rowHtml = rows.length
          ? rows.map(function (x) { return compactSidebarRow(x, tierKey); }).join("")
          : '<div class="empty-row">' + esc(emptyText || "후보가 없습니다.") + "</div>";
        return '<details class="fold-section results-tier-accordion results-tier-' + esc(tierKey) + '"' + (openByDefault ? " open" : "") + '>'
          + '<summary><span>' + esc(title) + '</span><strong>' + esc(String(rows.length)) + '개</strong></summary>'
          + '<div class="results-tier-body">' + rowHtml + "</div>"
          + "</details>";
      }
      target.innerHTML = '<section class="results-material-compact" data-results-sidebar-compact>'
        + compactTierSection("Gold · 바로 검토 후보", "gold", compactGold, true, "Gold 후보가 없습니다.")
        + compactTierSection("Silver · 대체/보조", "silver", compactSilver, false, "Silver 후보가 없습니다.")
        + compactTierSection("Bronze · 확장 탐색", "bronze", compactBronze, false, "Bronze 후보가 없습니다.")
        + "</section>";
      target.setAttribute("data-gold-count", String(compactGold.length));
      target.setAttribute("data-silver-count", String(compactSilver.length));
      target.setAttribute("data-bronze-count", String(compactBronze.length));
      return {
        goldRows: compactGold,
        silverRows: compactSilver,
        bronzeRows: compactBronze,
        goldQuick: goldQuick,
        validation: {
          countMismatch: false,
          evidenceMismatchCount: 0,
        },
      };
    }

    function optionRowCompact(x, tierKey) {
      var m = x.material;
      var checked = selectedMap[m.materialId] ? " checked" : "";
      return '<label class="option-row material-option material-compact-option" data-material-tier="' + esc(tierKey || "bronze") + '"><input type="checkbox" name="' + esc(inputName) + '" value="' + esc(m.materialId) + '"' + checked + '><span><strong>' + esc(materialDisplayLabel(m)) + ' <em class="tier-chip">' + esc(x.strengthLabel || recommendationTierLabel(x.recommendationTier || "bronze")) + '</em></strong><small class="material-role reason-two-line">추천 이유: ' + esc(x.reasonLine || materialRoleSnippet(m)) + '</small><small class="material-role">성공 근거: ' + esc(String(x.evidenceSuccess || 0)) + '건 / 전체 ' + esc(String(x.evidenceUsage || 0)) + '건</small></span></label>';
    }
    function goldCard(x) {
      var m = x.material;
      var checked = selectedMap[m.materialId] ? " checked" : "";
      var evidence = materialRecipeEvidence(m.materialId, goalKey);
      var top3 = evidence.top5.slice(0, 3);
      var topCodes = top3.map(function (row) { return row.row.code; });
      var baseRecipe = top3.length ? top3[0].row : null;
      var similarRows = baseRecipe
        ? similarRecipesForRecipe(baseRecipe, 5).filter(function (entry) {
          return entry && entry.recipe && entry.recipe.code !== baseRecipe.code;
        }).slice(0, 5)
        : [];
      var expectedUsage = Number(x.evidenceUsage || 0);
      var expectedSuccess = Number(x.evidenceSuccess || 0);
      if (expectedUsage !== evidence.relatedCount || expectedSuccess !== evidence.successCount) {
        evidenceMismatchCount += 1;
      }
      var previewHtml = top3.length
        ? top3.map(function (entry, idx) {
          var r = entry.row;
          var stateLine = (entry.score && entry.score.outcomeLabel ? entry.score.outcomeLabel : "미분류") + " / " + (r.tier === "A" ? "재현A" : "재현B");
          return '<a class="gold-top3-row" href="' + esc(detailHrefForShortlist(m.materialId, r.code, idx + 1)) + '"><span class="gold-top-rank">Top ' + esc(String(idx + 1)) + '</span><strong class="gold-top-code">' + esc(r.code) + '</strong><small class="gold-top-state">' + esc(stateLine) + "</small></a>";
        }).join("")
        : '<div class="empty-row">바로 볼 Top 3가 없습니다.</div>';
      var correctedUsage = evidence.relatedCount;
      var correctedSuccess = evidence.successCount;
      var correctionNote = (expectedUsage !== correctedUsage || expectedSuccess !== correctedSuccess)
        ? '<small class="material-role">근거 수치 자동 보정 적용</small>'
        : "";
      var similarPanel = '<div class="similar-recipes-panel"><p class="inline-note"><strong>Similar Recipes</strong>'
        + (baseRecipe ? ('<span class="muted-inline">기준 ' + esc(baseRecipe.code) + "</span>") : "")
        + "</p><div class='similar-recipes-list'>"
        + (similarRows.length
          ? similarRows.map(function (entry) {
            var row = entry.recipe;
            return '<a class="similar-recipe-row" href="' + esc(detailHrefForShortlist(m.materialId, row.code, 0)) + '"><div class="similar-recipe-text"><strong>' + esc(row.code) + "</strong><span>" + esc(row.title || "-") + '</span></div><em class="similarity-score">' + esc(similarityScoreText(entry.score)) + "</em></a>";
          }).join("")
          : '<div class="empty-row">유사 레시피가 없습니다.</div>')
        + "</div></div>";
      goldQuick[m.materialId] = {
        item: x,
        evidence: evidence,
        top3Codes: topCodes,
        resultsHref: materialResultLinkByContext(m.materialId),
      };
      return '<article class="material-gold-card" data-gold-card data-material-tier="gold" data-material-id="' + esc(m.materialId) + '" data-related-count="' + esc(String(correctedUsage)) + '" data-success-count="' + esc(String(correctedSuccess)) + '" data-top3-codes="' + esc(topCodes.join("|")) + '"><header class="material-group-head"><h4>' + esc(materialDisplayLabel(m)) + '</h4><span>' + esc(x.strengthLabel || "Gold") + '</span></header><section class="gold-card-reason"><p class="inline-note"><strong>추천 이유</strong></p><p class="material-reason reason-two-line">' + esc(x.reasonLine || materialRoleSnippet(m)) + '</p></section><label class="option-row material-option gold-select-row"><input type="checkbox" name="' + esc(inputName) + '" value="' + esc(m.materialId) + '"' + checked + '><span><small class="material-role">후보 선택</small></span></label><div class="gold-quick-grid"><article class="gold-quick-metric"><strong>' + esc(String(correctedUsage)) + '</strong><span>관련 레시피 수</span></article><article class="gold-quick-metric"><strong>' + esc(String(correctedSuccess)) + '</strong><span>성공 레시피 수</span></article></div><div class="gold-top3-preview"><p class="inline-note"><strong>Top3 미리보기</strong></p><div class="gold-top3-list">' + previewHtml + '</div></div>' + similarPanel + correctionNote + '<div class="card-actions compact-actions gold-card-actions"><button type="button" class="ghost-btn" data-gold-shortlist-btn="' + esc(m.materialId) + '">Top5 보기</button><a class="ghost-btn" href="' + esc(materialResultLinkByContext(m.materialId)) + '">전체 보기</a></div></article>';
    }

    function tierPreviewLine(rows, emptyText) {
      if (!rows.length) {
        return '<p class="tier-row-preview">' + esc(emptyText || "미리보기 없음") + "</p>";
      }
      var preview = rows.slice(0, 3).map(function (row) { return materialDisplayLabel(row.material); }).join(" / ");
      return '<p class="tier-row-preview">미리보기: ' + esc(preview) + "</p>";
    }

    var goldHtml = goldRows.length
      ? goldRows.map(goldCard).join("")
      : '<div class="empty-row">Gold 후보가 없습니다.</div>';
    var silverPreview = tierPreviewLine(silverRows, "Silver 후보가 없습니다.");
    var bronzePreview = tierPreviewLine(bronzeRows, "Bronze 후보가 없습니다.");
    var silverHtml = silverRows.length
      ? '<section class="tier-row tier-row-silver"><header class="tier-row-head"><h4>대체/보조 후보</h4><span>' + esc(String(silverRows.length)) + '개</span></header>' + silverPreview + '<details class="fold-section material-expand-block"><summary>Silver 후보 펼치기</summary><div class="material-compact-explorer">'
      + silverGroups.map(function (g) {
        var rows = g.items.map(function (row) { return optionRowCompact(row, "silver"); }).join("");
        return '<article class="material-compact-group"><header class="material-group-head"><h4>' + esc(g.label) + '</h4><span>' + esc(String(g.items.length)) + '개</span></header><div class="material-compact-list">' + rows + "</div></article>";
      }).join("")
      + "</div></details></section>"
      : '<section class="tier-row tier-row-silver"><header class="tier-row-head"><h4>대체/보조 후보</h4><span>0개</span></header>' + silverPreview + '<details class="fold-section material-expand-block"><summary>Silver 후보 펼치기</summary><div class="empty-row">Silver 후보가 없습니다.</div></details></section>';
    var bronzeHtml = bronzeRows.length
      ? '<section class="tier-row tier-row-bronze"><header class="tier-row-head"><h4>확장 탐색 후보</h4><span>' + esc(String(bronzeRows.length)) + '개</span></header>' + bronzePreview + '<details class="fold-section material-expand-block"><summary>Bronze 후보 펼치기</summary><div class="material-compact-explorer">'
      + bronzeGroups.map(function (g) {
        var rows = g.items.map(function (row) { return optionRowCompact(row, "bronze"); }).join("");
        return '<article class="material-compact-group"><header class="material-group-head"><h4>' + esc(g.label) + '</h4><span>' + esc(String(g.items.length)) + '개</span></header><div class="material-compact-list">' + rows + "</div></article>";
      }).join("")
      + "</div></details></section>"
      : '<section class="tier-row tier-row-bronze"><header class="tier-row-head"><h4>확장 탐색 후보</h4><span>0개</span></header>' + bronzePreview + '<details class="fold-section material-expand-block"><summary>Bronze 후보 펼치기</summary><div class="empty-row">Bronze 후보가 없습니다.</div></details></section>';
    target.innerHTML = '<section class="tier-row tier-row-gold"><article class="material-priority-block"><header class="material-group-head"><h4>바로 검토할 최우선 후보 (Gold) ' + esc(String(goldRows.length)) + '개</h4><span>메인</span></header><div class="gold-priority-grid">' + goldHtml + "</div></article></section>" + silverHtml + bronzeHtml;
    target.setAttribute("data-gold-count", String(goldRows.length));
    target.setAttribute("data-silver-count", String(silverRows.length));
    target.setAttribute("data-bronze-count", String(bronzeRows.length));
    var domGold = target.querySelectorAll("[data-gold-card]").length;
    var domSilver = target.querySelectorAll('[data-material-tier="silver"]').length;
    var domBronze = target.querySelectorAll('[data-material-tier="bronze"]').length;
    var countMismatch = domGold !== goldRows.length || domSilver !== silverRows.length || domBronze !== bronzeRows.length;
    if (countMismatch) {
      target.setAttribute("data-gold-count", String(domGold));
      target.setAttribute("data-silver-count", String(domSilver));
      target.setAttribute("data-bronze-count", String(domBronze));
      var detailsNodes = target.querySelectorAll(".material-expand-block summary");
      var silverSummary = detailsNodes[0];
      if (silverSummary) silverSummary.textContent = "Silver 후보 펼치기";
      var bronzeSummary = detailsNodes[1];
      if (bronzeSummary) bronzeSummary.textContent = "Bronze 후보 펼치기";
    }
    return {
      goldRows: goldRows,
      silverRows: silverRows,
      bronzeRows: bronzeRows,
      goldQuick: goldQuick,
      validation: {
        countMismatch: countMismatch,
        evidenceMismatchCount: evidenceMismatchCount,
      },
    };
  }
  function renderMaterialSelectedPreview(target, selectedIds, sourceList) {
    if (!target) return;
    if (!selectedIds.length) {
      target.innerHTML = '<span class="inactive-caption">선택된 원료가 없습니다.</span>';
      return;
    }
    var map = {};
    (sourceList || []).forEach(function (x) { map[x.material.materialId] = x.material; });
    target.innerHTML = selectedIds.slice(0, 8).map(function (id) {
      var m = map[id] || M.find(function (row) { return row.materialId === id; });
      var label = m ? materialDisplayLabel(m) : id;
      return '<span class="chip">' + esc(label) + "</span>";
    }).join("");
  }
  function selectedMaterialsFrom(root, name) {
    return Array.from(root.querySelectorAll('input[name="' + name + '"]:checked')).map(function (x) { return x.value; });
  }

  function search() {
    var rt = document.querySelector("[data-search-root]");
    if (!rt) return;
    axis(rt.querySelector("[data-axis-cards]"));
    var ip = rt.querySelector("[data-search-include-partial]");
    if (ip) ip.checked = false;
    var prod = Array.from(new Set(A.map(function (r) { return r.targetProduct; }).filter(Boolean))).sort();
    var prop = Array.from(new Set(A.map(function (r) { return r.targetProperty; }).filter(Boolean))).sort();
    mk(rt.querySelector("[data-search-target-product]"), prod.slice(0, 120), "targetProduct");
    mk(rt.querySelector("[data-search-target-property]"), prop.slice(0, 120), "targetProperty");

    var materialGoalSelect = rt.querySelector("[data-search-material-goal]");
    var materialRecommend = rt.querySelector("[data-search-material-recommend]");
    var materialPreview = rt.querySelector("[data-search-material-preview]");
    var goldShortlistPanel = rt.querySelector("[data-search-gold-shortlist]");
    var additiveBox = rt.querySelector("[data-search-additive-engine]");
    var selectedMaterialIds = [];
    var currentMaterialCandidates = [];
    var currentGoldQuickMap = {};
    var currentRecommendValidation = { countMismatch: false, evidenceMismatchCount: 0 };
    var selectedGoldMaterialId = "";
    renderMaterialGoalOptions(materialGoalSelect, "");
    function materialResultsLinkForSearch(materialId) {
      var goal = materialGoalSelect ? materialGoalSelect.value : "";
      var quick = currentGoldQuickMap[materialId] || null;
      var materialRow = quick && quick.item && quick.item.material ? quick.item.material : (MM[materialId] || null);
      var materialLabel = materialRow ? materialDisplayLabel(materialRow) : materialId;
      var top5 = quick && quick.evidence && quick.evidence.top5
        ? quick.evidence.top5.slice(0, 5)
        : materialRecipeShortlist(materialId, goal, 5);
      var top3Codes = top5.slice(0, 3).map(function (x) { return x.row.code; });
      var top5Codes = top5.slice(0, 5).map(function (x) { return x.row.code; });
      var q = new URLSearchParams();
      q.set("axis", "material");
      q.set("mode", "OR");
      q.set("materialIds", materialId);
      q.set("includePartial", "1");
      if (goal) q.set("materialGoal", goal);
      q.set("fromShortlist", "1");
      q.set("shortlistSource", "search");
      q.set("shortlistTier", "gold");
      q.set("shortlistMaterialId", materialId);
      q.set("shortlistMaterial", materialLabel || materialId);
      if (goal) q.set("shortlistGoalKey", goal);
      if (top3Codes.length) q.set("shortlistTop3", top3Codes.join("|"));
      if (top5Codes.length) q.set("shortlistTop5", top5Codes.join("|"));
      return "./results.html?" + q.toString();
    }
    function shortlistScoreLine(score) {
      return "성공 " + score.successRank + " > 재현 " + score.reproRank + " > 목표적합 " + score.goalFitScore + " > 기여도 " + score.contributionScore + " > 정보충실 " + score.infoScore;
    }
    function renderGoldShortlistPanel(materialId) {
      if (!goldShortlistPanel) return;
      var keys = Object.keys(currentGoldQuickMap || {});
      if (!keys.length) {
        goldShortlistPanel.innerHTML = '<div class="empty-row">Gold 물질을 클릭하면 관련 레시피 Top 3~5가 바로 표시됩니다.</div>';
        goldShortlistPanel.setAttribute("data-shortlist-material-id", "");
        goldShortlistPanel.setAttribute("data-shortlist-top3-codes", "");
        return;
      }
      var activeId = materialId && currentGoldQuickMap[materialId] ? materialId : keys[0];
      selectedGoldMaterialId = activeId;
      var quick = currentGoldQuickMap[activeId];
      if (!quick) {
        goldShortlistPanel.innerHTML = '<div class="empty-row">선택한 Gold 물질의 레시피를 불러오지 못했습니다.</div>';
        return;
      }
      var item = quick.item;
      var materialLabel = item && item.material ? materialDisplayLabel(item.material) : activeId;
      var relatedCount = Number((quick.evidence && quick.evidence.relatedCount) || 0);
      var successCount = Number((quick.evidence && quick.evidence.successCount) || 0);
      var top5 = (quick.evidence && quick.evidence.top5) ? quick.evidence.top5.slice(0, 5) : [];
      var top3Codes = top5.slice(0, 3).map(function (x) { return x.row.code; });
      var goalDef = materialGoalSelect ? materialGoalDefByKey(materialGoalSelect.value || "") : null;
      var goalLabel = goalDef ? goalDef.label : "미지정";
      var goalKey = materialGoalSelect ? (materialGoalSelect.value || "") : "";
      function detailLink(code, rank) {
        var q = new URLSearchParams();
        q.set("code", code);
        q.set("fromShortlist", "1");
        q.set("shortlistSource", "search");
        q.set("shortlistTier", "gold");
        q.set("shortlistMaterialId", activeId);
        q.set("shortlistMaterial", materialLabel || activeId);
        if (goalKey) q.set("shortlistGoalKey", goalKey);
        if (rank) q.set("shortlistRank", String(rank));
        if (top3Codes.length) q.set("shortlistTop3", top3Codes.join("|"));
        if (top5.length) q.set("shortlistTop5", top5.map(function (x) { return x.row.code; }).join("|"));
        return "./detail.html?" + q.toString();
      }
      var verifyText = "검증 상태: "
        + (currentRecommendValidation.countMismatch ? "Gold/Silver/Bronze 노출 수 보정 적용" : "Gold/Silver/Bronze 노출 수 일치")
        + " | "
        + (currentRecommendValidation.evidenceMismatchCount > 0 ? ("근거 집계 보정 " + currentRecommendValidation.evidenceMismatchCount + "건 적용") : "근거 집계 일치");
      var sparseHint = shortlistSparseHint(relatedCount, successCount);
      var rowsHtml = top5.length
        ? top5.map(function (entry, idx) {
          var r = entry.row;
          var chips = shortlistEvidenceLine(entry, materialLabel, goalLabel);
          return '<a class="list-link shortlist-link" data-shortlist-row data-recipe-code="' + esc(r.code) + '" href="' + esc(detailLink(r.code, idx + 1)) + '"><strong>Top ' + esc(String(idx + 1)) + " · " + esc(r.code) + '</strong><span>' + esc(r.title) + '</span><span class="additive-card-meta shortlist-chip-line">' + esc(chips) + "</span></a>";
        }).join("")
        : '<div class="empty-row">관련 레시피가 없습니다.</div>';
      var baseTopRecipe = top5.length ? top5[0].row : null;
      var similarRows = baseTopRecipe
        ? similarRecipesForRecipe(baseTopRecipe, 5).filter(function (entry) {
          return entry && entry.recipe && entry.recipe.code !== baseTopRecipe.code;
        }).slice(0, 5)
        : [];
      var similarHtml = "<div class='similar-recipes-panel'><p class='inline-note'><strong>Similar Recipes</strong>"
        + (baseTopRecipe ? ("<span class='muted-inline'>기준 " + esc(baseTopRecipe.code) + "</span>") : "")
        + "</p><div class='similar-recipes-list'>"
        + (similarRows.length
          ? similarRows.map(function (entry) {
            var row = entry.recipe;
            return "<a class='similar-recipe-row' href='" + esc(detailLink(row.code, 0)) + "'><strong>" + esc(row.code) + "</strong><span>" + esc(row.title || "-") + "</span><em class='similarity-score'>" + esc(similarityScoreText(entry.score)) + "</em></a>";
          }).join("")
          : "<div class='empty-row'>유사 레시피가 없습니다.</div>")
        + "</div></div>";
      goldShortlistPanel.innerHTML = '<article class="gold-shortlist-card"><header class="material-group-head"><h4>' + esc(materialLabel) + ' | 바로 볼 레시피 숏리스트</h4><span>Top ' + esc(String(top5.length)) + '</span></header><p class="inline-note">목표 물성: ' + esc(goalLabel) + '</p><div class="gold-quick-grid"><article class="gold-quick-metric"><strong>' + esc(String(relatedCount)) + '</strong><span>관련 레시피 수</span></article><article class="gold-quick-metric"><strong>' + esc(String(successCount)) + '</strong><span>성공 레시피 수</span></article><article class="gold-quick-metric"><strong>' + esc(top3Codes.join(", ") || "-") + '</strong><span>Top 3 코드</span></article></div><p class="inline-note">' + esc(verifyText) + '</p><p class="inline-note">정렬 기준: 성공 여부 > 재현 가능(A/B) > 목표 물성 적합도 > Gold 물질 기여도 > 정보 충실도</p>' + (sparseHint ? ('<div class="warning-box"><strong>희소 근거 안내</strong><p>' + esc(sparseHint) + '</p></div>') : '') + '<div class="link-list">' + rowsHtml + "</div>" + similarHtml + '<div class="card-actions compact-actions"><a class="ghost-btn" href="' + esc(quick.resultsHref || materialResultsLinkForSearch(activeId)) + '">전체 레시피 보기</a></div></article>';
      goldShortlistPanel.setAttribute("data-shortlist-material-id", activeId);
      goldShortlistPanel.setAttribute("data-shortlist-top3-codes", top3Codes.join("|"));
      var rankedAll = materialRecipeShortlist(activeId, goalKey, 24);
      shortlistContextS({
        ts: Date.now(),
        source: "search",
        materialId: activeId,
        materialLabel: materialLabel || activeId,
        tier: "gold",
        goalKey: goalKey,
        goalLabel: goalLabel,
        relatedCount: relatedCount,
        successCount: successCount,
        top3Codes: top3Codes,
        top5Codes: top5.map(function (x) { return x.row.code; }),
        entries: rankedAll.map(function (entry, idx) { return shortlistEntryMeta(entry, idx + 1, materialLabel, goalLabel); }).filter(Boolean),
        sparseHint: sparseHint,
      });
      if (materialRecommend) {
        materialRecommend.querySelectorAll("[data-gold-card]").forEach(function (card) {
          card.classList.toggle("is-active", card.getAttribute("data-material-id") === activeId);
        });
      }
    }
    function renderSearchAdditiveEngine() {
      var s0 = {
        axis: "material",
        mode: "OR",
        keyword: "",
        aiQuery: "",
        targetProduct: [],
        targetProperty: [],
        materialFacet: [],
        materialGoal: materialGoalSelect ? materialGoalSelect.value : "",
        materialIds: selectedMaterialIds.slice(),
      };
      var ctx = materialContext(s0);
      var rows = additiveRecommendations(s0, pool(ip && ip.checked), ctx).slice(0, 6);
      renderAdditiveEngineList(additiveBox, rows);
    }
    function renderMaterialFlowInSearch() {
      var goalKey = materialGoalSelect ? materialGoalSelect.value : "";
      currentMaterialCandidates = materialCandidatesForGoal(goalKey);
      var recommendMeta = renderMaterialRecommendList(materialRecommend, currentMaterialCandidates, selectedMaterialIds, "searchMaterialPick", {
        goalKey: goalKey,
        resultHrefForMaterial: materialResultsLinkForSearch,
        detailHrefForShortlist: function (materialId, code, rank) {
          var q = new URLSearchParams();
          q.set("code", code);
          q.set("fromShortlist", "1");
          q.set("shortlistSource", "search");
          q.set("shortlistTier", "gold");
          q.set("shortlistMaterialId", materialId);
          q.set("shortlistMaterial", materialDisplayLabel(MM[materialId] || { standardName: materialId, aliases: "" }) || materialId);
          if (goalKey) q.set("shortlistGoalKey", goalKey);
          if (rank) q.set("shortlistRank", String(rank));
          return "./detail.html?" + q.toString();
        },
      });
      currentGoldQuickMap = recommendMeta && recommendMeta.goldQuick ? recommendMeta.goldQuick : {};
      currentRecommendValidation = recommendMeta && recommendMeta.validation ? recommendMeta.validation : { countMismatch: false, evidenceMismatchCount: 0 };
      if (!currentGoldQuickMap[selectedGoldMaterialId]) {
        var firstGoldId = Object.keys(currentGoldQuickMap)[0] || "";
        selectedGoldMaterialId = firstGoldId;
      }
      renderGoldShortlistPanel(selectedGoldMaterialId);
      renderMaterialSelectedPreview(materialPreview, selectedMaterialIds, currentMaterialCandidates);
      renderSearchAdditiveEngine();
    }
    if (materialGoalSelect) {
      materialGoalSelect.addEventListener("change", function () {
        selectedMaterialIds = [];
        renderMaterialFlowInSearch();
      });
    }
    if (materialRecommend) {
      materialRecommend.addEventListener("click", function (ev) {
        var openBtn = ev.target.closest("[data-gold-shortlist-btn]");
        var card = ev.target.closest("[data-gold-card]");
        if (!openBtn && !card) return;
        if (ev.target.closest("a") && !openBtn) return;
        if (openBtn) ev.preventDefault();
        var materialId = "";
        if (openBtn) materialId = openBtn.getAttribute("data-gold-shortlist-btn") || "";
        if (!materialId && card) materialId = card.getAttribute("data-material-id") || "";
        if (!materialId) return;
        selectedGoldMaterialId = materialId;
        renderGoldShortlistPanel(selectedGoldMaterialId);
      });
      materialRecommend.addEventListener("change", function () {
        selectedMaterialIds = selectedMaterialsFrom(rt, "searchMaterialPick");
        renderMaterialSelectedPreview(materialPreview, selectedMaterialIds, currentMaterialCandidates);
        renderSearchAdditiveEngine();
      });
    }
    renderMaterialFlowInSearch();

    var modeButtons = Array.from(rt.querySelectorAll("[data-search-mode]"));
    var modePanels = Array.from(rt.querySelectorAll("[data-mode-panel]"));
    function hashToMode() {
      if (location.hash === "#mode-material") return "material";
      if (location.hash === "#mode-ai") return "ai";
      return "material";
    }
    function setMode(mode, updateHash) {
      modeButtons.forEach(function (btn) {
        btn.classList.toggle("is-active", btn.getAttribute("data-search-mode") === mode);
      });
      modePanels.forEach(function (panel) {
        panel.classList.toggle("is-active", panel.getAttribute("data-mode-panel") === mode);
      });
      if (updateHash) {
        history.replaceState({}, "", "#mode-" + mode);
      }
    }
    setMode(hashToMode(), false);
    modeButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        setMode(btn.getAttribute("data-search-mode"), true);
      });
    });

    var aiInput = rt.querySelector("[name='aiQuery']");
    var aiPreview = rt.querySelector("[data-ai-preview-list]");
    var aiConditionList = rt.querySelector("[data-ai-condition-list]");
    function aiScore(r, q) {
      var score = 0;
      if (r.tier === "A") score += 100;
      else score += 40;
      if (!q) return score;
      if (r.st.indexOf(q) >= 0) score += 30;
      if (r.targetProduct.toLowerCase().indexOf(q) >= 0) score += 20;
      if (r.targetProperty.toLowerCase().indexOf(q) >= 0) score += 20;
      if (r.keyIngredientsRaw.toLowerCase().indexOf(q) >= 0) score += 15;
      return score;
    }
    function renderAiPreview() {
      if (!aiPreview || !aiInput) return;
      var q = aiInput.value.trim().toLowerCase();
      var base = pool(ip && ip.checked);
      var candidates = base.filter(function (r) {
        if (!q) return r.tier === "A";
        return r.st.indexOf(q) >= 0;
      }).sort(function (a, b) { return aiScore(b, q) - aiScore(a, q); }).slice(0, 5);
      if (!candidates.length) {
        aiPreview.innerHTML = '<div class="empty-row">조건에 맞는 추천 후보가 없습니다.</div>';
        return;
      }
      aiPreview.innerHTML = candidates.map(function (r) {
        var status = r.tier === "A" ? "A: 재현 가능" : "B: 참고용 / 재현 전 검토 필요";
        return '<a class="list-link" href="./detail.html?code=' + encodeURIComponent(r.code) + '"><strong>' + esc(r.code) + " | " + esc(r.title) + '</strong><span>' + esc(status) + "</span></a>";
      }).join("");
    }
    function renderAiConditions() {
      if (!aiConditionList || !aiInput) return;
      var q = aiInput.value.trim().toLowerCase();
      var chips = ['<span class="chip">재현 가능(A) 우선</span>'];
      chips.push('<span class="chip">' + esc((ip && ip.checked) ? "부분 누락 포함" : "A 대상 중심") + "</span>");
      var matchedGoals = materialGoalDefs().filter(function (d) {
        if (!q) return false;
        if (q.indexOf(String(d.label || "").toLowerCase()) >= 0) return true;
        return d.keywords.some(function (kw) {
          return q.indexOf(String(kw || "").toLowerCase()) >= 0;
        });
      }).slice(0, 3);
      if (matchedGoals.length) {
        matchedGoals.forEach(function (d) {
          chips.push('<span class="chip">' + esc("목표 물성: " + d.label) + "</span>");
        });
      } else {
        chips.push('<span class="chip">' + esc("목표 물성: 질의 기반 해석") + "</span>");
      }
      var matchedFacets = materialFacetDefsOrdered().filter(function (f) {
        if (!q) return false;
        if (q.indexOf(String(f.label || "").toLowerCase()) >= 0) return true;
        return (f.keywords || []).some(function (kw) {
          return q.indexOf(String(kw || "").toLowerCase()) >= 0;
        });
      }).slice(0, 3);
      if (matchedFacets.length) {
        matchedFacets.forEach(function (f) {
          chips.push('<span class="chip">' + esc("추가 배합물질: " + f.label) + "</span>");
        });
      }
      aiConditionList.innerHTML = chips.join("");
    }
    if (aiInput) {
      aiInput.addEventListener("input", function () {
        renderAiPreview();
        renderAiConditions();
      });
      aiInput.addEventListener("change", function () {
        renderAiPreview();
        renderAiConditions();
      });
    }
    if (ip) ip.addEventListener("change", function () {
      renderAiPreview();
      renderAiConditions();
    });
    renderAiPreview();
    renderAiConditions();

    function build(base) {
      base.set("includePartial", ip && ip.checked ? "1" : "0");
      return base;
    }
    rt.querySelector("[data-search-composite]").addEventListener("submit", function (e) {
      e.preventDefault();
      var p = build(new URLSearchParams());
      p.set("axis", "composite");
      p.set("mode", rt.querySelector('input[name="compositeMode"]:checked').value);
      var kw = rt.querySelector("[name='compositeKeyword']").value.trim();
      if (kw) p.set("keyword", kw);
      var tp = vals(rt, "targetProduct");
      var tpr = vals(rt, "targetProperty");
      if (tp.length) p.set("targetProduct", tp.join(","));
      if (tpr.length) p.set("targetProperty", tpr.join(","));
      location.href = "./results.html?" + p.toString();
    });
    rt.querySelector("[data-search-material]").addEventListener("submit", function (e) {
      e.preventDefault();
      var p = build(new URLSearchParams());
      p.set("axis", "material");
      p.set("mode", rt.querySelector('input[name="materialMode"]:checked').value);
      var kw = rt.querySelector("[name='materialKeyword']").value.trim();
      if (kw) p.set("keyword", kw);
      var goal = materialGoalSelect ? materialGoalSelect.value : "";
      if (goal) p.set("materialGoal", goal);
      selectedMaterialIds = selectedMaterialsFrom(rt, "searchMaterialPick");
      if (selectedMaterialIds.length) p.set("materialIds", selectedMaterialIds.join(","));
      location.href = "./results.html?" + p.toString();
    });
    rt.querySelector("[data-search-ai]").addEventListener("submit", function (e) {
      e.preventDefault();
      var p = build(new URLSearchParams());
      p.set("axis", "ai");
      var q = rt.querySelector("[name='aiQuery']").value.trim();
      if (q) p.set("aiQuery", q);
      location.href = "./results.html?" + p.toString();
    });
    var formulationForm = rt.querySelector("[data-search-formulation]");
    if (formulationForm) {
      formulationForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var p = build(new URLSearchParams());
        p.set("axis", "ai");
        var goalInput = rt.querySelector("[name='formulationGoalInput']");
        var goalText = goalInput ? goalInput.value.trim() : "";
        if (goalText) {
          p.set("formulationGoal", goalText);
          p.set("aiQuery", goalText);
        }
        location.href = "./results.html?" + p.toString();
      });
    }
  }

  function state() {
    var p = new URLSearchParams(location.search);
    return {
      axis: p.get("axis") || "material",
      mode: p.get("mode") === "OR" ? "OR" : "AND",
      keyword: (p.get("keyword") || "").trim(),
      aiQuery: (p.get("aiQuery") || "").trim(),
      formulationGoal: (p.get("formulationGoal") || "").trim(),
      targetProduct: csv(p.get("targetProduct")),
      targetProperty: csv(p.get("targetProperty")),
      materialFacet: csv(p.get("materialFacet")),
      materialGoal: (p.get("materialGoal") || "").trim(),
      materialIds: csv(p.get("materialIds")),
      includePartial: np(p.get("includePartial")),
    };
  }
  function studioContextFromQuery() {
    var p = new URLSearchParams(location.search);
    if (p.get("from") !== "additiveStudio") return null;
    var materialId = norm(p.get("studioMaterialId"));
    var m = materialId ? MM[materialId] : null;
    var tier = norm(p.get("studioTier")).toLowerCase();
    if (["gold", "silver", "bronze"].indexOf(tier) < 0) tier = "bronze";
    var materialLabel = norm(p.get("studioMaterial")) || (m ? materialDisplayLabel(m) : "");
    if (!materialId && !materialLabel) return null;
    return {
      materialId: materialId,
      materialLabel: materialLabel || materialId,
      recommendationTier: tier,
      recommendationTierLabel: recommendationTierLabel(tier),
      role: norm(p.get("studioRole")) || (m ? materialRoleText(m) : ""),
      expected: norm(p.get("studioExpected")) || (m ? materialExpectedChangeText(m, null) : ""),
      risk: norm(p.get("studioRisk")) || (m ? materialRiskText(m) : ""),
      alternatives: pp(p.get("studioAlt")),
      targetProduct: norm(p.get("studioTargetProduct")),
      goalKey: norm(p.get("materialGoal")),
    };
  }
  function shortlistContextFromQuery() {
    var p = new URLSearchParams(location.search);
    var materialId = norm(p.get("shortlistMaterialId"));
    var fromShortlist = np(p.get("fromShortlist"));
    if (!fromShortlist && !materialId) return null;
    var top3Codes = String(p.get("shortlistTop3") || "").split(/[|,]/).map(norm).filter(Boolean);
    var top5Codes = String(p.get("shortlistTop5") || "").split(/[|,]/).map(norm).filter(Boolean);
    return {
      ts: Date.now(),
      source: norm(p.get("shortlistSource")) || "search",
      materialId: materialId,
      materialLabel: norm(p.get("shortlistMaterial")) || materialId,
      tier: norm(p.get("shortlistTier")).toLowerCase() || "gold",
      goalKey: norm(p.get("shortlistGoalKey")) || norm(p.get("materialGoal")),
      top3Codes: top3Codes,
      top5Codes: top5Codes,
      reason: "Gold 물질 기반 숏리스트",
    };
  }
  function shortlistContextForState(s) {
    var q = shortlistContextFromQuery();
    if (q && q.materialId) {
      if (s && s.axis === "material" && s.materialIds && s.materialIds.length && s.materialIds.indexOf(q.materialId) < 0) return null;
      return q;
    }
    var stored = shortlistContextG();
    if (!stored || !stored.materialId) return null;
    if (s && s.axis === "material" && s.materialIds && s.materialIds.length && s.materialIds.indexOf(stored.materialId) < 0) return null;
    return stored;
  }
  function renderStudioBridgePanel(target, ctx, rows, topRows) {
    if (!target) return;
    if (!ctx) {
      target.innerHTML = "";
      target.style.display = "none";
      return;
    }
    target.style.display = "block";
    function detailLinkWithStudioCtx(code) {
      var q = new URLSearchParams();
      q.set("code", code);
      q.set("from", "additiveStudio");
      q.set("studioMaterialId", ctx.materialId || "");
      q.set("studioMaterial", ctx.materialLabel || "");
      q.set("studioTier", ctx.recommendationTier || "bronze");
      if (ctx.role) q.set("studioRole", ctx.role);
      if (ctx.expected) q.set("studioExpected", ctx.expected);
      if (ctx.risk) q.set("studioRisk", ctx.risk);
      if (ctx.alternatives && ctx.alternatives.length) q.set("studioAlt", ctx.alternatives.join("|"));
      if (ctx.targetProduct) q.set("studioTargetProduct", ctx.targetProduct);
      if (ctx.goalKey) q.set("materialGoal", ctx.goalKey);
      return "./detail.html?" + q.toString();
    }
    var goal = materialGoalDefByKey(ctx.goalKey || "");
    var goalText = goal ? goal.label : "-";
    var altText = ctx.alternatives.length ? ctx.alternatives.join(", ") : "대체 후보 탐색 필요";
    var topLinks = topRows.length
      ? topRows.slice(0, 3).map(function (r, idx) {
        return '<a class="list-link" href="' + esc(detailLinkWithStudioCtx(r.code)) + '"><strong>Top ' + esc(String(idx + 1)) + " · " + esc(r.code) + '</strong><span>' + esc(r.title || "-") + "</span></a>";
      }).join("")
      : '<div class="empty-row">현재 조건에서 연결 레시피가 없습니다.</div>';
    target.innerHTML = '<h2 class="panel-title">Additive Studio -> Results 연결</h2><p class="inline-note">선택한 추가 배합물질 컨텍스트를 자동 반영해 관련 레시피를 바로 정렬했습니다.</p><div class="decision-metric-grid"><article class="decision-metric"><strong>' + esc(rows.length.toLocaleString()) + '</strong><span>관련 레시피 수</span></article><article class="decision-metric"><strong>' + esc(topRows.length.toLocaleString()) + '</strong><span>즉시 노출 Top 결과</span></article><article class="decision-metric"><strong>' + esc(ctx.materialLabel) + '</strong><span>선택 추가 물질</span></article><article class="decision-metric"><strong>' + esc(ctx.recommendationTierLabel || "Bronze") + '</strong><span>추천 강도</span></article></div><p class="property-summary"><strong>요약:</strong> ' + esc(ctx.role || "-") + " | " + esc(ctx.expected || "-") + '</p><p class="property-summary"><strong>예상 리스크:</strong> ' + esc(ctx.risk || "-") + '</p><p class="property-summary"><strong>추천 강도:</strong> ' + esc(ctx.recommendationTierLabel || "Bronze") + '</p><details class="card-more"><summary>더보기</summary><p class="additive-card-meta">목표제품: ' + esc(ctx.targetProduct || "-") + " | 목표물성: " + esc(goalText) + '</p><p class="additive-card-meta">대체 물질: ' + esc(altText) + '</p></details><div class="link-list">' + topLinks + "</div>";
  }

  function filt(s, rows) {
    return rows.filter(function (r) {
      if (s.axis === "material") {
        var selectedIds = (s.materialIds || []).filter(Boolean);
        if (!selectedIds.length && s.materialGoal) {
          selectedIds = materialCandidatesForGoal(s.materialGoal).slice(0, 20).map(function (x) { return x.material.materialId; });
        }
        if (selectedIds.length) {
          var hitIds = {};
          (r.materialHits || []).forEach(function (h) { hitIds[h.materialId] = true; });
          var checks = selectedIds.map(function (id) { return !!hitIds[id]; });
          if (!(s.mode === "OR" ? checks.some(Boolean) : checks.every(Boolean))) return false;
        } else if (s.materialFacet.length) {
          var ms = s.materialFacet.map(function (f) { return r.fac.indexOf(f) >= 0; });
          if (!(s.mode === "OR" ? ms.some(Boolean) : ms.every(Boolean))) return false;
        }
        return !s.keyword || r.st.indexOf(s.keyword.toLowerCase()) >= 0;
      }
      if (s.axis === "ai") {
        var q = (s.aiQuery || s.keyword || "").toLowerCase();
        return !q || r.st.indexOf(q) >= 0;
      }
      var cs = [];
      if (s.targetProduct.length) cs.push(s.targetProduct.indexOf(r.targetProduct) >= 0);
      if (s.targetProperty.length) cs.push(s.targetProperty.indexOf(r.targetProperty) >= 0);
      if (cs.length && !(s.mode === "OR" ? cs.some(Boolean) : cs.every(Boolean))) return false;
      return !s.keyword || r.st.indexOf(s.keyword.toLowerCase()) >= 0;
    });
  }

  function queryTerms(s) {
    var raw = [s.keyword || "", s.aiQuery || ""].join(" ").toLowerCase();
    return raw.split(/[^a-z0-9가-힣]+/).filter(function (t) { return t.length >= 2; });
  }
  function facetMatchCount(r, s) {
    if (!s.materialFacet.length) return 0;
    return s.materialFacet.filter(function (f) { return r.fac.indexOf(f) >= 0; }).length;
  }
  function keyIngredientMatchCount(r, terms) {
    if (!terms.length) return 0;
    var src = (r.keyIngredientsRaw || r.ingredientsRaw || "").toLowerCase();
    return terms.filter(function (t) { return src.indexOf(t) >= 0; }).length;
  }
  function ingredientTokenSet(r) {
    var src = (r.keyIngredientsRaw || r.ingredientsRaw || "").toLowerCase();
    var tokens = src.split(/[^a-z0-9가-힣]+/).filter(function (t) { return t.length >= 2; });
    var set = {};
    tokens.forEach(function (t) { set[t] = true; });
    return set;
  }
  function ingredientOverlapCount(a, b) {
    var sa = ingredientTokenSet(a);
    var sb = ingredientTokenSet(b);
    var c = 0;
    Object.keys(sa).forEach(function (k) { if (sb[k]) c += 1; });
    return c;
  }
  function splitTokens(text) {
    return String(text || "")
      .split(/[|,;/\n]+/)
      .map(function (x) { return x.trim(); })
      .filter(Boolean);
  }
  function previewIngredients(r, limit) {
    var src = (r.keyIngredients && r.keyIngredients.length)
      ? r.keyIngredients
      : splitTokens(r.keyIngredientsRaw || r.ingredientsRaw || "");
    var unique = [];
    var seen = {};
    src.forEach(function (x) {
      var key = x.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      unique.push(x);
    });
    return unique.slice(0, limit || 5);
  }
  function previewAdditives(r, ctx, limit) {
    var hits = (r.materialHits || []).filter(function (h) {
      var m = MM[h.materialId];
      return !!(m && isAdditiveMaterial(m));
    });
    if (ctx && ctx.candidates && ctx.candidates.length) {
      var byId = {};
      ctx.candidates.forEach(function (x) { byId[x.material.materialId] = true; });
      hits = hits.filter(function (h) { return byId[h.materialId]; }).concat(hits.filter(function (h) { return !byId[h.materialId]; }));
    }
    var out = [];
    var seen = {};
    hits.forEach(function (h) {
      var m = MM[h.materialId];
      if (!m) return;
      var label = materialDisplayLabel(m);
      var low = label.toLowerCase();
      if (seen[low]) return;
      seen[low] = true;
      out.push(label);
    });
    return out.slice(0, limit || 3);
  }
  function recommendationMetaFor(code) {
    var topCtx = jget(K.lastTop, null);
    if (!topCtx || !topCtx.items || !topCtx.items[code]) return { rank: 0, line1: "", line2: "" };
    return {
      rank: Number(topCtx.items[code].rank || 0),
      line1: String(topCtx.items[code].line1 || ""),
      line2: String(topCtx.items[code].line2 || ""),
      shortlistLine: String(topCtx.items[code].shortlistLine || ""),
      shortlistOutcome: String(topCtx.items[code].shortlistOutcome || ""),
      shortlistRepro: String(topCtx.items[code].shortlistRepro || ""),
      shortlistGoalFit: String(topCtx.items[code].shortlistGoalFit || ""),
      shortlistContribution: String(topCtx.items[code].shortlistContribution || ""),
    };
  }
  function recommendationReasonFor(code) {
    var m = recommendationMetaFor(code);
    return { line1: m.line1, line2: m.line2 };
  }
  function saveLaunchContext(payload) {
    jset(K.launch, {
      ts: Date.now(),
      from: payload.from || "results",
      code: payload.code || "",
      title: payload.title || "",
      rank: payload.rank || 0,
      line1: payload.line1 || "",
      line2: payload.line2 || "",
      keyIngredients: payload.keyIngredients || "",
      coreAdditives: Array.isArray(payload.coreAdditives) ? payload.coreAdditives : [],
      goalLabel: payload.goalLabel || "",
      selectedMaterialId: payload.selectedMaterialId || "",
      selectedMaterialLabel: payload.selectedMaterialLabel || "",
      variantType: payload.variantType || "",
      variantDirection: payload.variantDirection || "",
      observationPoints: Array.isArray(payload.observationPoints) ? payload.observationPoints.slice(0, 3) : [],
      stopSignals: Array.isArray(payload.stopSignals) ? payload.stopSignals.slice(0, 3) : [],
    });
  }
  function launchContextForCode(code) {
    var row = jget(K.launch, null);
    if (!row || row.code !== code) return null;
    return row;
  }
  function uniqueShortLines(rows, limit) {
    var out = [];
    var seen = {};
    (rows || []).forEach(function (x) {
      var t = tidyDisplayText(x, "");
      if (!t) return;
      var key = t.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      out.push(t);
    });
    return out.slice(0, limit || 3);
  }
  function primaryPickObservationTemplates(goalLabel) {
    var low = String(goalLabel || "").toLowerCase();
    if (any(low, ["내수", "방수", "water"])) {
      return ["흡수율/표면 발수 변화를 1차 기록", "24시간 후 질량 변화와 표면 상태 비교", "표면 균열/백화/기포 발생 여부 확인"];
    }
    if (any(low, ["경량", "density", "light"])) {
      return ["밀도/중량 변화와 작업성 함께 기록", "기포 분포와 공극 균일성 확인", "경량화 대비 강도 저하 여부 확인"];
    }
    if (any(low, ["강도", "고강도"])) {
      return ["초기 강도와 파손 형태를 동시 기록", "양생 후 수축/균열 징후 확인", "분산 균일성과 응집 여부 확인"];
    }
    return ["초기 작업성 변화를 먼저 기록", "24시간 후 표면/치밀화 상태 확인", "목표 물성 지표와 부작용을 함께 기록"];
  }
  function primaryPickStopTemplates(goalLabel) {
    var low = String(goalLabel || "").toLowerCase();
    if (any(low, ["내수", "방수", "water"])) {
      return ["흡수 저감 없이 균열이 증가하면 증량 중단", "표면 핀홀/기포 급증 시 즉시 중단", "응결 지연이 과하면 공정 조건 재설정"];
    }
    if (any(low, ["경량", "density", "light"])) {
      return ["밀도는 낮아져도 강도 급락 시 중단", "발포 불균일/층분리 징후 시 중단", "혼합 안정성이 무너지면 보수안으로 복귀"];
    }
    return ["목표 물성 개선 없이 부작용이 크면 중단", "작업성 급락/분산 불량 징후 시 중단", "재현성 편차가 크면 보수안으로 재시작"];
  }
  function variantByKey(variants, key) {
    return (variants || []).find(function (v) { return v && v.key === key; }) || null;
  }
  function primaryPickBuildVariantFallback(row, goalLabel, toneName, toneKey) {
    var core = previewAdditives(row, null, 2);
    var firstCore = core[0] || "핵심 추가 배합물질";
    var directionLabel = toneKey === "balanced" ? "증가 / 치환" : "증가";
    var directionText = toneKey === "balanced"
      ? ("치환: '" + firstCore + "' 보조 적용 후 비교")
      : ("증가: '" + firstCore + "' 소량 증량부터 확인");
    return {
      key: toneKey,
      name: toneName,
      targetProperty: goalLabel || row.targetProperty || "핵심 물성",
      coreRows: [],
      coreLabels: core,
      whyLines: [
        (goalLabel || row.targetProperty || "핵심 물성") + " 목표에서 기준 레시피 기반으로 시작",
        "성공/재현 우선 정렬을 기반으로 보수 검증"
      ],
      expectedBenefit: "목표 물성의 1차 개선 가능성 확인",
      expectedRisk: tidyDisplayText(row.risks || "", "공정 변동 가능성"),
      difficulty: row.tier === "A" ? "낮음" : "보통",
      directions: [{ kind: "increase", text: directionText }],
      directionLabel: directionLabel,
      startLine: "기준 배합에서 " + firstCore + " " + toneName + "으로 1차 확인",
      testPoint: "소량 사전 테스트와 표면/작업성 동시 기록",
      baseCode: row.code,
    };
  }
  function bindVariantToRecipe(variant, row, goalLabel, toneName, toneKey) {
    var v = variant || primaryPickBuildVariantFallback(row, goalLabel, toneName, toneKey);
    if (!v.baseCode) v.baseCode = row.code;
    if (!v.targetProperty) v.targetProperty = goalLabel || row.targetProperty || "핵심 물성";
    return v;
  }
  function primaryPickFromRows(opts) {
    var rows = Array.isArray(opts && opts.rows) ? opts.rows.filter(Boolean) : [];
    if (!rows.length) return null;
    var shortlistCtx = opts.shortlistCtx || null;
    var shortlistMetaByCode = opts.shortlistMetaByCode || {};
    var variants = Array.isArray(opts.variants) ? opts.variants.slice() : [];
    var goalLabel = tidyDisplayText((opts && opts.goalLabel) || (rows[0].targetProperty || "핵심 물성"), "핵심 물성");
    var sourceLabel = String((opts && opts.sourceLabel) || "results");
    var shortlistOrder = shortlistCtx && Array.isArray(shortlistCtx.top5Codes) ? shortlistCtx.top5Codes.slice() : [];
    function findByCode(code) {
      return rows.find(function (r) { return r.code === code; }) || null;
    }
    var primaryRecipe = null;
    for (var i = 0; i < shortlistOrder.length; i += 1) {
      primaryRecipe = findByCode(shortlistOrder[i]);
      if (primaryRecipe) break;
    }
    if (!primaryRecipe) primaryRecipe = rows[0];
    var alternativeRecipe = null;
    for (var j = 1; j < shortlistOrder.length; j += 1) {
      alternativeRecipe = findByCode(shortlistOrder[j]);
      if (alternativeRecipe && alternativeRecipe.code !== primaryRecipe.code) break;
    }
    if (!alternativeRecipe) {
      alternativeRecipe = rows.find(function (r) { return r.code !== primaryRecipe.code; }) || null;
    }
    var conservative = bindVariantToRecipe(variantByKey(variants, "conservative") || variants[0], primaryRecipe, goalLabel, "보수안", "conservative");
    var balanced = alternativeRecipe
      ? bindVariantToRecipe(variantByKey(variants, "balanced") || variants[1] || variants[0], alternativeRecipe, goalLabel, "균형안", "balanced")
      : null;
    var relatedCount = Number((opts && opts.relatedCount) || (shortlistCtx && shortlistCtx.relatedCount) || 0);
    var successCount = Number((opts && opts.successCount) || (shortlistCtx && shortlistCtx.successCount) || 0);
    var sparseHint = String((opts && opts.sparseHint) || (shortlistCtx && shortlistCtx.sparseHint) || shortlistSparseHint(relatedCount, successCount) || "");
    var sparse = !!sparseHint && (relatedCount <= 1 || successCount < 1);
    var selectedMaterialId = (shortlistCtx && shortlistCtx.materialId) || String((opts && opts.selectedMaterialId) || "");
    var selectedMaterialLabel = (shortlistCtx && shortlistCtx.materialLabel) || String((opts && opts.selectedMaterialLabel) || selectedMaterialId || "");
    function reasonRowsFor(recipe, variant) {
      var shortlistLine = shortlistMetaByCode[recipe.code] ? shortlistMetaByCode[recipe.code].line : shortlistLineForCode(shortlistCtx, recipe.code);
      var metaReason = recommendationReasonFor(recipe.code);
      return uniqueShortLines([
        shortlistLine,
        metaReason.line1,
        (variant.whyLines || [])[0],
        "기준 레시피 기반 후보안으로 1차 검증"
      ], 3);
    }
    function observationRowsFor(variant) {
      return uniqueShortLines(
        [variant.testPoint].concat(primaryPickObservationTemplates(goalLabel)).concat((variant.whyLines || []).slice(0, 1)),
        3
      );
    }
    function stopRowsFor(recipe, variant) {
      return uniqueShortLines(
        [variant.expectedRisk, recipe.risks].concat(primaryPickStopTemplates(goalLabel)),
        3
      );
    }
    function buildPick(recipe, variant, toneName, isPrimary) {
      if (!recipe || !variant) return null;
      var core = uniqueShortLines((variant.coreLabels || []).slice(0, 2), 2);
      if (!core.length) core = uniqueShortLines(previewAdditives(recipe, null, 2), 2);
      var reasons = reasonRowsFor(recipe, variant);
      var observations = observationRowsFor(variant);
      var stops = stopRowsFor(recipe, variant);
      var title = goalLabel + " 1차 " + toneName;
      if (isPrimary && sparse) title = goalLabel + " 탐색용 1안 (" + toneName + ")";
      return {
        key: isPrimary ? "primary" : "alternative",
        sourceLabel: sourceLabel,
        title: title,
        toneName: toneName,
        variantType: variant.name || toneName,
        baseCode: recipe.code,
        baseTitle: recipe.title || "",
        goalLabel: goalLabel,
        selectedMaterialId: selectedMaterialId,
        selectedMaterialLabel: selectedMaterialLabel,
        coreAdditives: core,
        directionLabel: tidyDisplayText(variant.directionLabel || "", "증가"),
        reasonLines: reasons,
        observationPoints: observations,
        stopSignals: stops,
        sparse: !!(isPrimary && sparse),
        sparseHint: sparseHint,
        variant: variant,
        recipe: recipe,
      };
    }
    return {
      primary: buildPick(primaryRecipe, conservative, "보수안", true),
      alternative: alternativeRecipe && balanced ? buildPick(alternativeRecipe, balanced, "균형안", false) : null,
    };
  }
  function primaryPickPrefillPayload(pick, sourceLabel) {
    if (!pick) return null;
    var base = variantPrefillPayload(pick.variant, pick.baseCode, { sourceLabel: sourceLabel || pick.sourceLabel || "Primary Pick" }) || {
      ts: Date.now(),
      code: pick.baseCode || "",
    };
    base.code = norm(base.code || pick.baseCode || "");
    base.goalLabel = pick.goalLabel || base.goalLabel || "";
    base.materialId = pick.selectedMaterialId || base.materialId || "";
    base.materialLabel = pick.selectedMaterialLabel || base.materialLabel || "";
    base.variantName = base.variantName || pick.variantType || "보수안";
    base.variantDirectionLabel = base.variantDirectionLabel || pick.directionLabel || "";
    base.variantCoreAdditives = (base.variantCoreAdditives && base.variantCoreAdditives.length) ? base.variantCoreAdditives : (pick.coreAdditives || []).slice(0, 2);
    base.variantReasonLines = (base.variantReasonLines && base.variantReasonLines.length) ? base.variantReasonLines : (pick.reasonLines || []).slice(0, 3);
    base.variantTestPoint = base.variantTestPoint || ((pick.observationPoints || [])[0] || "");
    base.primaryPickTitle = pick.title || "";
    base.primaryPickReasonLines = (pick.reasonLines || []).slice(0, 3);
    base.primaryObservationPoints = (pick.observationPoints || []).slice(0, 3);
    base.primaryStopSignals = (pick.stopSignals || []).slice(0, 3);
    base.primaryVariantType = pick.variantType || "";
    base.primaryDirection = pick.directionLabel || "";
    base.primarySparse = !!pick.sparse;
    base.primarySparseHint = pick.sparseHint || "";
    if (pick.recipe) {
      var reproPack = recipeReproPack(pick.recipe);
      base.baseRecipeCode = pick.baseCode || base.code || "";
      base.reproStatus = reproPack.statusKey || "not_convertible";
      base.oneKgBatchTable = (reproPack.rows || []).map(function (x) {
        return {
          name: x.name || "-",
          ratioText: x.ratioText || "-",
          grams: Number(x.grams || 0),
          note: x.note || "-",
        };
      });
      base.rawFormulaSummary = (reproPack.rawSummary || []).slice(0, 6);
      base.processSteps = (reproPack.processSteps || []).slice(0, 12);
      base.reproWarnings = (reproPack.warnings || []).slice(0, 8);
    }
    return base;
  }
  function primaryPickCardHtml(pick, toneClass, actionAttr) {
    if (!pick) return "";
    var recipe = pick.recipe || by(pick.baseCode);
    var reproPack = recipeReproPack(recipe);
    var reasonHtml = (pick.reasonLines || []).slice(0, 3).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("");
    var observationHtml = (pick.observationPoints || []).slice(0, 3).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("");
    var stopHtml = (pick.stopSignals || []).slice(0, 3).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("");
    var additives = (pick.coreAdditives || []).slice(0, 2).join(", ") || "-";
    var toneTag = pick.sparse
      ? '<span class="chip chip-warning">탐색용 1안</span>'
      : '<span class="chip">' + esc(pick.variantType || pick.toneName || "보수안") + "</span>";
    var reproQuickTag = reproPack.statusKey === "not_convertible"
      ? '<span class="chip chip-warning">재현 정보 부족</span>'
      : '<span class="chip">' + esc(reproPack.classCode || "B") + " 재현</span>";
    var reproExploreTag = reproPack.statusKey === "not_convertible"
      ? '<span class="chip chip-warning">탐색형 재현</span>'
      : "";
    var sparseHint = pick.sparseHint ? ('<p class="additive-card-meta">안내: ' + esc(pick.sparseHint) + "</p>") : "";
    var reproSummary = '<details class="card-more repro-pack-collapse"><summary>재현 패키지 요약 보기</summary>'
      + reproPackBlockHtmlFromPack(reproPack, { compact: true, context: "results-primary" })
      + "</details>";
    return '<article class="primary-pick-card ' + esc(toneClass || "") + '">'
      + '<div class="recipe-head"><div>' + toneTag + "</div><div class='chip-row'>" + reproQuickTag + reproExploreTag + '<span class="chip">기준 레시피 기반 후보안</span></div></div>'
      + '<h3>' + esc(pick.title || "먼저 실험할 1안") + "</h3>"
      + '<p class="property-summary"><strong>기준 레시피 코드:</strong> ' + esc(pick.baseCode || "-") + " | " + esc(pick.baseTitle || "-") + "</p>"
      + '<p class="property-summary"><strong>핵심 추가 배합물질:</strong> ' + esc(additives) + "</p>"
      + '<p class="property-summary"><strong>증가 / 감소 / 치환 방향:</strong> ' + esc(pick.directionLabel || "-") + "</p>"
      + '<p class="property-summary"><strong>추천 이유:</strong></p><ul class="plain-list">' + reasonHtml + "</ul>"
      + '<p class="property-summary"><strong>1차 관찰 포인트:</strong></p><ul class="plain-list">' + observationHtml + "</ul>"
      + '<p class="property-summary"><strong>주의/중단 신호:</strong></p><ul class="plain-list">' + stopHtml + "</ul>"
      + reproSummary
      + sparseHint
      + '<div class="card-actions compact-actions"><a class="solid-link start-link" ' + actionAttr + ' href="./experiment-log.html?code=' + encodeURIComponent(pick.baseCode || "") + '">실험기록으로 가져가기</a></div>'
      + "</article>";
  }
  function shortlistEntryForCode(ctx, code) {
    if (!ctx || !Array.isArray(ctx.entries)) return null;
    for (var i = 0; i < ctx.entries.length; i += 1) {
      if (ctx.entries[i] && ctx.entries[i].code === code) return ctx.entries[i];
    }
    return null;
  }
  function shortlistLineForCode(ctx, code) {
    var row = shortlistEntryForCode(ctx, code);
    if (!row) return "";
    return row.line || [row.outcome, row.repro, row.goalFit, row.contribution].filter(Boolean).join(" / ");
  }
  function renderResultsFocusPanel(target, shortlistCtx, studioCtx, stateObj) {
    if (!target) return;
    if (!shortlistCtx && !studioCtx) {
      target.style.display = "none";
      target.innerHTML = "";
      return;
    }
    target.style.display = "block";
    var s = stateObj || {};
    var includePartialText = s.includePartial ? "포함" : "미포함";
    var blocks = [];
    if (shortlistCtx && shortlistCtx.materialId) {
      var goalLabel = shortlistCtx.goalLabel || (materialGoalDefByKey(shortlistCtx.goalKey || "") || {}).label || "-";
      var sparseHint = shortlistCtx.sparseHint || shortlistSparseHint(Number(shortlistCtx.relatedCount || 0), Number(shortlistCtx.successCount || 0));
      var tierLabel = recommendationTierLabel(shortlistCtx.tier || "gold");
      blocks.push('<article class="list-link"><strong>Search Gold 기준 추천</strong><span>현재 기준 물질: '
        + esc(shortlistCtx.materialLabel || shortlistCtx.materialId)
        + ' / 목표 물성: ' + esc(goalLabel)
        + ' / 강도: ' + esc(tierLabel)
        + ' / 부분 누락 포함: ' + esc(includePartialText)
        + "</span><span class='additive-card-meta'>진입 출처: "
        + esc(shortlistCtx.source || "search")
        + '</span><span class="additive-card-meta">관련 레시피 '
        + esc(String(shortlistCtx.relatedCount || 0))
        + '건 / 성공 '
        + esc(String(shortlistCtx.successCount || 0))
        + '건</span>'
        + (sparseHint ? ("<span class='additive-card-meta'>안내: " + esc(sparseHint) + "</span>") : "")
        + "</article>");
    }
    if (studioCtx && (studioCtx.materialId || studioCtx.materialLabel)) {
      blocks.push('<article class="list-link"><strong>Additive Studio 기준 추천</strong><span>선택 물질: '
        + esc(studioCtx.materialLabel || studioCtx.materialId || "-")
        + ' / 추천 강도: '
        + esc(studioCtx.recommendationTierLabel || recommendationTierLabel(studioCtx.recommendationTier || "bronze"))
        + ' / 부분 누락 포함: ' + esc(includePartialText)
        + "</span><span class='additive-card-meta'>진입 출처: additive-studio</span><span class='additive-card-meta'>역할: "
        + esc(studioCtx.role || "-")
        + " | 예상 변화: "
        + esc(studioCtx.expected || "-")
        + "</span></article>");
    }
    target.innerHTML = '<h2 class="panel-title">현재 추천 컨텍스트</h2><p class="inline-note">Search Gold 기준과 Additive Studio 기준을 분리 표기합니다.</p><div class="link-list">' + blocks.join("") + "</div>";
  }
  function renderResultsSidebarContext(target, s, shortlistCtx, studioCtx) {
    if (!target) return;
    var source = studioCtx ? "additive-studio" : (shortlistCtx && shortlistCtx.materialId ? (shortlistCtx.source || "search") : "manual");
    var goalLabel = "-";
    if (s && s.materialGoal) {
      var gd = materialGoalDefByKey(s.materialGoal);
      goalLabel = gd ? gd.label : s.materialGoal;
    } else if (shortlistCtx && shortlistCtx.goalLabel) {
      goalLabel = shortlistCtx.goalLabel;
    }
    var selectedLabel = "-";
    if (shortlistCtx && shortlistCtx.materialId) selectedLabel = shortlistCtx.materialLabel || shortlistCtx.materialId;
    else if (studioCtx && (studioCtx.materialLabel || studioCtx.materialId)) selectedLabel = studioCtx.materialLabel || studioCtx.materialId;
    else if (s && s.materialIds && s.materialIds.length) {
      var m = MM[s.materialIds[0]];
      selectedLabel = m ? materialDisplayLabel(m) : s.materialIds[0];
    }
    var tierLabel = shortlistCtx && shortlistCtx.materialId
      ? recommendationTierLabel(shortlistCtx.tier || "gold")
      : (studioCtx ? (studioCtx.recommendationTierLabel || recommendationTierLabel(studioCtx.recommendationTier || "bronze")) : "-");
    var includePartialText = s && s.includePartial ? "포함" : "미포함";
    target.innerHTML = '<div class="results-sidebar-context-box" data-sidebar-context-box>'
      + '<p class="inline-note"><strong>현재 기준 물질:</strong> <span data-sidebar-current-material>' + esc(selectedLabel) + "</span></p>"
      + '<p class="inline-note"><strong>목표 물성:</strong> <span data-sidebar-current-goal>' + esc(goalLabel) + "</span></p>"
      + '<p class="inline-note"><strong>강도:</strong> <span data-sidebar-current-tier>' + esc(tierLabel) + "</span></p>"
      + '<p class="inline-note"><strong>부분 누락 포함:</strong> <span data-sidebar-current-partial>' + esc(includePartialText) + "</span></p>"
      + '<p class="inline-note"><strong>진입 출처:</strong> <span data-sidebar-current-source>' + esc(source) + "</span></p>"
      + "</div>";
  }
  function studioGroupDefs() {
    return [
      { key: "foaming_light", label: "발포/경량화용" },
      { key: "flexibility_plastic", label: "유연성/가소성용" },
      { key: "hardness_strength", label: "경도/강도향상용" },
      { key: "flame_fire", label: "난연/내화 보조용" },
      { key: "surface_coating", label: "표면/코팅/개질용" },
      { key: "fiber_reinforcement", label: "섬유보강용" },
      { key: "bio_hybrid", label: "바이오하이브리드용" },
    ];
  }
  function studioBinderFamilies() {
    return [
      { key: "", label: "자동 해석 (미지정)", keywords: [] },
      { key: "alkali_na", label: "알칼리 활성화제 (NaOH/Na2SiO3)", keywords: ["naoh", "na2sio3", "sodium", "alkali", "활성화", "수산화", "규산나트륨"] },
      { key: "alkali_k", label: "알칼리 활성화제 (KOH/K2SiO3)", keywords: ["koh", "k2sio3", "potassium", "alkali", "활성화", "수산화칼륨"] },
      { key: "opc_cement", label: "시멘트계 바인더 (OPC/CSA)", keywords: ["cement", "opc", "csa", "binder", "시멘트", "바인더"] },
      { key: "slag_flyash", label: "슬래그/플라이애시 계열", keywords: ["slag", "fly ash", "ash", "슬래그", "플라이애시"] },
    ];
  }
  function studioGroupKeyForMaterial(m) {
    var facet = materialPrimaryAdditiveFacet(m);
    var blob = (m.searchBlob || "");
    if (facet === "foaming" || facet === "byproduct") return "foaming_light";
    if (any(blob, ["유연", "가소", "plastic", "ductile", "탄성"])) return "flexibility_plastic";
    if (facet === "fiber") return "fiber_reinforcement";
    if (facet === "flame") return "flame_fire";
    if (facet === "coating" || facet === "surface_modifier") return "surface_coating";
    if (facet === "hardness") return "hardness_strength";
    if (facet === "bio_hybrid") return "bio_hybrid";
    if (facet === "functional_inorganic") {
      if (any(blob, ["난연", "내화", "flame", "fire", "refractory"])) return "flame_fire";
      return "hardness_strength";
    }
    return "surface_coating";
  }
  function recipesByMaterial(materialId, limit) {
    var rows = R.filter(function (r) {
      if (!r.searchable) return false;
      return (r.materialHits || []).some(function (h) { return h.materialId === materialId; });
    });
    rows.sort(function (a, b) {
      if (a.tier !== b.tier) return a.tier === "A" ? -1 : 1;
      var ar = recommendationMetaFor(a.code).rank || 99;
      var br = recommendationMetaFor(b.code).rank || 99;
      if (ar !== br) return ar - br;
      return a.code.localeCompare(b.code);
    });
    if (limit) return rows.slice(0, limit);
    return rows;
  }
  function additiveBestGoalBreakdown(m, goalDefs) {
    if (!goalDefs.length) return null;
    var best = null;
    goalDefs.forEach(function (gd) {
      var bd = materialGoalScoreBreakdown(m, gd, materialGoalScoreProfile(gd.key));
      if (!best) {
        best = { goal: gd, breakdown: bd };
        return;
      }
      var lhs = bd.directScore * 3 + bd.roleScore * 2 + bd.successScore + bd.oppositePenalty;
      var rhs = best.breakdown.directScore * 3 + best.breakdown.roleScore * 2 + best.breakdown.successScore + best.breakdown.oppositePenalty;
      if (lhs > rhs) best = { goal: gd, breakdown: bd };
    });
    return best;
  }
  function additiveRecommendationTier(scorePack, binderInfo, evidence) {
    if (!scorePack) return "bronze";
    var bd = scorePack.breakdown;
    var goldDirectMin = 13;
    var goldScoreMin = 90;
    var silverDirectMin = 9;
    var silverScoreMin = 68;
    if (bd.oppositeHits.length > 0) return "bronze";
    if (binderInfo && binderInfo.level === "낮음" && bd.total < 96) return "silver";
    if (bd.directScore >= goldDirectMin && bd.total >= goldScoreMin && (evidence.success || 0) >= 1) return "gold";
    if (bd.directScore >= silverDirectMin && bd.total >= silverScoreMin) return "silver";
    return "bronze";
  }
  function additiveRecommendationTierLabel(tier) {
    if (tier === "gold") return "Gold";
    if (tier === "silver") return "Silver";
    return "Bronze";
  }
  function recommendationTierClass(tier) {
    if (tier === "gold") return "tier-gold";
    if (tier === "silver") return "tier-silver";
    return "tier-bronze";
  }
  function recommendationEvidenceObject(raw, defaults) {
    var src = raw && typeof raw === "object" ? raw : {};
    var base = defaults && typeof defaults === "object" ? defaults : {};
    return {
      mechanism: tidyDisplayText(src.mechanism || base.mechanism || "", "-"),
      role: tidyDisplayText(src.role || base.role || "", "-"),
      risk: tidyDisplayText(src.risk || base.risk || "", "-"),
    };
  }
  function recommendationEvidenceBoxHtml(evidence) {
    var e = recommendationEvidenceObject(evidence, {});
    return '<div class="evidence-box">'
      + '<div class="evidence-row"><span class="evidence-label">추천 근거</span><span class="evidence-value">' + esc(e.mechanism || "-") + "</span></div>"
      + '<div class="evidence-row"><span class="evidence-label">역할</span><span class="evidence-value">' + esc(e.role || "-") + "</span></div>"
      + '<div class="evidence-row"><span class="evidence-label">리스크</span><span class="evidence-value">' + esc(e.risk || "-") + "</span></div>"
      + "</div>";
  }
  function generateVariants(recommendation) {
    var src = recommendation && typeof recommendation === "object" ? recommendation : {};
    var additive = tidyDisplayText(src.additive || src.materialLabel || src.material || "", "추천 첨가물");
    var rangeHint = tidyDisplayText(src.recommendedRange || src.rangeText || src.range || "", "");
    return [
      {
        type: "보수안",
        additive: additive,
        additive_ratio: "0.5 ~ 1 wt%",
        description: "리스크 최소화, 구조 안정성 우선",
        recommendedRange: rangeHint,
      },
      {
        type: "균형안",
        additive: additive,
        additive_ratio: "1 ~ 3 wt%",
        description: "성능 향상과 안정성 균형",
        recommendedRange: rangeHint,
      },
      {
        type: "공격안",
        additive: additive,
        additive_ratio: "3 ~ 6 wt%",
        description: "성능 극대화, 리스크 증가 가능",
        recommendedRange: rangeHint,
      },
    ];
  }
  function renderVariantGridHtml(rows) {
    var list = Array.isArray(rows) ? rows : [];
    if (!list.length) return '<div class="empty-row">생성 가능한 시나리오가 없습니다.</div>';
    return list.map(function (v) {
      var rangeHint = String(v.recommendedRange || "").trim();
      return '<div class="variant-card">'
        + '<div class="variant-type">' + esc(v.type || "-") + "</div>"
        + '<div class="variant-ratio">' + esc(v.additive_ratio || "-") + " | " + esc(v.additive || "-") + "</div>"
        + '<div class="variant-description">' + esc(v.description || "-")
        + (rangeHint ? ('<br><small>추천 범위 참고: ' + esc(rangeHint) + "</small>") : "")
        + "</div></div>";
    }).join("");
  }
  function bindVariantGenerator(root) {
    if (!root) return;
    root.querySelectorAll("[data-variant-btn]").forEach(function (btn) {
      if (btn.dataset.variantBound === "1") return;
      btn.dataset.variantBound = "1";
      btn.addEventListener("click", function () {
        var host = btn.closest("article") || btn.parentElement;
        if (!host) return;
        var panel = host.querySelector("[data-variant-panel]");
        if (!panel) return;
        var grid = panel.querySelector("[data-variant-grid]");
        if (!grid) return;
        var rows = generateVariants({
          additive: btn.getAttribute("data-variant-additive") || "",
          recommendedRange: btn.getAttribute("data-variant-range") || "",
        });
        grid.innerHTML = renderVariantGridHtml(rows);
        panel.classList.toggle("hidden");
        btn.textContent = panel.classList.contains("hidden") ? "배합 시나리오 생성" : "시나리오 숨기기";
      });
    });
  }
  function additiveFitLine(materialLabel, scorePack) {
    if (!scorePack) return materialLabel + "는 목표 물성 관련 근거를 추가 확인해야 합니다.";
    var goalLabel = scorePack.goal ? scorePack.goal.label : "목표 물성";
    var d0 = scorePack.breakdown.directHits[0] || goalLabel;
    var r0 = scorePack.breakdown.roleHits[0] || "역할 적합";
    return goalLabel + " 기준 '" + d0 + "' + 역할('" + r0 + "') 근거가 확인됩니다.";
  }
  function diffRank(label) {
    if (label === "낮음") return 1;
    if (label === "높음") return 3;
    return 2;
  }
  function diffLabel(rank) {
    if (rank <= 1) return "낮음";
    if (rank >= 3) return "높음";
    return "보통";
  }
  function isProblemDisplayText(text) {
    var src = String(text || "").toLowerCase().trim();
    if (!src) return true;
    if (any(src, ["환산불가", "missing", "undefined", "null", "nan", "n/a", "없음"])) return true;
    if (src.replace(/[\s|;,._\-~:/()]+/g, "").length < 2) return true;
    return false;
  }
  function tidyDisplayText(text, fallback) {
    var raw = String(text || "");
    if (!raw.trim()) return String(fallback || "-");
    var parts = raw.split(/[|;\n]+/).map(function (x) { return x.trim(); }).filter(Boolean);
    var first = parts.length ? parts[0] : raw.trim();
    if (isProblemDisplayText(first)) return String(fallback || "-");
    var out = first.replace(/\s{2,}/g, " ");
    if (out.length > 96) out = out.slice(0, 93) + "...";
    return out;
  }
  function tidyRangeText(text) {
    var out = tidyDisplayText(text, "-");
    if (isProblemDisplayText(out)) return "-";
    if (!/\d/.test(out)) return "-";
    return out;
  }
  function compactList(list, limit) {
    var rows = Array.isArray(list) ? list : [];
    return rows.map(function (x) { return tidyDisplayText(x, ""); }).filter(Boolean).slice(0, limit || 2);
  }
  function parseRangeHint(text) {
    var src = String(tidyRangeText(text) || "");
    if (src === "-") return null;
    var nums = src.match(/\d+(?:\.\d+)?/g) || [];
    if (!nums.length) return null;
    if (nums.length === 1) {
      var only = Number(nums[0]);
      return { min: Math.max(0, only * 0.4), max: only };
    }
    var a = Number(nums[0]);
    var b = Number(nums[1]);
    if (!(isFinite(a) && isFinite(b))) return null;
    return { min: Math.min(a, b), max: Math.max(a, b) };
  }
  function variantDirectionLabel(kind) {
    if (kind === "decrease") return "감소";
    if (kind === "replace") return "치환";
    return "증가";
  }
  function normalizeVariantCandidate(raw, fallbackGoalLabel) {
    if (!raw) return null;
    var m = raw.material || (raw.materialId ? MM[String(raw.materialId)] : null);
    var label = raw.label || raw.materialLabel || (m ? materialDisplayLabel(m) : String(raw.materialId || "").trim());
    if (!label) return null;
    var risk = tidyDisplayText(raw.risk || (m ? materialRiskText(m) : ""), "리스크 확인 필요");
    var expected = tidyDisplayText(raw.expected || (m ? materialExpectedChangeText(m, null) : ""), "기대 변화 확인 필요");
    var rangeText = tidyRangeText(raw.rangeText || (m ? materialFormulationRangeText(m) : "-"));
    var difficulty = raw.difficulty || (m ? materialExperimentDifficulty(m, risk, "중립", rangeText) : "보통");
    var tier = String(raw.recommendationTier || "").toLowerCase();
    if (["gold", "silver", "bronze"].indexOf(tier) < 0) {
      if (String(raw.strengthLabel || "").toLowerCase() === "gold") tier = "gold";
      else if (String(raw.strengthLabel || "").toLowerCase() === "silver") tier = "silver";
      else tier = "bronze";
    }
    var evidenceSuccess = Number(raw.evidenceSuccess || raw.successHits || 0);
    var evidenceUsage = Number(raw.evidenceUsage || raw.usageHits || 0);
    var alternatives = [];
    if (Array.isArray(raw.alternatives)) {
      alternatives = raw.alternatives.map(function (x) {
        if (!x) return "";
        if (typeof x === "string") return tidyDisplayText(x, "");
        return tidyDisplayText(materialDisplayLabel(x), "");
      }).filter(Boolean);
    }
    var codes = [];
    if (Array.isArray(raw.recipes)) {
      raw.recipes.forEach(function (r) {
        var code = norm(r && r.code);
        if (code) codes.push(code);
      });
    }
    return {
      material: m,
      materialId: m ? m.materialId : String(raw.materialId || ""),
      label: tidyDisplayText(label, "-"),
      role: tidyDisplayText(raw.role || raw.roleText || (m ? materialRoleText(m) : "-"), "-"),
      expected: expected,
      risk: risk,
      difficulty: difficulty,
      rangeText: rangeText,
      reviewPoint: tidyDisplayText(raw.reviewPoint || (m ? materialReviewPointText(m) : ""), "소량 사전 테스트"),
      binderFit: tidyDisplayText(raw.binderFit || "", "-"),
      alternatives: alternatives.slice(0, 3),
      recommendationTier: tier,
      recommendationTierLabel: raw.recommendationTierLabel || raw.strengthLabel || recommendationTierLabel(tier),
      evidenceSuccess: evidenceSuccess,
      evidenceUsage: evidenceUsage,
      goalLabel: raw.goalLabel || fallbackGoalLabel || "",
      codes: codes,
    };
  }
  function variantDirectionForTone(row, toneKey) {
    var riskHigh = any(row.risk, ["위험", "주의", "저하", "불량", "failure", "warning", "crack"]);
    var hasAlt = Array.isArray(row.alternatives) && row.alternatives.length > 0;
    var roleSrc = String(row.role || "");
    var roleReactive = any(roleSrc, ["촉진", "발포", "가교", "reactive", "plasticizer"]);
    var roleSurface = any(roleSrc, ["표면", "코팅", "개질", "치밀", "방수", "흡수저감"]);
    if (riskHigh) {
      if (toneKey === "aggressive" && hasAlt) return "replace";
      if (toneKey === "balanced" && hasAlt) return "replace";
      return "decrease";
    }
    if (toneKey === "conservative" && roleReactive) return "decrease";
    if (toneKey === "aggressive" && roleSurface) return "increase";
    if (toneKey === "conservative") return "increase";
    if (toneKey === "aggressive") return hasAlt ? "replace" : "increase";
    return "increase";
  }
  function variantDirectionText(row, toneKey) {
    var kind = variantDirectionForTone(row, toneKey);
    var range = parseRangeHint(row.rangeText);
    if (kind === "replace") {
      var alt = (row.alternatives && row.alternatives[0]) ? row.alternatives[0] : "대체 후보";
      return { kind: kind, text: "치환: '" + row.label + "' 일부를 '" + alt + "'로 부분 치환" };
    }
    if (kind === "decrease") {
      return { kind: kind, text: "감소: '" + row.label + "' 투입량을 기존 대비 보수적으로 감량" };
    }
    if (range) {
      var mid = (range.min + range.max) / 2;
      if (toneKey === "conservative") {
        return { kind: kind, text: "증가: 권장 하단(" + range.min.toFixed(1) + "~" + mid.toFixed(1) + ")부터 단계 증량" };
      }
      if (toneKey === "aggressive") {
        return { kind: kind, text: "증가: 권장 상단(" + mid.toFixed(1) + "~" + range.max.toFixed(1) + ") 구간까지 검토" };
      }
    }
    return { kind: kind, text: "증가: '" + row.label + "' 소량 증량 후 물성 변화를 확인" };
  }
  function variantToneDefs() {
    return [
      { key: "conservative", name: "보수안", note: "리스크 완화 중심", bias: -1 },
      { key: "balanced", name: "균형안", note: "성능/리스크 균형", bias: 0 },
      { key: "aggressive", name: "공격안", note: "성능 향상 우선", bias: 1 },
    ];
  }
  function variantCandidateScore(row) {
    var score = recommendationTierRank(row.recommendationTier) * 120;
    score += Number(row.evidenceSuccess || 0) * 8;
    score += Number(row.evidenceUsage || 0) * 2;
    score -= diffRank(row.difficulty) * 6;
    if (any(row.role, ["방수", "치밀", "표면", "개질", "보강", "강화", "안정"])) score += 7;
    if (any(row.role, ["촉진", "발포", "가소", "plasticizer", "foaming"])) score -= 2;
    if (any(row.risk, ["위험", "주의", "저하", "warning", "failure", "crack"])) score -= 14;
    if (any(row.expected, ["향상", "강화", "개선", "increase", "boost"])) score += 8;
    return score;
  }
  function variantCoreRows(sortedRows, toneKey) {
    if (!sortedRows.length) return [];
    var rows = sortedRows.slice();
    var stable = rows.find(function (x) {
      return !any(x.risk, ["위험", "주의", "저하", "warning", "failure"]) && x.difficulty !== "높음";
    }) || rows[0];
    var highImpact = rows[0];
    if (toneKey === "conservative") {
      return [stable];
    }
    if (toneKey === "balanced") {
      var second = rows.find(function (x) { return x.label !== stable.label; });
      return second ? [stable, second] : [stable];
    }
    var risky = rows.find(function (x) {
      return x.label !== highImpact.label && (x.difficulty === "높음" || any(x.risk, ["주의", "위험", "warning"]));
    });
    if (!risky) risky = rows.find(function (x) { return x.label !== highImpact.label; });
    return risky ? [highImpact, risky] : [highImpact];
  }
  function buildExperimentVariants(opts) {
    var inputRows = Array.isArray(opts && opts.candidates) ? opts.candidates : [];
    var targetProperty = String((opts && opts.targetProperty) || "").trim() || "핵심 물성";
    var sourceLabel = String((opts && opts.sourceLabel) || "");
    var goalLabel = String((opts && opts.goalLabel) || targetProperty);
    var seen = {};
    var candidates = inputRows.map(function (x) {
      return normalizeVariantCandidate(x, goalLabel);
    }).filter(function (x) {
      if (!x || !x.label) return false;
      var key = String(x.materialId || x.label).toLowerCase();
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    });
    if (!candidates.length) return [];
    candidates.sort(function (a, b) {
      var bs = variantCandidateScore(b);
      var as = variantCandidateScore(a);
      if (bs !== as) return bs - as;
      return a.label.localeCompare(b.label);
    });
    var tones = variantToneDefs();
    if (candidates.length < 2) tones = tones.slice(0, 2);
    var variants = tones.map(function (tone) {
      var core = variantCoreRows(candidates, tone.key);
      if (!core.length) return null;
      var directions = core.map(function (row) { return variantDirectionText(row, tone.key); });
      var baseRank = 0;
      core.forEach(function (row) {
        baseRank = Math.max(baseRank, diffRank(row.difficulty));
      });
      var variantDiff = diffLabel(baseRank + tone.bias);
      var first = core[0];
      var coreLabels = core.map(function (x) { return x.label; }).slice(0, 2);
      var evidenceSum = core.reduce(function (acc, row) { return acc + Number(row.evidenceSuccess || 0); }, 0);
      var directionKinds = [];
      directions.forEach(function (d) {
        if (directionKinds.indexOf(d.kind) < 0) directionKinds.push(d.kind);
      });
      var directionLabel = directionKinds.map(function (k) { return variantDirectionLabel(k); }).join(" / ");
      var why1 = targetProperty + " 목표에서 '" + coreLabels.join(" + ") + "'를 우선 검토";
      var why2 = "근거: 성공 레시피 " + evidenceSum + "건, 방향 " + (directionLabel || "증가");
      var benefit = compactList(core.map(function (x) { return x.expected; }), 2).join(" / ") || "목표 물성 향상 가능성";
      var risk = compactList(core.map(function (x) { return x.risk; }), 2).join(" / ") || "공정 조건에 따라 변동 가능";
      var actionWord = "소량 도입";
      if (directionKinds.indexOf("replace") >= 0) actionWord = "부분 치환";
      else if (directionKinds.indexOf("decrease") >= 0 && directionKinds.indexOf("increase") < 0) actionWord = "감량";
      var startLine = "기존 배합에서 " + first.label + "를 " + actionWord + "한 " + tone.name + "으로 " + targetProperty + "부터 확인";
      var testPoint = tidyDisplayText(first.reviewPoint || first.expected, "흡수율/표면 상태를 먼저 기록");
      var code = norm(opts.baseCode || "");
      if (!code) {
        for (var i = 0; i < core.length; i += 1) {
          if (core[i].codes && core[i].codes.length) {
            code = core[i].codes[0];
            break;
          }
        }
      }
      return {
        key: tone.key,
        name: tone.name,
        targetProperty: targetProperty,
        sourceLabel: sourceLabel,
        coreRows: core,
        coreLabels: coreLabels,
        whyLines: [why1, why2],
        expectedBenefit: benefit,
        expectedRisk: risk,
        difficulty: variantDiff,
        directions: directions,
        directionLabel: directionLabel || "증가",
        startLine: tidyDisplayText(startLine, tone.name + " 시작"),
        testPoint: testPoint,
        baseCode: code,
      };
    }).filter(Boolean);
    return variants.slice(0, 3);
  }
  function variantPrefillPayload(variant, code, extra) {
    if (!variant) return null;
    var recipe = by(norm(code || variant.baseCode || ""));
    var reproPack = recipeReproPack(recipe);
    var first = variant.coreRows && variant.coreRows.length ? variant.coreRows[0] : null;
    var out = {
      ts: Date.now(),
      code: norm(code || variant.baseCode || ""),
      variantName: variant.name,
      variantTargetProperty: variant.targetProperty || "",
      variantCoreAdditives: (variant.coreLabels || []).slice(0, 2),
      variantReasonLines: (variant.whyLines || []).slice(0, 2),
      variantExpectedBenefit: variant.expectedBenefit || "",
      variantExpectedRisk: variant.expectedRisk || "",
      variantDifficulty: variant.difficulty || "보통",
      variantDirections: (variant.directions || []).map(function (x) { return x.text; }).slice(0, 3),
      variantDirectionLabel: variant.directionLabel || "",
      variantStartLine: variant.startLine || "",
      variantTestPoint: variant.testPoint || "",
      variantSourceLabel: String((extra && extra.sourceLabel) || variant.sourceLabel || ""),
      baseRecipeCode: norm(code || variant.baseCode || ""),
      reproStatus: reproPack.statusKey || "not_convertible",
      oneKgBatchTable: (reproPack.rows || []).map(function (x) {
        return {
          name: x.name || "-",
          ratioText: x.ratioText || "-",
          grams: Number(x.grams || 0),
          note: x.note || "-",
        };
      }),
      rawFormulaSummary: (reproPack.rawSummary || []).slice(0, 6),
      processSteps: (reproPack.processSteps || []).slice(0, 12),
      reproWarnings: (reproPack.warnings || []).slice(0, 8),
    };
    if (first) {
      out.materialId = first.materialId || "";
      out.materialLabel = first.label || "";
      out.role = first.role || "";
      out.expected = first.expected || "";
      out.risk = first.risk || "";
      out.rangeText = first.rangeText || "";
      out.reviewPoint = first.reviewPoint || "";
      out.difficulty = first.difficulty || "보통";
      out.recommendationTier = first.recommendationTier || "bronze";
      out.recommendationTierLabel = first.recommendationTierLabel || recommendationTierLabel(first.recommendationTier || "bronze");
      out.alternatives = (first.alternatives || []).slice(0, 3);
      out.reason1 = out.variantReasonLines[0] || "";
      out.reason2 = out.variantReasonLines[1] || "";
      out.reason3 = out.variantExpectedRisk || first.risk || "";
    }
    return out;
  }
  function variantCardsHtml(variants, actionAttr) {
    if (!variants.length) return '<div class="empty-row">생성 가능한 후보안이 없습니다.</div>';
    return '<div class="variant-grid">' + variants.map(function (v, idx) {
      var directionText = tidyDisplayText(v.directionLabel || (v.directions || []).map(function (d) { return variantDirectionLabel(d.kind); }).join(" / "), "-");
      var startLine = tidyDisplayText(v.startLine, "");
      var testPoint = tidyDisplayText(v.testPoint, "소량 사전 테스트");
      var actionBtn = actionAttr
        ? "<button class='ghost-btn start-link' " + actionAttr + "='" + esc(String(idx)) + "'>이 후보안으로 실험 착수</button>"
        : "";
      return "<article class='variant-card'><div class='recipe-head'><span class='chip'>" + esc(v.name) + "</span><span class='chip'>" + esc(v.difficulty) + "</span></div>"
        + "<p class='property-summary'><strong>목표 물성:</strong> " + esc(v.targetProperty || "-") + "</p>"
        + "<p class='property-summary'><strong>핵심 추가 배합물질:</strong> " + esc((v.coreLabels || []).slice(0, 2).join(", ") || "-") + "</p>"
        + "<p class='property-summary'><strong>증가/감소/치환 방향:</strong> " + esc(directionText) + "</p>"
        + "<p class='recommend-reason reason-two-line'><strong>제안 근거:</strong> " + esc((v.whyLines || [])[0] || "-") + "</p>"
        + "<p class='recommend-reason reason-two-line'>" + esc((v.whyLines || [])[1] || "-") + "</p>"
        + "<p class='property-summary'><strong>예상 장점:</strong> " + esc(v.expectedBenefit || "-") + "</p>"
        + "<p class='property-summary'><strong>예상 리스크:</strong> " + esc(v.expectedRisk || "-") + "</p>"
        + "<p class='property-summary'><strong>실험 시작 난이도:</strong> " + esc(v.difficulty || "보통") + "</p>"
        + "<p class='property-summary'><strong>1차 테스트 권장 포인트:</strong> " + esc(testPoint) + "</p>"
        + (startLine ? ("<div class='warning-box'><strong>실험 시작 문장</strong><p>" + esc(startLine) + "</p></div>") : "")
        + "<details class='card-more'><summary>더보기</summary><span class='additive-card-meta'>변경 포인트: " + esc((v.directions || []).map(function (d) { return d.text; }).slice(0, 2).join(" / ") || "-") + "</span></details>"
        + "<div class='card-actions compact-actions'>" + actionBtn + "</div></article>";
    }).join("") + "</div>";
  }
  function additiveStudioRecommend(input) {
    var goalDefs = input.goalLabels.map(function (label) {
      return materialGoalDefByLabel(label);
    }).filter(Boolean);
    var targetTerms = splitTokens(input.targetProduct || "").map(function (x) { return x.toLowerCase(); });
    var binderDef = studioBinderFamilies().find(function (x) { return x.key === input.binderFamily; }) || studioBinderFamilies()[0];
    var consideredMap = {};
    (input.consideredIds || []).forEach(function (id) { consideredMap[id] = true; });
    var out = M.map(function (m) {
      if (!isAdditiveMaterial(m)) return null;
      var recipes = recipesByMaterial(m.materialId, 6);
      if (!recipes.length) return null;
      var evidence = materialEvidenceSummary(m.materialId);
      var scorePack = additiveBestGoalBreakdown(m, goalDefs);
      var score = scorePack ? scorePack.breakdown.total : 0;
      var directHits = scorePack ? scorePack.breakdown.directHits : [];
      var roleHits = scorePack ? scorePack.breakdown.roleHits : [];
      var termHits = 0;
      targetTerms.forEach(function (t) {
        if (t && m.searchBlob.indexOf(t) >= 0) termHits += 1;
      });
      score += Math.min(10, termHits * 2);
      var binderInfo = materialBinderMatch(m, binderDef);
      score += binderInfo.score;
      score += Math.min(16, (evidence.success || 0) * 3);
      score -= Math.min(18, (evidence.failure || 0) * 4);
      if (consideredMap[m.materialId]) score -= 5;
      if ((input.consideredIds || []).length) {
        var cooccur = 0;
        input.consideredIds.forEach(function (cid) {
          var found = recipes.some(function (r) {
            return (r.materialHits || []).some(function (h) { return h.materialId === cid; });
          });
          if (found) cooccur += 1;
        });
        score += Math.min(8, cooccur * 2);
      }
      if (any(m.effectsRisks, ["리스크", "주의", "위험", "저하", "risk", "warning"])) score -= 4;
      var linked = recipes.slice(0, 3);
      var expected = materialExpectedChangeText(m, scorePack ? scorePack.goal : (goalDefs[0] || null));
      var risk = materialRiskText(m);
      var alternatives = alternativeMaterials(m.materialId, 2).map(function (x) { return materialDisplayLabel(x); });
      var rangeText = materialFormulationRangeText(m);
      var avoidWhen = materialAvoidWhenText(m, goalDefs);
      var reviewPoint = materialReviewPointText(m);
      var difficulty = materialExperimentDifficulty(m, risk, binderInfo.level, rangeText);
      var fitLine = additiveFitLine(materialDisplayLabel(m), scorePack);
      var reason1 = fitLine;
      var reason2 = "바인더 적합: " + binderInfo.line + " | 배합 범위: " + rangeText;
      var reason3 = "피해야 할 조건: " + avoidWhen;
      var tier = additiveRecommendationTier(scorePack, binderInfo, evidence);
      var evidenceObj = {
        mechanism: fitLine,
        role: materialRoleText(m),
        risk: risk,
      };
      return {
        material: m,
        score: score,
        recommendationTier: tier,
        strengthLabel: additiveRecommendationTierLabel(tier),
        recommendation: {
          tier: tier,
          evidence: evidenceObj,
        },
        evidence: evidenceObj,
        groupKey: studioGroupKeyForMaterial(m),
        roleText: materialRoleText(m),
        expected: expected,
        risk: risk,
        avoidWhen: avoidWhen,
        binderFit: binderInfo.line,
        binderLevel: binderInfo.level,
        rangeText: rangeText,
        reviewPoint: reviewPoint,
        difficulty: difficulty,
        whyFit: fitLine,
        evidenceSuccess: evidence.success || 0,
        evidenceFailure: evidence.failure || 0,
        evidenceUsage: evidence.usage || 0,
        directHits: directHits,
        roleHits: roleHits,
        bucket: tier === "gold" ? "top" : "extended",
        alternatives: alternatives,
        recipes: linked,
        reason1: reason1,
        reason2: reason2,
        reason3: reason3,
      };
    }).filter(Boolean).sort(function (a, b) {
      var tr = recommendationTierRank(b.recommendationTier) - recommendationTierRank(a.recommendationTier);
      if (tr !== 0) return tr;
      if (b.score !== a.score) return b.score - a.score;
      if (b.evidenceSuccess !== a.evidenceSuccess) return b.evidenceSuccess - a.evidenceSuccess;
      return materialDisplayLabel(a.material).localeCompare(materialDisplayLabel(b.material));
    });
    var seen = {};
    var dedup = [];
    out.forEach(function (x) {
      if (seen[x.material.materialId]) return;
      seen[x.material.materialId] = true;
      dedup.push(x);
    });
    var gold = dedup.filter(function (x) { return x.recommendationTier === "gold"; }).slice(0, 5);
    var goldMap = {};
    gold.forEach(function (x) { goldMap[x.material.materialId] = true; x.bucket = "top"; x.recommendationTier = "gold"; });
    var silver = dedup.filter(function (x) {
      return x.recommendationTier === "silver" && !goldMap[x.material.materialId];
    }).slice(0, 15);
    var used = {};
    gold.concat(silver).forEach(function (x) { used[x.material.materialId] = true; });
    silver.forEach(function (x) { x.bucket = "extended"; x.recommendationTier = "silver"; });
    var bronze = dedup.filter(function (x) { return !used[x.material.materialId]; });
    bronze.forEach(function (x) { x.bucket = "extended"; x.recommendationTier = "bronze"; });
    return gold.concat(silver).concat(bronze).slice(0, 60);
  }
  function additiveStudio() {
    var rt = document.querySelector("[data-additive-studio-root]");
    if (!rt) return;
    var form = rt.querySelector("[data-studio-form]");
    var productInput = rt.querySelector("[data-studio-target-product]");
    var binderSelect = rt.querySelector("[data-studio-binder-family]");
    var goalTarget = rt.querySelector("[data-studio-goal-options]");
    var consideredTarget = rt.querySelector("[data-studio-considered-list]");
    var topTarget = rt.querySelector("[data-studio-top-list]");
    var groupTarget = rt.querySelector("[data-studio-group-list]");
    var variantTarget = rt.querySelector("[data-studio-variant-list]");
    var binderDefs = studioBinderFamilies();
    binderSelect.innerHTML = binderDefs.map(function (x) {
      return '<option value="' + esc(x.key) + '">' + esc(x.label) + "</option>";
    }).join("");
    var goalDefs = materialGoalDefs();
    goalTarget.innerHTML = goalDefs.map(function (d) {
      return '<label class="option-row"><input type="checkbox" name="studioGoal" value="' + esc(d.label) + '"><span>' + esc(d.label) + "</span></label>";
    }).join("");
    var materialCategoryDefs = [
      { key: "binders", label: "Binders" },
      { key: "activators", label: "Activators" },
      { key: "fillers", label: "Fillers" },
      { key: "fibers", label: "Fibers" },
      { key: "bio_materials", label: "Bio materials" },
      { key: "additives", label: "Additives" },
    ];
    function studioMaterialCategory(m) {
      var rawFacets = Array.isArray(m && m.facets) ? m.facets : [];
      var facets = rawFacets.map(function (x) { return String(x || "").toLowerCase(); });
      var blob = String((m && m.searchBlob) || "").toLowerCase();
      if (any(blob, ["binder", "metakaolin", "fly ash", "slag", "cement", "바인더", "메타카올린", "슬래그", "플라이애시"])) return "binders";
      if (any(blob, ["activator", "naoh", "koh", "silicate", "활성화", "수산화", "규산"])) return "activators";
      if (facets.indexOf("fiber") >= 0 || any(blob, ["fiber", "섬유", "reinforcement"])) return "fibers";
      if (facets.indexOf("bio_hybrid") >= 0 || any(blob, ["bio", "biomass", "plant", "바이오", "식물"])) return "bio_materials";
      if (facets.indexOf("functional_inorganic") >= 0 || facets.indexOf("hardness") >= 0 || any(blob, ["filler", "powder", "ash", "충진", "필러"])) return "fillers";
      return "additives";
    }
    var consideredBase = M.slice().sort(function (a, b) {
      var au = MU[a.materialId] || 0;
      var bu = MU[b.materialId] || 0;
      if (bu !== au) return bu - au;
      return materialDisplayLabel(a).localeCompare(materialDisplayLabel(b));
    }).slice(0, 120).map(function (m) { return { material: m }; });
    var consideredGroups = materialCategoryDefs.map(function (g) {
      return {
        key: g.key,
        label: g.label,
        items: consideredBase.filter(function (x) { return studioMaterialCategory(x.material) === g.key; }),
      };
    });
    consideredTarget.innerHTML = consideredGroups.map(function (g) {
      if (!g.items.length) return "";
      return '<article class="material-group-card material-category" data-material-category="' + esc(g.key) + '"><header class="material-group-head"><h4>' + esc(g.label) + '</h4><span>' + esc(String(g.items.length)) + '개</span></header><div class="material-group-list material-grid">' + g.items.map(function (x) {
        var m = x.material;
        return '<label class="option-row material-option material-option-tile"><input type="checkbox" name="studioConsidered" value="' + esc(m.materialId) + '"><span><strong>' + esc(materialDisplayLabel(m)) + '</strong><small class="material-role">' + esc(materialRoleSnippet(m)) + "</small></span></label>";
      }).join("") + "</div></article>";
    }).join("");
    var categoryTabs = Array.from(rt.querySelectorAll("[data-material-tab]"));
    function setActiveCategory(cat) {
      categoryTabs.forEach(function (tab) {
        tab.classList.toggle("is-active", tab.getAttribute("data-material-tab") === cat);
      });
      Array.from(consideredTarget.querySelectorAll("[data-material-category]")).forEach(function (card) {
        var show = card.getAttribute("data-material-category") === cat;
        card.style.display = show ? "" : "none";
      });
    }
    categoryTabs.forEach(function (tab, idx) {
      tab.addEventListener("click", function () {
        setActiveCategory(tab.getAttribute("data-material-tab") || "");
      });
      if (idx === 0) setActiveCategory(tab.getAttribute("data-material-tab") || "");
    });
    var anyVisibleCategory = Array.from(consideredTarget.querySelectorAll("[data-material-category]")).find(function (card) {
      return card.style.display !== "none";
    });
    if (!anyVisibleCategory) {
      var fallback = consideredTarget.querySelector("[data-material-category]");
      if (fallback) setActiveCategory(fallback.getAttribute("data-material-category") || "");
    }
    function selectedGoals() {
      return Array.from(rt.querySelectorAll('input[name="studioGoal"]:checked')).map(function (x) { return x.value; }).slice(0, 3);
    }
    function selectedConsidered() {
      return Array.from(rt.querySelectorAll('input[name="studioConsidered"]:checked')).map(function (x) { return x.value; });
    }
    function studioCompareContext(item, input) {
      var firstGoal = input.goalLabels.length ? input.goalLabels[0] : "";
      return {
        source: "additive-studio",
        sourceLabel: "Additive Studio",
        materialId: item.material.materialId,
        materialLabel: materialDisplayLabel(item.material),
        role: item.roleText,
        expected: item.expected,
        risk: item.risk,
        recommendationTier: item.recommendationTier || "bronze",
        recommendationTierLabel: item.strengthLabel || additiveRecommendationTierLabel(item.recommendationTier || "bronze"),
        avoidWhen: item.avoidWhen || "",
        binderFit: item.binderFit || "",
        rangeText: item.rangeText || "",
        reviewPoint: item.reviewPoint || "",
        difficulty: item.difficulty || "보통",
        evidenceSuccess: Number(item.evidenceSuccess || 0),
        alternatives: item.alternatives.slice(0, 3),
        goalLabel: firstGoal,
        targetProduct: input.targetProduct || "",
      };
    }
    function resultLink(item, goals, input) {
      var q = new URLSearchParams();
      q.set("axis", "material");
      q.set("mode", "OR");
      q.set("materialIds", item.material.materialId);
      var g = goals.length ? materialGoalDefByLabel(goals[0]) : null;
      if (g) q.set("materialGoal", g.key);
      q.set("from", "additiveStudio");
      q.set("studioMaterialId", item.material.materialId);
      q.set("studioMaterial", materialDisplayLabel(item.material));
      q.set("studioRole", item.roleText);
      q.set("studioExpected", item.expected);
      q.set("studioRisk", item.risk);
      q.set("studioTier", item.recommendationTier || "bronze");
      if (item.alternatives.length) q.set("studioAlt", item.alternatives.slice(0, 3).join("|"));
      if (input.targetProduct) q.set("studioTargetProduct", input.targetProduct);
      return "./results.html?" + q.toString();
    }
    function renderResults(input, list) {
      var top = list.filter(function (x) { return x.recommendationTier === "gold"; }).slice(0, 5);
      if (!top.length) top = list.slice(0, 5);
      var topMap = {};
      top.forEach(function (x) { topMap[x.material.materialId] = true; });
      var silverRows = list.filter(function (x) {
        return x.recommendationTier === "silver" && !topMap[x.material.materialId];
      }).slice(0, 15);
      var used = {};
      top.concat(silverRows).forEach(function (x) { used[x.material.materialId] = true; });
      var bronzeRows = list.filter(function (x) { return !used[x.material.materialId]; });
      ctr(top.length);
      if (!top.length) {
        topTarget.innerHTML = '<div class="empty-row">추천 후보가 없습니다. 조건을 완화해 주세요.</div>';
      } else {
        topTarget.innerHTML = top.map(function (x, idx) {
          var linked = x.recipes[0] || null;
          var alt = x.alternatives.length ? x.alternatives.join(", ") : "대체 후보 탐색 필요";
          var tierKey = String(x.recommendationTier || (x.recommendation && x.recommendation.tier) || "bronze").toLowerCase();
          var tierLabel = x.strengthLabel || additiveRecommendationTierLabel(tierKey);
          var variantKey = String((x.material && x.material.materialId) || "") + "-" + String(idx + 1);
          var evidenceObj = recommendationEvidenceObject(
            x.recommendation && x.recommendation.evidence ? x.recommendation.evidence : x.evidence,
            {
              mechanism: x.whyFit || x.reason1,
              role: x.roleText,
              risk: x.risk,
            }
          );
          var recipeLinks = (x.recipes || []).map(function (r) {
            return '<a class="list-link" href="./detail.html?code=' + encodeURIComponent(r.code) + '"><strong>' + esc(r.code) + '</strong><span>' + esc(r.title) + "</span></a>";
          }).join("");
          var reproBadge = '<span class="badge-repro">' + esc(x.evidenceSuccess > 0 ? "근거 확보" : "근거 보강 필요") + "</span>";
          var headerExtras = '<div class="chip-row">' + reproBadge + '<span class="recommendation-tier ' + esc(recommendationTierClass(tierKey)) + '">' + esc(tierLabel) + "</span></div>";
          var bodyHtml = '<div class="card-section"><p class="property-summary"><strong>왜 맞는지:</strong> ' + esc(x.whyFit || x.reason1) + '</p><p class="property-summary"><strong>언제 피해야 하는지:</strong> ' + esc(x.avoidWhen || x.reason3) + '</p><p class="property-summary"><strong>바인더/활성화제 적합:</strong> ' + esc(x.binderFit || "-") + '</p><p class="property-summary"><strong>일반 배합 범위:</strong> ' + esc(x.rangeText || "-") + '</p><p class="property-summary"><strong>실험 시작 난이도:</strong> ' + esc(x.difficulty || "보통") + "</p></div>"
            + recommendationEvidenceBoxHtml(evidenceObj)
            + '<div class="warning-box card-section"><strong>실험 적용 힌트</strong><p>권장 역할: ' + esc(x.roleText || "-") + '</p><p>권장 검토 포인트: ' + esc(x.reviewPoint || "소량 사전 테스트") + '</p><p>예상 리스크: ' + esc(x.risk || "-") + '</p><p>대체 후보: ' + esc(alt) + "</p></div>"
            + '<p class="property-summary card-section"><strong>근거 레시피 수:</strong> 전체 ' + esc(String(x.evidenceUsage || x.recipes.length || 0)) + '건 / 성공 ' + esc(String(x.evidenceSuccess || 0)) + "건</p>";
          var actionsHtml = '<a class="ghost-btn" href="' + esc(resultLink(x, input.goalLabels, input)) + '">이 물질이 들어간 레시피 보기</a>'
            + '<button class="ghost-btn" data-studio-cmp="' + esc(linked ? linked.code : "") + '" data-studio-mid="' + esc(x.material.materialId) + '">비교 후보에 추가</button>'
            + '<button class="ghost-btn" data-studio-memo="' + esc(x.material.materialId) + '" data-studio-code="' + esc(linked ? linked.code : "") + '">실험 메모로 가져가기</button>'
            + '<button class="ghost-btn variant-btn" data-variant-btn="' + esc(variantKey) + '" data-variant-additive="' + esc(materialDisplayLabel(x.material)) + '" data-variant-range="' + esc(x.rangeText || "") + '">Create Variant</button>';
          var footerHtml = '<details class="card-more"><summary>더보기</summary><p class="additive-card-meta">' + esc(x.reason2 || "") + '</p><div class="link-list">' + recipeLinks + '</div></details><div class="variant-panel hidden" data-variant-panel><h4>추천 배합 시나리오</h4><div class="variant-grid" data-variant-grid></div></div>';
          return renderRecipeCard(x, {
            cardClass: "top5-card priority-card additive-top-card",
            recipeId: x.material.materialId,
            headerLabel: "Top " + String(idx + 1),
            title: materialDisplayLabel(x.material),
            scoreText: "Score: " + String(x.evidenceSuccess || 0),
            headerExtrasHtml: headerExtras,
            enableCompare: false,
            materials: [x.roleText, x.binderFit, x.rangeText].filter(Boolean).slice(0, 4),
            bodyHtml: bodyHtml,
            actionsHtml: actionsHtml,
            footerHtml: footerHtml,
            dataAttrs: {
              "data-material-id": x.material.materialId,
            },
          });
        }).join("");
      }
      var bySilver = {};
      studioGroupDefs().forEach(function (g) { bySilver[g.key] = []; });
      silverRows.forEach(function (x) {
        if (!bySilver[x.groupKey]) bySilver[x.groupKey] = [];
        bySilver[x.groupKey].push(x);
      });
      var byBronze = {};
      studioGroupDefs().forEach(function (g) { byBronze[g.key] = []; });
      bronzeRows.forEach(function (x) {
        if (!byBronze[x.groupKey]) byBronze[x.groupKey] = [];
        byBronze[x.groupKey].push(x);
      });
      function groupsHtmlFor(mapObj, limitPerGroup) {
        return studioGroupDefs().map(function (g) {
          var rows = (mapObj[g.key] || []).slice(0, limitPerGroup);
          if (!rows.length) {
            return '<article class="material-group-card"><header class="material-group-head"><h4>' + esc(g.label) + '</h4><span>0개</span></header><div class="empty-row">현재 조건에서 후보가 없습니다.</div></article>';
          }
          return '<article class="material-group-card"><header class="material-group-head"><h4>' + esc(g.label) + '</h4><span>' + esc(String(rows.length)) + '개</span></header><div class="link-list">' + rows.map(function (x) {
            var linked = x.recipes[0] || null;
            return '<article class="list-link"><strong>' + esc(materialDisplayLabel(x.material)) + ' <em class="tier-chip">' + esc(x.strengthLabel || additiveRecommendationTierLabel(x.recommendationTier || "bronze")) + '</em></strong><span>왜 맞는지: ' + esc(x.whyFit || x.reason1) + '</span><span class="additive-card-meta">피해야 할 조건: ' + esc(x.avoidWhen || x.reason3) + '</span><details class="card-more"><summary>더보기</summary><span class="additive-card-meta">바인더 적합: ' + esc(x.binderFit || "-") + '</span><span class="additive-card-meta">배합 범위: ' + esc(x.rangeText || "-") + '</span><span class="additive-card-meta">난이도: ' + esc(x.difficulty || "보통") + " | 성공 근거: " + esc(String(x.evidenceSuccess || 0)) + "건</span></details><div class='card-actions compact-actions'><a class='ghost-btn' href='" + esc(resultLink(x, input.goalLabels, input)) + "'>레시피 보기</a><button class='ghost-btn' data-studio-cmp='" + esc(linked ? linked.code : "") + "' data-studio-mid='" + esc(x.material.materialId) + "'>비교 추가</button></div></article>";
          }).join("") + "</div></article>";
        }).join("");
      }
      var silverHtml = groupsHtmlFor(bySilver, 3);
      var bronzeHtml = groupsHtmlFor(byBronze, 2);
      groupTarget.innerHTML =
        '<h3 class="subtle-title">B. 대체/보조/확장 후보 보기</h3>'
        + '<details class="material-expand-block"><summary>Silver 후보 보기 (' + esc(String(silverRows.length)) + '개)</summary><div class="studio-group-grid">' + silverHtml + "</div></details>"
        + '<details class="material-expand-block"><summary>Bronze 확장 후보 보기 (' + esc(String(bronzeRows.length)) + '개)</summary><div class="studio-group-grid">' + bronzeHtml + "</div></details>";
      var variants = buildExperimentVariants({
        sourceLabel: "Additive Studio",
        targetProperty: input.goalLabels.join(", ") || "핵심 물성",
        goalLabel: input.goalLabels[0] || "",
        targetProduct: input.targetProduct || "",
        candidates: top.concat(silverRows).slice(0, 12),
      });
      if (variantTarget) {
        variantTarget.innerHTML = variantCardsHtml(variants, "data-studio-variant");
      }
      function bindActions(root) {
        root.querySelectorAll("[data-studio-cmp]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            var code = btn.getAttribute("data-studio-cmp");
            var materialId = btn.getAttribute("data-studio-mid") || "";
            var row = list.find(function (x) { return x.material.materialId === materialId; }) || null;
            var ctx = row ? studioCompareContext(row, input) : null;
            if (!code) { alert("연결 가능한 레시피가 없습니다."); return; }
            alert(cmpA(code, ctx));
          });
        });
        root.querySelectorAll("[data-studio-memo]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            var mid = btn.getAttribute("data-studio-memo");
            var code = btn.getAttribute("data-studio-code") || "";
            var row = list.find(function (x) { return x.material.materialId === mid; });
            if (!row) return;
            jset(K.expPrefill, {
              ts: Date.now(),
              code: code,
              materialId: row.material.materialId,
              materialLabel: materialDisplayLabel(row.material),
              recommendationTier: row.recommendationTier || "bronze",
              recommendationTierLabel: row.strengthLabel || additiveRecommendationTierLabel(row.recommendationTier || "bronze"),
              role: row.roleText,
              expected: row.expected,
              risk: row.risk,
              avoidWhen: row.avoidWhen || "",
              binderFit: row.binderFit || "",
              rangeText: row.rangeText || "",
              reviewPoint: row.reviewPoint || "",
              difficulty: row.difficulty || "보통",
              evidenceSuccess: Number(row.evidenceSuccess || 0),
              alternatives: row.alternatives.slice(0, 3),
              reason1: row.reason1,
              reason2: row.reason2,
              reason3: row.reason3,
            });
            var nextUrl = "./experiment-log.html";
            if (code) {
              nextUrl += "?code=" + encodeURIComponent(code);
            }
            location.href = nextUrl;
          });
        });
      }
      bindActions(topTarget);
      bindActions(groupTarget);
      bindVariantGenerator(topTarget);
      if (variantTarget) {
        variantTarget.querySelectorAll("[data-studio-variant]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            var idx = Number(btn.getAttribute("data-studio-variant"));
            if (!(idx >= 0)) return;
            var variant = variants[idx];
            if (!variant) return;
            var code = norm(variant.baseCode || "");
            if (!code && top.length && top[0].recipes && top[0].recipes.length) {
              code = norm(top[0].recipes[0].code);
            }
            var payload = variantPrefillPayload(variant, code, { sourceLabel: "Additive Studio" });
            if (!payload) return;
            jset(K.expPrefill, payload);
            var nextUrl = "./experiment-log.html";
            if (payload.code) nextUrl += "?code=" + encodeURIComponent(payload.code);
            location.href = nextUrl;
          });
        });
      }
    }
    goalTarget.addEventListener("change", function (ev) {
      var selected = selectedGoals();
      if (selected.length > 3 && ev.target && ev.target.checked) {
        ev.target.checked = false;
      }
    });
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var selectedBinder = binderDefs.find(function (x) { return x.key === (binderSelect.value || ""); }) || binderDefs[0];
      var input = {
        targetProduct: (productInput.value || "").trim(),
        goalLabels: selectedGoals(),
        binderFamily: binderSelect.value || "",
        binderLabel: selectedBinder.label || "",
        consideredIds: selectedConsidered(),
      };
      var list = additiveStudioRecommend(input);
      renderResults(input, list);
    });
  }
  function materialContext(s) {
    var terms = [];
    function addTerms(text) {
      String(text || "").toLowerCase().split(/[^a-z0-9가-힣]+/).forEach(function (t) {
        if (t.length >= 2) terms.push(t);
      });
    }
    (s.targetProduct || []).forEach(addTerms);
    (s.targetProperty || []).forEach(addTerms);
    var goalDef = materialGoalDefByKey(s.materialGoal || "");
    if (goalDef) goalDef.keywords.forEach(addTerms);
    addTerms(s.keyword || "");
    addTerms(s.aiQuery || "");
    var uniq = [];
    var seen = {};
    terms.forEach(function (t) {
      if (seen[t]) return;
      seen[t] = true;
      uniq.push(t);
    });
    var selectedMap = {};
    (s.materialIds || []).forEach(function (id) { selectedMap[id] = true; });
    var goalCandidates = materialCandidatesForGoal(s.materialGoal || "");
    var goalMap = {};
    goalCandidates.forEach(function (x) { goalMap[x.material.materialId] = x; });

    var candidates = M.map(function (m) {
      var score = 0;
      uniq.forEach(function (t) {
        if (m.searchBlob.indexOf(t) >= 0) score += 1;
      });
      if (goalMap[m.materialId]) score += 4 + goalMap[m.materialId].score;
      if (selectedMap[m.materialId]) score += 12;
      (s.materialFacet || []).forEach(function (f) {
        if (m.facets.indexOf(f) >= 0) score += 2;
      });
      return { material: m, score: score };
    }).filter(function (x) { return x.score > 0; })
      .sort(function (a, b) {
        if (b.score !== a.score) return b.score - a.score;
        return materialDisplayLabel(a.material).localeCompare(materialDisplayLabel(b.material));
      })
      .slice(0, 24);
    var byId = {};
    candidates.forEach(function (x) { byId[x.material.materialId] = x; });
    return { terms: uniq, candidates: candidates, byId: byId };
  }
  function recipeMaterialLinkCount(r, ctx) {
    if (!ctx || !ctx.candidates.length || !r.materialHits.length) return 0;
    var c = 0;
    r.materialHits.forEach(function (hit) {
      if (ctx.byId[hit.materialId]) c += 1;
    });
    return c;
  }
  function recipeMaterialSnippet(r, ctx) {
    var hits = (r.materialHits || []);
    if (!hits.length) return "";
    var selected = hits.slice(0, 2);
    if (ctx && ctx.candidates.length) {
      var linked = hits.filter(function (h) { return !!ctx.byId[h.materialId]; });
      if (linked.length) selected = linked.slice(0, 2);
    }
    return selected.map(function (h) {
      var role = h.roles || h.categoryTags || "";
      return h.standardName + (role ? " (" + role + ")" : "");
    }).join(", ");
  }
  function recipeAdditiveSnippet(r, ctx) {
    var hits = (r.materialHits || []).filter(function (h) {
      var m = MM[h.materialId];
      return !!(m && isAdditiveMaterial(m));
    });
    if (!hits.length) return "";
    var chosen = hits;
    if (ctx && ctx.candidates && ctx.candidates.length) {
      var idMap = {};
      ctx.candidates.forEach(function (x) { idMap[x.material.materialId] = true; });
      var linked = hits.filter(function (h) { return !!idMap[h.materialId]; });
      if (linked.length) chosen = linked;
    }
    return chosen.slice(0, 2).map(function (h) {
      var m = MM[h.materialId];
      var label = materialDisplayLabel(m || h);
      var facet = m ? additiveFacetLabel(materialPrimaryAdditiveFacet(m)) : "추가 물질";
      return label + " (" + facet + ")";
    }).join(", ");
  }
  function recipeAdditiveLinkCount(r, ctx) {
    var hits = (r.materialHits || []).filter(function (h) {
      var m = MM[h.materialId];
      return !!(m && isAdditiveMaterial(m));
    });
    if (!hits.length) return 0;
    if (!ctx || !ctx.candidates.length) return hits.length;
    var map = {};
    ctx.candidates.forEach(function (x) { map[x.material.materialId] = true; });
    var count = hits.filter(function (h) { return !!map[h.materialId]; }).length;
    return count || hits.length;
  }
  function recipePrimaryAdditive(r, ctx) {
    var hits = (r.materialHits || []).map(function (h) { return MM[h.materialId]; }).filter(Boolean)
      .filter(function (m) { return isAdditiveMaterial(m); });
    if (!hits.length) return null;
    if (ctx && ctx.candidates.length) {
      var map = {};
      ctx.candidates.forEach(function (x) { map[x.material.materialId] = x.score || 1; });
      hits.sort(function (a, b) {
        var as = map[a.materialId] || 0;
        var bs = map[b.materialId] || 0;
        if (bs !== as) return bs - as;
        return (MU[b.materialId] || 0) - (MU[a.materialId] || 0);
      });
    }
    return hits[0] || null;
  }
  function successScore(r) {
    var t = [r.outcome || "", r.outcomeReason || ""].join(" ").toLowerCase();
    if (any(t, ["성공", "success", "pass"])) return 16;
    if (any(t, ["보완", "개선", "pending", "partial"])) return 9;
    if (any(t, ["실패", "fail", "불량"])) return 3;
    return 7;
  }
  function infoCompletenessScore(r) {
    var s = 0;
    if (r.strictIsComplete) s += 12;
    else if (r.tier === "A") s += 9;
    else s += 5;
    if (has_repro_1kg(r)) s += 6;
    if ((r.processSopRaw || "").length >= 40) s += 4;
    if ((r.keyIngredientsRaw || r.ingredientsRaw || "").length >= 12) s += 3;
    return s;
  }
  function has_repro_1kg(r) {
    var pack = recipeReproPack(r);
    return pack.statusKey === "direct" || pack.statusKey === "convertible";
  }
  function topPriorityCompare(a, b, scoreMap) {
    var ba = scoreMap[a.code];
    var bb = scoreMap[b.code];
    if (bb.recommendationScore !== ba.recommendationScore) return bb.recommendationScore - ba.recommendationScore;
    var ra = reproPriority(a);
    var rb = reproPriority(b);
    if (rb !== ra) return rb - ra;
    if (bb.successScore !== ba.successScore) return bb.successScore - ba.successScore;
    var ta = targetFitScore(ba);
    var tb = targetFitScore(bb);
    if (tb !== ta) return tb - ta;
    if (bb.additiveLinks !== ba.additiveLinks) return bb.additiveLinks - ba.additiveLinks;
    if (bb.riskPenalty !== ba.riskPenalty) return bb.riskPenalty - ba.riskPenalty;
    if (bb.infoScore !== ba.infoScore) return bb.infoScore - ba.infoScore;
    if (bb.total !== ba.total) return bb.total - ba.total;
    return a.code.localeCompare(b.code);
  }
  function riskSignal(r) {
    return any(r.risks, ["실패", "주의", "균열", "리스크", "변동", "risk", "failure", "crack", "unstable"]);
  }
  function reproPriority(r) {
    if (r.tier === "A" && !r.promotedToA) return 3;
    if (r.tier === "A" && r.promotedToA) return 2;
    return 1;
  }
  function targetFitScore(bd) {
    return bd.productScore + bd.propertyScore + bd.materialScore + bd.keyIngredientScore;
  }
  function calculateRecipeScore(recipe, breakdown) {
    var r = recipe || {};
    var bd = breakdown || {};
    var score = 0;
    var reproducible = r.reproducible === true || (r.tier === "A" && has_repro_1kg(r));
    if (reproducible) score += 30;
    var successEvidence = typeof r.successEvidence === "boolean"
      ? r.successEvidence
      : ((Number(bd.successScore || 0) >= 12) || recipeOutcomeBucket(r) === "success");
    if (successEvidence) score += 25;
    var materialLinks = Number(
      r.materialLinks != null
        ? r.materialLinks
        : (bd.materialLinks != null ? bd.materialLinks : (r.materialHitCount || 0))
    );
    if (materialLinks > 0) score += materialLinks * 5;
    var additiveLinks = Number(
      r.additiveLinks != null
        ? r.additiveLinks
        : (bd.additiveLinks != null ? bd.additiveLinks : previewAdditives(r, null, 3).length)
    );
    if (additiveLinks > 0) score += additiveLinks * 5;
    var riskLevel = String(r.riskLevel || (bd.hasRisk ? "high" : "low")).toLowerCase();
    if (riskLevel === "high") score -= 15;
    var learnedRate = getRecipeSuccessRate(r.code || "");
    if (learnedRate != null) {
      if (learnedRate >= 80) score += 12;
      else if (learnedRate >= 60) score += 8;
      else if (learnedRate >= 40) score += 3;
      else score -= 8;
    }
    return Math.max(0, Math.round(score));
  }
  function recipeScoreValue(r, scoreMap) {
    if (!r) return 0;
    if (Number.isFinite(Number(r.score))) return Number(r.score);
    if (scoreMap && scoreMap[r.code] && Number.isFinite(Number(scoreMap[r.code].recommendationScore))) {
      return Number(scoreMap[r.code].recommendationScore);
    }
    return 0;
  }
  function recipeScoreLabel(r, scoreMap) {
    return String(Math.round(recipeScoreValue(r, scoreMap)));
  }
  function scoreBreakdown(r, s, matCtx) {
    var terms = queryTerms(s);
    var productMatch = s.targetProduct.indexOf(r.targetProduct) >= 0;
    var propertyMatch = s.targetProperty.indexOf(r.targetProperty) >= 0;
    var facetMatches = facetMatchCount(r, s);
    var keyMatches = keyIngredientMatchCount(r, terms);
    var materialLinks = recipeMaterialLinkCount(r, matCtx);
    var additiveLinks = recipeAdditiveLinkCount(r, matCtx);
    var succScore = successScore(r);
    var infoScore = infoCompletenessScore(r);
    var rs = riskSignal(r);

    var productScore = productMatch ? 28 : 0;
    var propertyScore = propertyMatch ? 28 : 0;
    var materialScore = Math.min(24, (facetMatches > 0 ? facetMatches * 6 : 0) + (materialLinks > 0 ? materialLinks * 6 : 0) + (additiveLinks > 0 ? additiveLinks * 8 : 0));
    var keyIngredientScore = keyMatches > 0 ? Math.min(24, 10 + keyMatches * 7) : 0;

    var statusScore = 0;
    if (r.tier === "A" && !r.promotedToA) statusScore = 22;
    else if (r.tier === "A" && r.promotedToA) statusScore = 16;
    else statusScore = 4;

    var reproScore = 0;
    if (r.tier === "A" && !r.promotedToA) reproScore = 18;
    else if (r.tier === "A" && r.promotedToA) reproScore = 10;
    else reproScore = 2;

    var riskPenalty = rs ? -18 : 0;
    var base = 12;
    var total = base + productScore + propertyScore + materialScore + keyIngredientScore + statusScore + reproScore + succScore + infoScore + riskPenalty;
    var recommendationScore = calculateRecipeScore(r, {
      successScore: succScore,
      materialLinks: materialLinks,
      additiveLinks: additiveLinks,
      hasRisk: rs,
    });

    return {
      total: total,
      recommendationScore: recommendationScore,
      productMatch: productMatch,
      propertyMatch: propertyMatch,
      facetMatches: facetMatches,
      materialLinks: materialLinks,
      additiveLinks: additiveLinks,
      keyMatches: keyMatches,
      productScore: productScore,
      propertyScore: propertyScore,
      materialScore: materialScore,
      keyIngredientScore: keyIngredientScore,
      statusScore: statusScore,
      reproScore: reproScore,
      successScore: succScore,
      infoScore: infoScore,
      riskPenalty: riskPenalty,
      hasRisk: rs,
    };
  }
  function reasonLines(r, s, bd, matCtx) {
    var points = [];
    if (bd.productMatch) points.push("목표제품 일치");
    if (bd.propertyMatch) points.push("목표물성 일치");
    if (bd.facetMatches > 0) points.push("원료 카테고리 " + bd.facetMatches + "개 일치");
    if (bd.materialLinks > 0) points.push("material master 연결 원료 " + bd.materialLinks + "건");
    if (bd.additiveLinks > 0) points.push("핵심 추가물질 연결 " + bd.additiveLinks + "건");
    if (bd.keyMatches > 0) points.push("핵심 원료 키워드 " + bd.keyMatches + "개 일치");
    if (bd.successScore >= 12) points.push("성공 근거 우수");
    else if (bd.successScore >= 8) points.push("성공/보완 근거 존재");
    if (bd.infoScore >= 16) points.push("정보 충실도 높음");
    if (r.tier === "A") points.push("A 등급");
    if (r.tier === "A") points.push("재현 가능 우선");
    if (bd.hasRisk) points.push("리스크 신호 감점");
    if (!points.length) points.push(r.tier === "A" ? "재현 우선 후보" : "참고 후보");
    var ms = recipeMaterialSnippet(r, matCtx);
    var as = recipeAdditiveSnippet(r, matCtx);
    var line1 = "추천점수 " + bd.total + " | " + points.slice(0, 3).join(", ");
    var line2 = bd.hasRisk
      ? "주의: 리스크 신호가 있어 상세 검토가 필요합니다."
      : (r.tier === "A" ? "재현 우선 + 목표 적합도 기준으로 상위 배치되었습니다." : "참고용 후보로 분류되어 대체/주의 영역에 우선 배치됩니다.");
    if (as) line2 += " | 핵심 추가 물질: " + as;
    if (ms) line2 += " | 원료 해석: " + ms;
    return { line1: line1, line2: line2 };
  }

  function qualityLabel(r) {
    if (r.tier === "A") return "A: 재현 가능";
    return "B: 참고용 / 재현 전 검토 필요";
  }
  function qualityChips(r) {
    if (r.tier === "A") return '<span class="chip">A | 재현 가능</span>';
    return '<span class="chip chip-warning">B | 참고용</span><span class="chip chip-warning">재현 전 검토 필요</span>';
  }

  function rec(rt, s, fr, pRows, scoreMap, matCtx, shortlistCtx, shortlistMetaByCode) {
    var t = rt.querySelector("[data-recommend-root]");
    if (!t) return;
    if (!fr.length) { t.innerHTML = '<div class="empty-row">추천 가능한 레시피가 없습니다.</div>'; return; }
    function bd(r) { return scoreMap[r.code] || scoreBreakdown(r, s, matCtx); }
    function shortlistMeta(r) {
      if (!shortlistMetaByCode) return null;
      return shortlistMetaByCode[r.code] || null;
    }
    function evidenceChips(r) {
      var sm = shortlistMeta(r);
      if (sm && sm.chips && sm.chips.length) return sm.chips.slice(0, 4);
      var b = bd(r);
      var goalLabel = (s.materialGoal ? ((materialGoalDefByKey(s.materialGoal) || {}).label || "목표 물성") : (r.targetProperty || "목표 물성"));
      var goalFit = targetFitScore(b) >= 42 ? (goalLabel + " 높음") : (targetFitScore(b) >= 24 ? (goalLabel + " 보통") : (goalLabel + " 확인필요"));
      var addScore = b.additiveLinks >= 2 ? "Gold 물질 기여 높음" : (b.additiveLinks >= 1 ? "Gold 물질 기여 보통" : "Gold 물질 기여 점검");
      return [recipeOutcomeLabel(r), shortlistReproLabel(r), goalFit, addScore];
    }
    function reasonLine(r) {
      var sm = shortlistMeta(r);
      if (sm && sm.line) return sm.line;
      var why = reasonLines(r, s, bd(r), matCtx);
      return why.line1 || "정렬 근거 확인 필요";
    }
    function cardRows(rows, tone) {
      if (!rows.length) return '<div class="empty-row">해당 후보가 없습니다.</div>';
      return rows.map(function (r) {
        var chips = evidenceChips(r);
        var codeLink = "./detail.html?code=" + encodeURIComponent(r.code);
        return '<article class="list-link ' + esc(tone) + '"><strong>' + esc(r.code) + " | " + esc(r.title) + '</strong><span class="recipe-score" title="' + esc(RECIPE_SCORE_TOOLTIP) + '">Score: ' + esc(recipeScoreLabel(r, scoreMap)) + '</span><span>' + esc(reasonLine(r)) + '</span><div class="chip-row">' + chips.map(function (x) { return "<span class='chip'>" + esc(x) + "</span>"; }).join("") + "</div><div class='card-actions compact-actions'><a class='ghost-btn' href='" + esc(codeLink) + "'>상세 보기</a><a class='ghost-btn start-link' href='./experiment-log.html?code=" + encodeURIComponent(r.code) + "'>실험 착수</a></div></article>";
      }).join("");
    }
    var sorted = fr.slice();
    var seen = {};
    var primary = sorted.slice(0, 3);
    primary.forEach(function (r) { seen[r.code] = true; });
    var alternatives = sorted.filter(function (r) { return !seen[r.code] && r.tier === "A"; }).slice(0, 3);
    alternatives.forEach(function (r) { seen[r.code] = true; });
    if (!alternatives.length) {
      alternatives = sorted.filter(function (r) { return !seen[r.code]; }).slice(0, 3);
      alternatives.forEach(function (r) { seen[r.code] = true; });
    }
    var cautions = sorted.filter(function (r) {
      if (seen[r.code]) return false;
      var b = bd(r);
      return r.tier !== "A" || b.hasRisk;
    }).slice(0, 3);
    if (!cautions.length) cautions = sorted.filter(function (r) { return !seen[r.code]; }).slice(0, 3);
    t.innerHTML = '<article class="panel"><h3 class="panel-title">먼저 재현할 후보</h3><p class="inline-note">상위 정렬 기준과 Gold 물질 근거를 우선 반영했습니다.</p><div class="link-list">' + cardRows(primary, "recommend-primary") + '</div></article>'
      + '<article class="panel"><h3 class="panel-title">대안 후보</h3><p class="inline-note">동일 목표 축에서 변수 비교가 쉬운 후보입니다.</p><div class="link-list">' + cardRows(alternatives, "recommend-alt") + '</div></article>'
      + '<article class="panel"><h3 class="panel-title">주의 필요 후보</h3><p class="inline-note">근거 부족/리스크 신호가 있어 보수 검토가 필요한 후보입니다.</p><div class="link-list">' + cardRows(cautions, "recommend-caution") + '</div></article>';
  }

  function variantCandidatesFromRows(rows, goalLabel, shortlistCtx) {
    var out = [];
    var seen = {};
    function pushMaterial(m, recipe) {
      if (!m || !isAdditiveMaterial(m)) return;
      var key = String(m.materialId || "").toLowerCase();
      if (!key || seen[key]) return;
      seen[key] = true;
      var evidence = materialEvidenceSummary(m.materialId);
      out.push({
        material: m,
        materialId: m.materialId,
        materialLabel: materialDisplayLabel(m),
        role: materialRoleText(m),
        expected: materialExpectedChangeText(m, null),
        risk: materialRiskText(m),
        difficulty: materialExperimentDifficulty(m, materialRiskText(m), "중립", materialFormulationRangeText(m)),
        rangeText: materialFormulationRangeText(m),
        reviewPoint: materialReviewPointText(m),
        recommendationTier: (shortlistCtx && shortlistCtx.materialId === m.materialId) ? "gold" : "silver",
        evidenceSuccess: Number(evidence.success || 0),
        evidenceUsage: Number(evidence.usage || 0),
        alternatives: alternativeMaterials(m.materialId, 2),
        goalLabel: goalLabel,
        recipes: recipe ? [{ code: recipe.code }] : [],
      });
    }
    (rows || []).slice(0, 6).forEach(function (r) {
      (r.materialHits || []).forEach(function (h) {
        pushMaterial(MM[h.materialId] || null, r);
      });
    });
    if (shortlistCtx && shortlistCtx.materialId && MM[shortlistCtx.materialId]) {
      pushMaterial(MM[shortlistCtx.materialId], rows[0] || null);
    }
    return out.slice(0, 12);
  }
  function bindPrimaryPickStart(root, attrName, picks, sourceTag) {
    if (!root || !picks || !picks.primary) return;
    root.querySelectorAll("[" + attrName + "]").forEach(function (a) {
      a.addEventListener("click", function () {
        var key = a.getAttribute(attrName) || "primary";
        var pick = key === "alternative" ? (picks.alternative || picks.primary) : picks.primary;
        if (!pick || !pick.recipe) return;
        saveLaunchContext({
          from: sourceTag || "primary-pick",
          code: pick.baseCode,
          title: pick.baseTitle,
          rank: key === "alternative" ? 2 : 1,
          line1: (pick.reasonLines || [])[0] || "",
          line2: (pick.reasonLines || [])[1] || "",
          keyIngredients: pick.recipe.keyIngredientsRaw || pick.recipe.ingredientsRaw || "",
          coreAdditives: pick.coreAdditives || [],
          goalLabel: pick.goalLabel || "",
          selectedMaterialId: pick.selectedMaterialId || "",
          selectedMaterialLabel: pick.selectedMaterialLabel || "",
          variantType: pick.variantType || "",
          variantDirection: pick.directionLabel || "",
          observationPoints: pick.observationPoints || [],
          stopSignals: pick.stopSignals || [],
        });
        var payload = primaryPickPrefillPayload(pick, sourceTag || "primary-pick");
        if (payload) jset(K.expPrefill, payload);
      });
    });
  }
  function renderExperimentStartPanel(target, topRows, s, scoreMap, matCtx, shortlistCtx, shortlistMetaByCode) {
    if (!target) return null;
    if (!topRows.length) {
      target.innerHTML = '<div class="empty-row">현재 조건에서 실험 착수 후보가 없습니다.</div>';
      return null;
    }
    var goalDef = materialGoalDefByKey(s.materialGoal || "");
    var goalLabel = goalDef ? goalDef.label : (topRows[0].targetProperty || "핵심 물성");
    var seed = variantCandidatesFromRows(topRows, goalLabel, shortlistCtx);
    var variants = buildExperimentVariants({
      sourceLabel: "Results",
      targetProperty: goalLabel,
      goalLabel: goalLabel,
      targetProduct: topRows[0].targetProduct || "",
      candidates: seed,
      baseCode: topRows[0].code,
    });
    var picks = primaryPickFromRows({
      rows: topRows,
      variants: variants,
      shortlistCtx: shortlistCtx || null,
      shortlistMetaByCode: shortlistMetaByCode || {},
      goalLabel: goalLabel,
      sourceLabel: "results-primary-pick",
      selectedMaterialId: shortlistCtx ? shortlistCtx.materialId : "",
      selectedMaterialLabel: shortlistCtx ? shortlistCtx.materialLabel : "",
      relatedCount: shortlistCtx ? shortlistCtx.relatedCount : 0,
      successCount: shortlistCtx ? shortlistCtx.successCount : 0,
      sparseHint: shortlistCtx ? shortlistCtx.sparseHint : "",
    });
    if (!picks || !picks.primary) {
      target.innerHTML = '<div class="empty-row">실험 시작안을 생성하지 못했습니다.</div>';
      return null;
    }
    var primaryHtml = primaryPickCardHtml(picks.primary, "is-primary", 'data-results-primary-start="primary"');
    var altHtml = picks.alternative
      ? ('<details class="card-more" open><summary>대안 1개 보기</summary>' + primaryPickCardHtml(picks.alternative, "is-alt", 'data-results-primary-start="alternative"') + "</details>")
      : "";
    target.innerHTML = '<section class="primary-pick-layer"><p class="start-panel-eyebrow">먼저 실험할 1안</p>' + primaryHtml + altHtml + "</section>";
    bindPrimaryPickStart(target, "data-results-primary-start", picks, "results-primary-pick");
    return picks;
  }

  function recipeQuickInsights(row) {
    var prop = String((row && row.targetProperty) || "").toLowerCase();
    var ing = String(((row && row.keyIngredientsRaw) || (row && row.ingredientsRaw) || "")).toLowerCase();
    var strength = "강도 검토";
    if (any(prop, ["고강도", "강도"])) strength = "강도 우선";
    else if (any(prop, ["유연성", "유연"])) strength = "강도-유연 균형";
    var density = "밀도 일반";
    if (any(prop, ["경량성", "경량"]) || any(ing, ["peroxide", "foaming", "aluminum powder", "eps"])) density = "저밀도 후보";
    else if (any(prop, ["단열성", "단열"])) density = "단열/밀도 균형";
    var durability = "내구성 점검";
    if (any(prop, ["내수", "내산", "난연", "내화", "내구", "표면경도"])) durability = "내구성 포커스";
    else if (any(ing, ["pdms", "silicone", "silane"])) durability = "표면 안정성";
    return { strength: strength, density: density, durability: durability };
  }

  function recipeQuickHtml(row) {
    var quick = recipeQuickInsights(row);
    return "<div class='recipe-quick'>"
      + "<span class='chip chip-strength'>" + esc(quick.strength) + "</span>"
      + "<span class='chip chip-density'>" + esc(quick.density) + "</span>"
      + "<span class='chip chip-durability'>" + esc(quick.durability) + "</span>"
      + "</div>";
  }

  function renderRecipeCard(recipe, opts) {
    var r = recipe || {};
    var o = opts && typeof opts === "object" ? opts : {};
    var cardClass = o.cardClass ? (" " + o.cardClass) : "";
    var rid = String(o.recipeId || r.code || r.id || "").trim();
    var title = String(o.title || r.title || r.name || r.code || "-");
    var scoreText = String(o.scoreText || "");
    var headLabel = String(o.headerLabel || "");
    var headerExtras = o.headerExtrasHtml || "";
    var materials = Array.isArray(o.materials) ? o.materials.slice(0, 8) : [];
    var materialTags = materials.length
      ? materials.map(function (m) { return "<span class='tag'>" + esc(m) + "</span>"; }).join("")
      : "";
    var summaryLines = Array.isArray(o.summaryLines) ? o.summaryLines.slice(0, 6) : [];
    var summaryHtml = summaryLines.map(function (line) {
      return "<p class='property-summary'>" + esc(line) + "</p>";
    }).join("");
    var bodyHtml = o.bodyHtml || "";
    var actionsHtml = o.actionsHtml || "";
    var footerHtml = o.footerHtml || "";
    var dataAttrs = "";
    if (o.dataAttrs && typeof o.dataAttrs === "object") {
      Object.keys(o.dataAttrs).forEach(function (k) {
        var v = o.dataAttrs[k];
        if (v == null) return;
        dataAttrs += " " + String(k) + "=\"" + esc(String(v)) + "\"";
      });
    }
    var scoreBlock = scoreText ? ("<div class='recipe-score' title='" + esc(RECIPE_SCORE_TOOLTIP) + "'>" + esc(scoreText) + "</div>") : "";
    var headChip = headLabel ? ("<span class='chip'>" + esc(headLabel) + "</span>") : "";
    var compareCheckHtml = (o.enableCompare !== false && rid) ? compareToggleHtml(rid) : "";
    var materialsHtml = materialTags ? ("<div class='recipe-materials'>" + materialTags + "</div>") : "";
    var actionsWrap = actionsHtml ? ("<div class='recipe-actions'>" + actionsHtml + "</div>") : "";
    return "<article class='recipe-card" + cardClass + "'" + (rid ? (" data-recipe-id='" + esc(rid) + "'") : "") + dataAttrs + ">"
      + "<div class='recipe-card-header'>"
      + "<div class='recipe-card-title-wrap'>" + headChip + "<h3 class='recipe-title'>" + esc(title) + "</h3></div>"
      + "<div class='recipe-card-meta-wrap'>" + scoreBlock + headerExtras + compareCheckHtml + "</div>"
      + "</div>"
      + materialsHtml
      + summaryHtml
      + bodyHtml
      + actionsWrap
      + footerHtml
      + "</article>";
  }

  function renderTop5Cards(target, topRows, s, scoreMap, matCtx, shortlistCtx, shortlistMetaByCode) {
    if (!target) return;
    if (!topRows.length) {
      target.innerHTML = '<div class="empty-panel">우선 재현 추천 대상이 없습니다.</div>';
      return;
    }
    var startCtx = {};
    function shortlistMeta(code) {
      if (!shortlistMetaByCode) return null;
      return shortlistMetaByCode[code] || null;
    }
    function detailHref(code, rank) {
      if (!shortlistCtx || !shortlistCtx.materialId) return "./detail.html?code=" + encodeURIComponent(code);
      var q = new URLSearchParams();
      q.set("code", code);
      q.set("fromShortlist", "1");
      q.set("shortlistSource", shortlistCtx.source || "search");
      q.set("shortlistTier", shortlistCtx.tier || "gold");
      q.set("shortlistMaterialId", shortlistCtx.materialId);
      q.set("shortlistMaterial", shortlistCtx.materialLabel || shortlistCtx.materialId);
      if (shortlistCtx.goalKey) q.set("shortlistGoalKey", shortlistCtx.goalKey);
      if (rank) q.set("shortlistRank", String(rank));
      if (Array.isArray(shortlistCtx.top3Codes) && shortlistCtx.top3Codes.length) q.set("shortlistTop3", shortlistCtx.top3Codes.join("|"));
      if (Array.isArray(shortlistCtx.top5Codes) && shortlistCtx.top5Codes.length) q.set("shortlistTop5", shortlistCtx.top5Codes.join("|"));
      return "./detail.html?" + q.toString();
    }
    function compareCtxRow(r, meta) {
      if (!shortlistCtx || !shortlistCtx.materialId) return null;
      return {
        source: "search-shortlist",
        sourceLabel: "Search Gold Shortlist",
        materialId: shortlistCtx.materialId,
        materialLabel: shortlistCtx.materialLabel || shortlistCtx.materialId,
        recommendationTier: shortlistCtx.tier || "gold",
        recommendationTierLabel: recommendationTierLabel(shortlistCtx.tier || "gold"),
        role: meta ? meta.contribution : "",
        expected: meta ? meta.goalFit : "",
        risk: meta ? meta.outcome : "",
        goalLabel: shortlistCtx.goalLabel || "",
        targetProduct: r.targetProduct || "",
      };
    }
    target.innerHTML = topRows.map(function (r, idx) {
      var bd = scoreMap[r.code] || scoreBreakdown(r, s, matCtx);
      var why = reasonLines(r, s, bd, matCtx);
      var repro = r.tier === "A" ? "재현 가능" : "재현 전 검토 필요";
      var sm = shortlistMeta(r.code);
      var addItems = previewAdditives(r, matCtx, 3);
      startCtx[r.code] = {
        rank: idx + 1,
        line1: why.line1,
        line2: why.line2,
        additives: addItems.slice(),
        keyIngredients: r.keyIngredientsRaw || r.ingredientsRaw || "",
        title: r.title || "",
        compareCtx: compareCtxRow(r, sm),
      };
      var keyItems = previewIngredients(r, 5);
      var matText = recipeMaterialSnippet(r, matCtx) || "추가 해석 정보 없음";
      var evidenceLine = sm && sm.line
        ? sm.line
        : [recipeOutcomeLabel(r), shortlistReproLabel(r), (r.targetProperty || "목표 물성") + " 점검", (bd.additiveLinks > 0 ? "추가물질 연결 " + bd.additiveLinks + "건" : "추가물질 연결 점검")].join(" / ");
      var keyChips = keyItems.length
        ? keyItems.slice(0, 5).map(function (x) { return '<span class="chip">' + esc(x) + "</span>"; }).join("")
        : '<span class="chip">핵심 원료 정보 없음</span>';
      var addChips = addItems.length
        ? addItems.slice(0, 3).map(function (x) { return '<span class="chip">' + esc(x) + "</span>"; }).join("")
        : '<span class="chip">추가 배합물질 정보 없음</span>';
      var variantAdditive = addItems.length ? addItems[0] : "";
      var variantKey = r.code + "-" + String(idx + 1);
      var tierKey = "bronze";
      if (targetFitScore(bd) >= 42 && bd.additiveLinks >= 2) tierKey = "gold";
      else if (targetFitScore(bd) >= 24 && bd.additiveLinks >= 1) tierKey = "silver";
      var recommendation = {
        tier: tierKey,
        evidence: {
          mechanism: evidenceLine,
          role: addItems.slice(0, 2).join(", ") || "핵심 추가 배합물질 확인 필요",
          risk: bd.hasRisk ? "리스크 신호 감점 (상세 검토 필요)" : "중대 리스크 신호 없음",
        },
      };
       return '<article class="recipe-card top5-card priority-card" data-recipe-id="' + esc(r.code) + '"><div class="recipe-head"><span class="chip">순위 ' + esc(String(idx + 1)) + '</span><div class="recipe-code">' + esc(r.code) + '</div><span class="recommendation-tier ' + esc(recommendationTierClass(recommendation.tier)) + '">' + esc(recommendationTierLabel(recommendation.tier)) + '</span>' + compareToggleHtml(r.code) + '</div><h3 class="recipe-title compact-title">' + esc(r.title) + '</h3><div class="recipe-score" title="' + esc(RECIPE_SCORE_TOOLTIP) + '">Score: ' + esc(recipeScoreLabel(r, scoreMap)) + '</div>' + recipeQuickHtml(r) + '<div class="meta-grid compact-meta"><div><strong>목표제품</strong><span>' + esc(r.targetProduct || "-") + '</span></div><div><strong>목표물성</strong><span>' + esc(r.targetProperty || "-") + '</span></div></div><div class="compact-block card-section"><strong>핵심 원료 (3~5)</strong><div class="chip-row">' + keyChips + '</div></div><div class="compact-block card-section"><strong>핵심 추가 배합물질 (1~3)</strong><div class="chip-row">' + addChips + '</div></div><p class="property-summary card-section"><strong>핵심 근거:</strong> ' + esc(evidenceLine) + '</p><p class="property-summary card-section"><strong>A/B 상태:</strong> ' + esc(qualityLabel(r)) + ' | <strong>재현 가능 여부:</strong> ' + esc(repro) + '</p><p class="recommend-reason reason-two-line card-section"><strong>추천 이유:</strong> ' + esc(why.line1) + '</p><p class="recommend-reason reason-two-line">' + esc(why.line2) + '</p>' + recommendationEvidenceBoxHtml(recommendation.evidence) + '<details class="card-more"><summary>더보기</summary><p class="recommend-reason">material master 해석: ' + esc(matText) + '</p></details><div class="card-actions compact-actions"><button type="button" class="solid-link detail-btn" data-recipe-id="' + esc(r.code) + '">상세 보기</button><a class="ghost-btn start-link" data-exp-start="' + esc(r.code) + '" href="./experiment-log.html?code=' + encodeURIComponent(r.code) + '">이 레시피로 실험 착수</a><button class="ghost-btn" data-compare="' + esc(r.code) + '">비교함에 추가</button><button class="ghost-btn variant-btn" data-variant-btn="' + esc(variantKey) + '" data-variant-additive="' + esc(variantAdditive) + '" data-variant-range="">Create Variant</button></div><div class="variant-panel hidden" data-variant-panel><h4>추천 배합 시나리오</h4><div class="variant-grid" data-variant-grid></div></div></article>';
    }).join("");
    target.querySelectorAll("[data-compare]").forEach(function (b) {
      b.addEventListener("click", function () {
        var code = b.getAttribute("data-compare");
        var meta = startCtx[code] || {};
        alert(cmpA(code, meta.compareCtx || null));
        compareStateSync();
        updateComparePanel();
      });
    });
    target.querySelectorAll("[data-exp-start]").forEach(function (a) {
      a.addEventListener("click", function () {
        var code = a.getAttribute("data-exp-start") || "";
        var row = by(code);
        if (row) createExperimentLog(row);
        var meta = startCtx[code] || {};
        saveLaunchContext({
          from: "results-top5",
          code: code,
          title: meta.title || "",
          rank: meta.rank || 0,
          line1: meta.line1 || "",
          line2: meta.line2 || "",
          keyIngredients: meta.keyIngredients || "",
          coreAdditives: meta.additives || [],
        });
      });
    });
    bindVariantGenerator(target);
  }

  function renderGeneratedFormulations(panel, listTarget, goalNoteTarget, s, rows) {
    if (!panel || !listTarget) return;
    var goalText = formulationGoalText(s);
    if (!goalText) {
      panel.style.display = "none";
      listTarget.innerHTML = '<div class="empty-row">Goal Input을 입력하면 후보안 3개를 생성합니다.</div>';
      if (goalNoteTarget) goalNoteTarget.textContent = "Goal Input 기반 후보안이 표시됩니다.";
      return;
    }
    var baseRows = Array.isArray(rows) && rows.length ? rows : R;
    var bundle = buildFormulationBundle(goalText, baseRows);
    var goalMeta = bundle.goalMeta || {};
    var candidates = Array.isArray(bundle.candidates) ? bundle.candidates.slice(0, 3) : [];
    var activeFlags = Object.keys(goalMeta).filter(function (k) { return k !== "goal_text" && goalMeta[k]; });
    panel.style.display = "block";
    if (goalNoteTarget) {
      goalNoteTarget.textContent = "Goal Input: " + goalText + " | 활성 제약: " + (activeFlags.length ? activeFlags.join(", ") : "없음");
    }
    if (!candidates.length) {
      listTarget.innerHTML = '<div class="empty-row">후보안 생성에 실패했습니다. Goal Input을 더 구체화하세요.</div>';
      return;
    }
    listTarget.innerHTML = candidates.map(function (c, idx) {
      var base = c.base_recipe || {};
      var additives = Array.isArray(c.recommended_additives) ? c.recommended_additives : [];
      var props = c.estimated_property || {};
      var additiveChips = additives.length
        ? additives.slice(0, 4).map(function (x) { return "<span class='chip'>" + esc(x) + "</span>"; }).join("")
        : "<span class='chip'>-</span>";
      return "<article class='formulation-card' data-formulation-card='" + esc(String(idx)) + "'>"
        + "<h3>" + esc(c.title || ("Generated " + String(idx + 1))) + "</h3>"
        + "<p><strong>Base Recipe:</strong> " + esc(base.code || "-") + " | " + esc(base.title || "-") + "</p>"
        + "<p><strong>Similarity:</strong> <span class='similarity-score'>" + esc(similarityScoreText(c.similarity_score || 0)) + "</span></p>"
        + "<p><strong>Recommended Additives:</strong></p><div class='chip-row'>" + additiveChips + "</div>"
        + "<p><strong>Estimated Properties:</strong></p>"
        + formulationPropertyBar("Flexibility", props.flexibility_score || 0)
        + formulationPropertyBar("Density", props.density_estimate || 0)
        + formulationPropertyBar("Insulation", props.insulation_score || 0)
        + formulationPropertyBar("Strength", props.strength_index || 0)
        + "<p class='detail-block reason-two-line'><strong>Adjustment:</strong> " + esc(c.formula_adjustment || "-") + "</p>"
        + "<div class='card-actions compact-actions'>"
        + "<a class='ghost-btn' href='./detail.html?code=" + encodeURIComponent(String(base.code || "")) + "'>Base Detail</a>"
        + "<button type='button' class='ghost-btn variant-button' data-formulation-export='" + esc(String(idx)) + "' data-base-code='" + esc(String(base.code || "")) + "'>Experiment Export</button>"
        + "<button type='button' class='ghost-btn variant-button' data-formulation-variant='" + esc(String(idx)) + "' data-base-code='" + esc(String(base.code || "")) + "'>Generate Variant</button>"
        + "</div></article>";
    }).join("");
    listTarget.querySelectorAll("[data-formulation-export]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var idx = Number(btn.getAttribute("data-formulation-export"));
        if (!(idx >= 0)) return;
        var cand = candidates[idx];
        if (!cand) return;
        var baseCode = String(btn.getAttribute("data-base-code") || "");
        var baseRecipe = by(baseCode);
        if (!baseRecipe) {
          alert("기준 레시피를 찾지 못했습니다.");
          return;
        }
        var payload = formulationPrefillPayload(cand, baseRecipe, goalText);
        if (!payload) return;
        jset(K.expPrefill, payload);
        location.href = "./experiment-log.html?code=" + encodeURIComponent(baseCode);
      });
    });
    listTarget.querySelectorAll("[data-formulation-variant]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var idx = Number(btn.getAttribute("data-formulation-variant"));
        if (!(idx >= 0)) return;
        var cand = candidates[idx];
        if (!cand) return;
        var baseCode = String(btn.getAttribute("data-base-code") || "");
        var baseRecipe = by(baseCode);
        if (!baseRecipe) return;
        var created = createRecipeVariant(baseRecipe, {
          strategy: cand.strategy || "Balanced",
          additive: (cand.recommended_additives || []).slice(0, 2).join(", ") || "-",
          effect: cand.formula_adjustment || "",
          risk: cand.strategy === "Aggressive" ? "high" : (cand.strategy === "Balanced" ? "medium" : "low"),
          difficulty: cand.strategy === "Aggressive" ? "hard" : (cand.strategy === "Balanced" ? "medium" : "easy"),
        });
        if (!created) return;
        location.href = "./detail.html?code=" + encodeURIComponent(baseCode) + "&variantCode=" + encodeURIComponent(created.variantCode);
      });
    });
  }

  function renderSummaryCards(target, rows) {
    if (!target) return;
    if (!rows.length) {
      target.innerHTML = '<div class="empty-panel">Top 5 외 추가 후보가 없습니다.</div>';
      return;
    }
    target.innerHTML = rows.map(function (r) {
      var keyItems = previewIngredients(r, 4);
      var reproBadge = '<span class="badge-repro">' + esc(r.tier === "A" ? "재현 가능" : "재현 검토") + "</span>";
      var headerExtras = "<div class='chip-row'>" + reproBadge + "<span class='chip'>" + esc(qualityLabel(r)) + "</span></div>";
      var bodyHtml = recipeQuickHtml(r);
      return renderRecipeCard(r, {
        cardClass: "summary-card",
        recipeId: r.code,
        title: (r.code || "-") + " | " + (r.title || "-"),
        scoreText: "Score: " + recipeScoreLabel(r),
        headerExtrasHtml: headerExtras,
        materials: keyItems.length ? keyItems : ["핵심 원료 정보 없음"],
        summaryLines: [
          "목표제품: " + (r.targetProduct || "-"),
          "목표물성: " + (r.targetProperty || "-"),
        ],
        bodyHtml: bodyHtml,
        actionsHtml: '<button type="button" class="solid-link detail-btn btn-detail" data-recipe-id="' + esc(r.code) + '">상세 보기</button>',
      });
    }).join("");
  }
  function renderActiveFilterChips(target, s) {
    if (!target) return;
    var chips = [];
    var axisLabel = ((C.searchAxes || []).find(function (x) { return x.key === s.axis; }) || {}).label || s.axis;
    chips.push("검색축: " + axisLabel);
    chips.push("매칭: " + s.mode);
    if (s.includePartial) chips.push("부분 누락 포함");
    if (s.materialGoal) {
      var gd = materialGoalDefByKey(s.materialGoal);
      chips.push("목표 물성: " + (gd ? gd.label : s.materialGoal));
    }
    if (s.targetProduct.length) chips.push("목표제품 " + s.targetProduct.length + "개");
    if (s.targetProperty.length) chips.push("목표물성 " + s.targetProperty.length + "개");
    if (s.materialIds.length) chips.push("선택 원료 " + s.materialIds.length + "개");
    if (s.keyword) chips.push("키워드: " + s.keyword);
    if (s.aiQuery) chips.push("AI 질의: " + s.aiQuery.slice(0, 28) + (s.aiQuery.length > 28 ? "..." : ""));
    target.innerHTML = chips.length
      ? chips.map(function (t) { return '<span class="active-chip">' + esc(t) + "</span>"; }).join("")
      : '<span class="inactive-caption">선택된 조건이 없습니다.</span>';
  }

  function aiCrosscheckHref(stateObj, materialIds, goalKey) {
    var ids = Array.isArray(materialIds) ? materialIds.filter(Boolean) : [];
    var q = new URLSearchParams();
    q.set("axis", "material");
    q.set("mode", "OR");
    q.set("includePartial", stateObj && stateObj.includePartial ? "1" : "0");
    if (ids.length) q.set("materialIds", ids.join(","));
    var gk = String(goalKey || (stateObj && stateObj.materialGoal) || "").trim();
    if (gk) {
      var byKey = materialGoalDefByKey(gk);
      if (!byKey) {
        var byLabel = materialGoalDefByLabel(gk);
        if (byLabel) gk = byLabel.key;
      }
    }
    if (gk) q.set("materialGoal", gk);
    if (stateObj && stateObj.aiQuery) q.set("aiQuery", stateObj.aiQuery);
    return "./results.html?" + q.toString();
  }

  function renderAiResultsPanel(target, payload, s) {
    if (!target) return;
    if (s.axis !== "ai") {
      target.style.display = "none";
      return;
    }
    target.style.display = "block";
    var summaryBox = target.querySelector("[data-ai-summary]");
    var materialsBox = target.querySelector("[data-ai-materials]");
    var recipesBox = target.querySelector("[data-ai-recipes]");
    var crossBox = target.querySelector("[data-ai-crosscheck]");
    if (!payload) {
      if (summaryBox) summaryBox.innerHTML = '<div class="empty-row">AI 검색 실행 중이거나 아직 결과가 없습니다.</div>';
      if (materialsBox) materialsBox.innerHTML = '<div class="empty-row">추천 원료 후보를 준비 중입니다.</div>';
      if (recipesBox) recipesBox.innerHTML = '<div class="empty-row">관련 레시피를 준비 중입니다.</div>';
      if (crossBox) crossBox.innerHTML = '<div class="empty-row">추천 원료가 확인되면 크로스체크를 실행할 수 있습니다.</div>';
      return;
    }
    var sum = payload.aiSummary || {};
    var intent = payload.parsedIntent || {};
    var sumLines = [];
    if (sum.queryInterpretation) sumLines.push('<p class="ai-summary-line"><strong>질의 해석:</strong> ' + esc(sum.queryInterpretation) + "</p>");
    if (sum.keyJudgement) sumLines.push('<p class="ai-summary-line"><strong>핵심 판단:</strong> ' + esc(sum.keyJudgement) + "</p>");
    if (sum.recommendation) sumLines.push('<p class="ai-summary-line"><strong>권장 시작:</strong> ' + esc(sum.recommendation) + "</p>");
    if (sum.crosscheckSuggestion) sumLines.push('<p class="ai-summary-line"><strong>크로스체크:</strong> ' + esc(sum.crosscheckSuggestion) + "</p>");
    if (payload.tags && payload.tags.length) {
      sumLines.push('<div class="chip-row">' + payload.tags.map(function (x) { return '<span class="chip">' + esc(x) + "</span>"; }).join("") + "</div>");
    }
    var intentChips = [];
    (intent.goalTraits || []).slice(0, 3).forEach(function (x) { intentChips.push('<span class="chip">목표: ' + esc(x) + "</span>"); });
    (intent.candidateMaterials || []).slice(0, 3).forEach(function (x) { intentChips.push('<span class="chip">원료: ' + esc(x) + "</span>"); });
    if (summaryBox) {
      summaryBox.innerHTML = (sumLines.length ? sumLines.join("") : '<div class="empty-row">요약 정보가 충분하지 않습니다.</div>')
        + (intentChips.length ? ('<div class="chip-row">' + intentChips.join("") + "</div>") : "");
    }

    var materials = (payload.recommendedMaterials || []).slice(0, 8);
    if (materialsBox) {
      materialsBox.innerHTML = materials.length
        ? ('<div class="ai-material-list">' + materials.map(function (m) {
          return '<article class="ai-material-row"><div class="ai-material-head"><strong>' + esc(m.materialLabel || m.materialId) + '</strong><span class="chip">' + esc(m.tier || "추천") + '</span><span class="chip">관련 ' + esc(String(m.relatedRecipeCount || 0)) + '</span><span class="chip">성공 ' + esc(String(m.successCount || 0)) + '</span></div><p class="ai-material-meta">' + esc(m.matchReason || "질의/역할/효과 기반 매칭") + '</p><p class="ai-material-meta">주의: ' + esc(m.caution || "-") + '</p><div class="card-actions compact-actions"><a class="ghost-btn" href="' + esc(aiCrosscheckHref(s, [m.materialId], (intent.goalTraits || [])[0])) + '">원료명으로 크로스체크</a></div></article>';
        }).join("") + "</div>")
        : '<div class="empty-row">추천 원료 후보가 부족합니다. 질의를 더 구체화하거나 원료별 검색으로 확장하세요.</div>';
    }

    var recipes = (payload.relatedRecipes || []).slice(0, 8);
    if (recipesBox) {
      recipesBox.innerHTML = recipes.length
        ? ('<div class="ai-recipe-list">' + (recipes || []).map(function (r, idx) {
          return '<article class="ai-recipe-row"><div class="card-top"><div class="recipe-code">Top ' + esc(String(idx + 1)) + " · " + esc(r.code) + '</div><span class="chip">' + esc(r.tier || "-") + '</span></div><strong>' + esc(r.title || r.code) + '</strong><div class="recipe-score" title="' + esc(RECIPE_SCORE_TOOLTIP) + '">Score: ' + esc(recipeScoreLabel(r)) + '</div><p class="ai-material-meta">근거: ' + esc(r.reason || "목표 물성/원료 적합도") + '</p><div class="card-actions compact-actions"><button type="button" class="solid-link detail-btn" data-recipe-id="' + esc(r.code) + '">상세 보기</button></div></article>';
        }).join("") + "</div>")
        : '<div class="empty-row">관련 레시피가 부족합니다. 유사 목표 물성/유사 원료를 함께 탐색하세요.</div>';
    }

    var crossMaterials = (payload.crosscheckMaterials && payload.crosscheckMaterials.length ? payload.crosscheckMaterials : materials).slice(0, 8);
    if (crossBox) {
      var rowsHtml = crossMaterials.length
        ? crossMaterials.map(function (m, idx) {
          return '<label class="ai-crosscheck-row"><input type="checkbox" data-ai-crosscheck-pick value="' + esc(m.materialId || "") + '" ' + (idx < 2 ? "checked" : "") + '><span>' + esc(m.materialLabel || m.materialId || "-") + '</span><span class="chip">' + esc(m.materialId || "-") + "</span></label>";
        }).join("")
        : '<div class="empty-row">크로스체크 가능한 원료가 없습니다.</div>';
      var warningHtml = payload.warnings && payload.warnings.length
        ? ('<div class="warning-box"><strong>안내</strong><p>' + esc(payload.warnings.join(" | ")) + "</p></div>")
        : "";
      crossBox.innerHTML = '<div class="ai-crosscheck-list">' + rowsHtml + '</div>' + warningHtml
        + '<div class="ai-crosscheck-actions"><button class="secondary-btn" type="button" data-ai-crosscheck-run>선택 원료로 크로스체크</button><a class="ghost-btn" href="' + esc(aiCrosscheckHref(s, crossMaterials.map(function (x) { return x.materialId; }).filter(Boolean).slice(0, 2), (intent.goalTraits || [])[0])) + '">추천 원료 2개로 바로 검증</a></div>';
    }
  }

  function results() {
    var rt = document.querySelector("[data-results-root]");
    if (!rt) return;
    compareStateSync();
    bindCompareSelectionRuntime(rt);
    updateComparePanel();
    renderResearchWorkflow();
    var s = state();
    var studioCtx = studioContextFromQuery();
    var queryShortlist = shortlistContextFromQuery();
    if (queryShortlist && queryShortlist.materialId) {
      var prevShort = shortlistContextG();
      if (prevShort && prevShort.materialId === queryShortlist.materialId) {
        queryShortlist = Object.assign({}, prevShort, queryShortlist);
      }
      shortlistContextS(queryShortlist);
    }
    var ip = rt.querySelector("[data-filter-include-partial]");
    if (ip) ip.checked = s.includePartial;

    var prod = Array.from(new Set(A.map(function (r) { return r.targetProduct; }).filter(Boolean))).sort();
    var prop = Array.from(new Set(A.map(function (r) { return r.targetProperty; }).filter(Boolean))).sort();
    var defs = C.materialFacetDefs || [];
    mk(rt.querySelector("[data-filter-target-product]"), prod, "targetProduct");
    mk(rt.querySelector("[data-filter-target-property]"), prop, "targetProperty");
    mk(rt.querySelector("[data-filter-material-facet]"), defs.map(function (d) { return d.key; }), "materialFacet", defs.map(function (d) { return d.label; }));
    var materialGoalSelect = rt.querySelector("[data-filter-material-goal]");
    var materialRecommend = rt.querySelector("[data-filter-material-recommend]");
    var materialPreview = rt.querySelector("[data-filter-material-preview]");
    var sidebarContextTarget = rt.querySelector("[data-results-sidebar-context]");
    var coreAdditiveTarget = rt.querySelector("[data-result-core-additives]");
    var additiveEngineTarget = rt.querySelector("[data-result-additive-engine]");
    var aiPanelTarget = rt.querySelector("[data-results-ai-panel]");
    var formulationPanelTarget = rt.querySelector("[data-results-formulation-panel]");
    var formulationListTarget = rt.querySelector("[data-results-formulation-list]");
    var formulationGoalNote = rt.querySelector("[data-results-formulation-goal-note]");
    var aiStatusNote = rt.querySelector("[data-filter-ai-status]");
    var aiRunButton = rt.querySelector("[data-filter-ai-run]");
    var aiCrosscheckButton = rt.querySelector("[data-filter-ai-crosscheck]");
    var aiRuntime = {
      activeKey: "",
      activePayload: null,
      loading: false,
      requestSeq: 0,
    };
    var currentMaterialCandidates = [];
    renderMaterialGoalOptions(materialGoalSelect, s.materialGoal);
    function renderMaterialFlowInResults() {
      currentMaterialCandidates = materialCandidatesForGoal(s.materialGoal);
      renderMaterialRecommendList(materialRecommend, currentMaterialCandidates, s.materialIds, "filterMaterialPick", {
        goalKey: s.materialGoal,
        layout: "results-sidebar",
        goldLimit: 5,
        silverLimit: 15,
        bronzeLimit: 24,
      });
      renderMaterialSelectedPreview(materialPreview, s.materialIds, currentMaterialCandidates);
    }

    function aiPayloadForState() {
      return {
        query: s.aiQuery || "",
        includePartial: !!s.includePartial,
        currentMode: s.axis || "ai",
        goalKey: s.materialGoal || "",
        materialIds: (s.materialIds || []).join(","),
      };
    }
    function aiStatus(text, kind) {
      if (!aiStatusNote) return;
      aiStatusNote.textContent = text || "";
      aiStatusNote.classList.remove("status-ok", "status-warn");
      if (kind === "ok") aiStatusNote.classList.add("status-ok");
      if (kind === "warn") aiStatusNote.classList.add("status-warn");
    }
    function aiRowsFromPayload(payload, sourceRows) {
      if (!payload || !payload.relatedRecipes || !payload.relatedRecipes.length) return [];
      var byCode = {};
      (sourceRows || []).forEach(function (r) { byCode[r.code] = r; });
      var picked = [];
      payload.relatedRecipes.forEach(function (row) {
        var hit = byCode[row.code];
        if (hit) picked.push(hit);
      });
      return picked;
    }
    function aiFetch(force) {
      if (s.axis !== "ai") return Promise.resolve(null);
      var query = String(s.aiQuery || "").trim();
      if (!query) {
        aiRuntime.activePayload = null;
        aiRuntime.activeKey = "";
        renderAiResultsPanel(aiPanelTarget, null, s);
        aiStatus("질의를 입력하면 AI 검색이 실행됩니다.");
        return Promise.resolve(null);
      }
      var payload = aiPayloadForState();
      var key = aiCacheKey(payload);
      if (!force) {
        var cached = aiCacheRead(key);
        if (cached) {
          aiRuntime.activeKey = key;
          aiRuntime.activePayload = aiNormalizeResponse(cached);
          renderAiResultsPanel(aiPanelTarget, aiRuntime.activePayload, s);
          aiStatus("최근 동일 질의 응답을 재사용했습니다.", "ok");
          return Promise.resolve(aiRuntime.activePayload);
        }
      }
      if (aiRuntime.loading && aiRuntime.activeKey === key && !force) return Promise.resolve(aiRuntime.activePayload);
      aiRuntime.loading = true;
      aiRuntime.activeKey = key;
      aiRuntime.activePayload = null;
      aiStatus("AI 검색 실행 중...");
      renderAiResultsPanel(aiPanelTarget, null, s);
      var reqSeq = ++aiRuntime.requestSeq;
      return aiSearchApi(payload)
        .then(function (res) {
          if (reqSeq !== aiRuntime.requestSeq) return null;
          var normalized = aiNormalizeResponse(res);
          aiRuntime.activePayload = normalized;
          aiCacheWrite(key, normalized);
          renderAiResultsPanel(aiPanelTarget, normalized, s);
          if (normalized.warnings && normalized.warnings.length) {
            aiStatus(normalized.warnings[0], "warn");
          } else {
            aiStatus("AI 검색 결과를 반영했습니다.", "ok");
          }
          setTimeout(function () { apply(); }, 0);
          return normalized;
        })
        .catch(function (err) {
          if (reqSeq !== aiRuntime.requestSeq) return null;
          aiRuntime.activePayload = {
            parsedIntent: aiNormalizeIntent({}),
            aiSummary: aiNormalizeSummary({
              queryInterpretation: "AI 검색 실행에 실패했습니다.",
              keyJudgement: "서버/API 연결 또는 설정을 확인하세요.",
              recommendation: "원료별 검색으로 즉시 크로스체크를 진행하세요.",
              crosscheckSuggestion: "질의를 목표 물성/원료명 중심으로 다시 입력해 보세요.",
            }),
            recommendedMaterials: [],
            relatedRecipes: [],
            crosscheckMaterials: [],
            warnings: ["AI 검색 실패: " + String((err && err.message) || err || "unknown")],
            tags: ["근거 제한"],
            meta: {},
          };
          renderAiResultsPanel(aiPanelTarget, aiRuntime.activePayload, s);
          aiStatus("AI 검색 실패 - 원료별 크로스체크 권장", "warn");
          setTimeout(function () { apply(); }, 0);
          return aiRuntime.activePayload;
        })
        .finally(function () {
          aiRuntime.loading = false;
        });
    }

    function sc(name, values) { rt.querySelectorAll('input[name="' + name + '"]').forEach(function (x) { x.checked = values.indexOf(x.value) >= 0; }); }
    function gc(name) { return Array.from(rt.querySelectorAll('input[name="' + name + '"]:checked')).map(function (x) { return x.value; }); }
    function sync() {
      rt.querySelector('input[name="matchMode"][value="' + s.mode + '"]').checked = true;
      rt.querySelector("[data-filter-keyword]").value = s.keyword;
      rt.querySelector("[data-filter-ai-query]").value = s.aiQuery;
      if (ip) ip.checked = s.includePartial;
      sc("targetProduct", s.targetProduct);
      sc("targetProperty", s.targetProperty);
      sc("materialFacet", s.materialFacet);
      if (materialGoalSelect) materialGoalSelect.value = s.materialGoal || "";
      renderMaterialFlowInResults();
      rt.querySelectorAll("[data-axis-tab]").forEach(function (b) { b.classList.toggle("is-active", b.getAttribute("data-axis-tab") === s.axis); });
      rt.querySelector("[data-filter-composite]").style.display = s.axis === "composite" ? "block" : "none";
      rt.querySelector("[data-filter-material]").style.display = s.axis === "material" ? "block" : "none";
      rt.querySelector("[data-filter-text]").style.display = s.axis === "ai" ? "none" : "block";
      rt.querySelector("[data-filter-ai]").style.display = s.axis === "ai" ? "block" : "none";
      if (aiRunButton) aiRunButton.disabled = s.axis !== "ai";
      if (aiCrosscheckButton) aiCrosscheckButton.disabled = s.axis !== "ai";
      if (aiPanelTarget && s.axis !== "ai") {
        aiPanelTarget.style.display = "none";
      }
      var kwLabel = rt.querySelector("[data-filter-keyword-label]");
      if (kwLabel) {
        kwLabel.textContent = s.axis === "material" ? "4단: 추가 키워드(선택)" : "키워드";
      }
    }
    function apply() {
      s.mode = rt.querySelector('input[name="matchMode"]:checked').value;
      s.keyword = rt.querySelector("[data-filter-keyword]").value.trim();
      s.aiQuery = rt.querySelector("[data-filter-ai-query]").value.trim();
      s.targetProduct = gc("targetProduct");
      s.targetProperty = gc("targetProperty");
      s.materialFacet = gc("materialFacet");
      s.materialGoal = materialGoalSelect ? materialGoalSelect.value : "";
      s.materialIds = selectedMaterialsFrom(rt, "filterMaterialPick");
      s.includePartial = ip ? ip.checked : false;
      if (s.axis === "ai") aiFetch(false);
      var pRows = pool(s.includePartial);
      var rows = filt(s, pRows);
      if (s.axis === "ai" && !s.aiQuery) rows = [];
      if (s.axis === "ai" && aiRuntime.activePayload) {
        var aiRows = aiRowsFromPayload(aiRuntime.activePayload, pRows);
        if (aiRows.length) rows = aiRows;
      }
      var matCtx = materialContext(s);
      var scoreMap = {};
      rows.forEach(function (r) {
        scoreMap[r.code] = scoreBreakdown(r, s, matCtx);
        r.score = scoreMap[r.code].recommendationScore;
      });
      rows = rows.slice().sort(function (a, b) {
        var as = recipeScoreValue(a, scoreMap);
        var bs = recipeScoreValue(b, scoreMap);
        if (bs !== as) return bs - as;
        return topPriorityCompare(a, b, scoreMap);
      });
      var activeShortlist = null;
      var shortlistMetaByCode = {};
      if (!studioCtx && s.axis === "material") {
        var shortlistCtx = shortlistContextForState(s);
        if (shortlistCtx && shortlistCtx.materialId) {
          var shortGoalKey = shortlistCtx.goalKey || s.materialGoal || "";
          var shortGoalDef = materialGoalDefByKey(shortGoalKey);
          var shortGoalLabel = shortlistCtx.goalLabel || (shortGoalDef ? shortGoalDef.label : "목표 물성");
          var rankedShort = materialRecipeShortlist(shortlistCtx.materialId, shortGoalKey, 240);
          if (rankedShort.length) {
            var rankMap = {};
            rankedShort.forEach(function (entry, idx) {
              var meta = shortlistEntryMeta(entry, idx + 1, shortlistCtx.materialLabel || shortlistCtx.materialId, shortGoalLabel);
              if (!meta) return;
              shortlistMetaByCode[meta.code] = meta;
              rankMap[meta.code] = meta.rank;
            });
            rows = rows.slice().sort(function (a, b) {
              var ar = rankMap[a.code] || 9999;
              var br = rankMap[b.code] || 9999;
              if (ar !== br) return ar - br;
              return topPriorityCompare(a, b, scoreMap);
            });
            activeShortlist = Object.assign({}, shortlistCtx, {
              goalKey: shortGoalKey,
              goalLabel: shortGoalLabel,
              relatedCount: rankedShort.length,
              successCount: rankedShort.filter(function (x) { return recipeOutcomeBucket(x.row) === "success"; }).length,
              top3Codes: rankedShort.slice(0, 3).map(function (x) { return x.row.code; }),
              top5Codes: rankedShort.slice(0, 5).map(function (x) { return x.row.code; }),
              entries: rankedShort.slice(0, 24).map(function (entry, idx) {
                return shortlistEntryMeta(entry, idx + 1, shortlistCtx.materialLabel || shortlistCtx.materialId, shortGoalLabel);
              }).filter(Boolean),
            });
            shortlistContextS(activeShortlist);
          }
        }
      }
      var lockAiOrder = s.axis === "ai" && aiRuntime.activePayload && aiRuntime.activePayload.relatedRecipes && aiRuntime.activePayload.relatedRecipes.length;
      if (!activeShortlist && !lockAiOrder) {
        rows = rows.slice().sort(function (a, b) { return topPriorityCompare(a, b, scoreMap); });
      }
      var topRows = rows.slice(0, 5);
      var topA = topRows.filter(function (r) { return r.tier === "A"; }).length;
      var topB = topRows.length - topA;
      var topMap = {};
      topRows.forEach(function (r, i) {
        var bd = scoreMap[r.code];
        var why = reasonLines(r, s, bd, matCtx);
        topMap[r.code] = {
          rank: i + 1,
          line1: why.line1,
          line2: why.line2,
          total: bd.total,
          successScore: bd.successScore,
          infoScore: bd.infoScore,
          shortlistLine: shortlistMetaByCode[r.code] ? shortlistMetaByCode[r.code].line : "",
          shortlistOutcome: shortlistMetaByCode[r.code] ? shortlistMetaByCode[r.code].outcome : "",
          shortlistRepro: shortlistMetaByCode[r.code] ? shortlistMetaByCode[r.code].repro : "",
          shortlistGoalFit: shortlistMetaByCode[r.code] ? shortlistMetaByCode[r.code].goalFit : "",
          shortlistContribution: shortlistMetaByCode[r.code] ? shortlistMetaByCode[r.code].contribution : "",
        };
      });
      jset(K.lastTop, {
        ts: Date.now(),
        query: {
          axis: s.axis,
          materialGoal: s.materialGoal,
          keyword: s.keyword,
          aiQuery: s.aiQuery,
        },
        items: topMap,
      });
      localStorage.setItem(K.lastFiltered, String(rows.length));
      ctr(rows.length);
      rt.querySelector("[data-result-total-line]").textContent = "재현 가능 레시피 " + A.length.toLocaleString() + "개";
      rt.querySelector("[data-result-extended-line]").textContent = "부분 누락 포함 총 " + (A.length + B.length).toLocaleString() + "개";
      rt.querySelector("[data-result-filtered-line]").textContent = "현재 조건 적용 후 " + rows.length.toLocaleString() + "개 추출";
      var decisionFiltered = rt.querySelector("[data-decision-filtered]");
      var decisionTopA = rt.querySelector("[data-decision-top-a]");
      var decisionTopB = rt.querySelector("[data-decision-top-b]");
      if (decisionFiltered) decisionFiltered.textContent = rows.length.toLocaleString();
      if (decisionTopA) decisionTopA.textContent = String(topA);
      if (decisionTopB) decisionTopB.textContent = String(topB);
      renderAiResultsPanel(aiPanelTarget, s.axis === "ai" ? aiRuntime.activePayload : null, s);
      renderResultsFocusPanel(rt.querySelector("[data-results-focus]"), activeShortlist, studioCtx, s);
      renderResultsSidebarContext(sidebarContextTarget, s, activeShortlist, studioCtx);
      renderStudioBridgePanel(rt.querySelector("[data-results-studio-bridge]"), studioCtx, rows, topRows);
      var c1 = rt.querySelector("[data-decision-criteria-1]");
      var c2 = rt.querySelector("[data-decision-criteria-2]");
      var c3 = rt.querySelector("[data-decision-criteria-3]");
      if (c1) c1.textContent = "재현 가능(A) 우선 + 목표제품/목표물성 적합도 우선 정렬";
      if (c2) c2.textContent = "material master 기반 핵심 추가 배합물질 적합성 반영";
      if (c3) c3.textContent = "리스크 신호/정보충실도 점수로 최종 보정";
      renderActiveFilterChips(rt.querySelector("[data-active-filters]"), s);
      renderCoreAdditiveChips(coreAdditiveTarget, rows);
      renderAdditiveEngineList(additiveEngineTarget, additiveRecommendations(s, rows, matCtx).slice(0, 6));
      renderGeneratedFormulations(formulationPanelTarget, formulationListTarget, formulationGoalNote, s, rows);
      rec(rt, s, rows, pRows, scoreMap, matCtx, activeShortlist, shortlistMetaByCode);
      renderExperimentStartPanel(rt.querySelector("[data-experiment-start-panel]"), topRows, s, scoreMap, matCtx, activeShortlist, shortlistMetaByCode);
      renderTop5Cards(rt.querySelector("[data-top5-list]"), topRows, s, scoreMap, matCtx, activeShortlist, shortlistMetaByCode);
      var topIds = {};
      topRows.forEach(function (r) { topIds[r.code] = true; });
      var others = rows.filter(function (r) { return !topIds[r.code]; });
      var resultsGridTarget = document.getElementById("resultsGrid") || rt.querySelector("[data-results-list]");
      renderSummaryCards(resultsGridTarget, others);
      renderDatasetGuard(
        runDatasetQualityGuard(Array.isArray(window.recipeDataset) ? window.recipeDataset : R),
        rt.querySelector("[data-results-dataset-guard]")
      );
      updateComparePanel();
      renderResearchWorkflow();
      var q = new URLSearchParams();
      q.set("axis", s.axis);
      q.set("mode", s.mode);
      q.set("includePartial", s.includePartial ? "1" : "0");
      if (s.keyword) q.set("keyword", s.keyword);
      if (s.aiQuery) q.set("aiQuery", s.aiQuery);
      if (s.formulationGoal) q.set("formulationGoal", s.formulationGoal);
      if (s.targetProduct.length) q.set("targetProduct", s.targetProduct.join(","));
      if (s.targetProperty.length) q.set("targetProperty", s.targetProperty.join(","));
      if (s.materialFacet.length) q.set("materialFacet", s.materialFacet.join(","));
      if (s.materialGoal) q.set("materialGoal", s.materialGoal);
      if (s.materialIds.length) q.set("materialIds", s.materialIds.join(","));
      if (activeShortlist && activeShortlist.materialId) {
        q.set("fromShortlist", "1");
        q.set("shortlistSource", activeShortlist.source || "search");
        q.set("shortlistTier", activeShortlist.tier || "gold");
        q.set("shortlistMaterialId", activeShortlist.materialId);
        q.set("shortlistMaterial", activeShortlist.materialLabel || activeShortlist.materialId);
        if (activeShortlist.goalKey) q.set("shortlistGoalKey", activeShortlist.goalKey);
        if (Array.isArray(activeShortlist.top3Codes) && activeShortlist.top3Codes.length) q.set("shortlistTop3", activeShortlist.top3Codes.join("|"));
        if (Array.isArray(activeShortlist.top5Codes) && activeShortlist.top5Codes.length) q.set("shortlistTop5", activeShortlist.top5Codes.join("|"));
      }
      history.replaceState({}, "", "./results.html?" + q.toString());
    }
    sync();
    aiStatus("질의를 입력하면 AI 검색이 실행됩니다.");
    apply();
    rt.querySelectorAll("input,textarea").forEach(function (n) {
      n.addEventListener("change", apply);
      if (n.tagName === "TEXTAREA" || n.type === "text") n.addEventListener("input", apply);
    });
    rt.querySelectorAll("[data-axis-tab]").forEach(function (b) {
      b.addEventListener("click", function () { s.axis = b.getAttribute("data-axis-tab"); sync(); apply(); });
    });
    if (materialGoalSelect) {
      materialGoalSelect.addEventListener("change", function () {
        s.materialGoal = materialGoalSelect.value || "";
        s.materialIds = [];
        renderMaterialFlowInResults();
        apply();
      });
    }
    if (materialRecommend) {
      materialRecommend.addEventListener("change", function () {
        s.materialIds = selectedMaterialsFrom(rt, "filterMaterialPick");
        renderMaterialSelectedPreview(materialPreview, s.materialIds, currentMaterialCandidates);
        apply();
      });
    }
    if (aiRunButton) {
      aiRunButton.addEventListener("click", function () {
        if (s.axis !== "ai") return;
        aiFetch(true).then(function () { apply(); });
      });
    }
    function runCrosscheckFromAiSelection() {
      var picks = Array.from(rt.querySelectorAll("[data-ai-crosscheck-pick]:checked"))
        .map(function (n) { return String(n.value || "").trim(); })
        .filter(Boolean);
      if (!picks.length && aiRuntime.activePayload && aiRuntime.activePayload.recommendedMaterials) {
        picks = aiRuntime.activePayload.recommendedMaterials.map(function (m) { return m.materialId; }).filter(Boolean).slice(0, 2);
      }
      if (!picks.length) {
        aiStatus("크로스체크할 원료를 먼저 선택하세요.", "warn");
        return;
      }
      location.href = aiCrosscheckHref(s, picks, (aiRuntime.activePayload && aiRuntime.activePayload.parsedIntent && aiRuntime.activePayload.parsedIntent.goalTraits || [])[0] || "");
    }
    if (aiCrosscheckButton) {
      aiCrosscheckButton.addEventListener("click", runCrosscheckFromAiSelection);
    }
    if (aiPanelTarget) {
      aiPanelTarget.addEventListener("click", function (ev) {
        var runBtn = ev.target.closest("[data-ai-crosscheck-run]");
        if (!runBtn) return;
        runCrosscheckFromAiSelection();
      });
    }
    var copilotFormulationBtn = rt.querySelector("[data-copilot-formulation]");
    var copilotAdditiveBtn = rt.querySelector("[data-copilot-additive]");
    var copilotCompareBtn = rt.querySelector("[data-copilot-compare]");
    var copilotExportBtn = rt.querySelector("[data-copilot-export]");
    if (copilotFormulationBtn) {
      copilotFormulationBtn.addEventListener("click", function () {
        s.axis = "ai";
        if (!s.aiQuery) s.aiQuery = s.formulationGoal || "유연성/내수성 목표를 동시에 만족하는 배합 후보";
        sync();
        aiFetch(true).then(function () { apply(); });
      });
    }
    if (copilotAdditiveBtn) {
      copilotAdditiveBtn.addEventListener("click", function () {
        location.href = "./additive-studio.html";
      });
    }
    if (copilotCompareBtn) {
      copilotCompareBtn.addEventListener("click", function () {
        location.href = "./compare.html";
      });
    }
    if (copilotExportBtn) {
      copilotExportBtn.addEventListener("click", function () {
        var topCode = rt.querySelector("[data-top5-list] [data-exp-start]");
        var code = topCode ? String(topCode.getAttribute("data-exp-start") || "") : "";
        if (!code) {
          alert("먼저 조건을 적용해 실험 시작 후보를 선택하세요.");
          return;
        }
        location.href = "./experiment-log.html?code=" + encodeURIComponent(code);
      });
    }
    rt.querySelector("[data-reset-filters]").addEventListener("click", function () {
      s.mode = "AND";
      s.keyword = "";
      s.aiQuery = "";
      s.formulationGoal = "";
      s.targetProduct = [];
      s.targetProperty = [];
      s.materialFacet = [];
      s.materialGoal = "";
      s.materialIds = [];
      aiRuntime.activePayload = null;
      aiRuntime.activeKey = "";
      aiStatus("질의를 입력하면 AI 검색이 실행됩니다.");
      sync();
      apply();
    });
  }

  function list(text) {
    var a = pp(text);
    return a.length ? "<ul class='plain-list'>" + a.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" : "<p class='detail-block'>정보 없음</p>";
  }
  function cleanFormulationDisplay(text) {
    var raw = String(text || "").trim();
    if (!raw) return "";
    if (any(raw, ["환산불가", "missing", "undefined", "null", "n/a"])) return "";
    return raw;
  }
  function reproCleanLine(text, fallback, maxLen) {
    var out = String(text || "").replace(/\s+/g, " ").trim();
    if (!out) return String(fallback || "-");
    if (isProblemDisplayText(out)) return String(fallback || "-");
    var cap = Number(maxLen || 180);
    if (cap > 0 && out.length > cap) out = out.slice(0, cap - 3) + "...";
    return out;
  }
  function splitFormulaChunks(text) {
    return String(text || "")
      .split(/[|\n]+/)
      .map(function (x) { return x.trim(); })
      .filter(Boolean);
  }
  function normalizeFormulaName(raw) {
    var out = String(raw || "").replace(/^[\-:•·\s]+/, "").replace(/[\-:•·\s]+$/, "").trim();
    if (!out) return "-";
    if (out.length > 80) out = out.slice(0, 77) + "...";
    return out;
  }
  function parseFormulaChunk(chunk) {
    var raw = String(chunk || "").trim();
    if (!raw) return null;
    var low = raw.toLowerCase();
    if (!/\d/.test(raw)) {
      if (any(low, ["소량", "적당량", "trace", "small amount", "few"])) {
        return { raw: raw, ambiguous: true, reason: "정량 수치 없음(소량/적당량)" };
      }
      return { raw: raw, ignored: true };
    }
    if (/\d+\s*(?:~|-|to)\s*\d+/i.test(raw) || /\d+\.\d+\.\d+/.test(raw)) {
      return { raw: raw, ambiguous: true, reason: "범위값/불명확 수치 포함" };
    }
    var unitMatch = raw.match(/(\d+(?:\.\d+)?)\s*(kg|g|wt\s*%|%|parts?|phr)/i);
    if (!unitMatch) {
      return { raw: raw, ambiguous: true, reason: "단위 또는 기준(wt%/parts/g) 식별 불가" };
    }
    var value = Number(unitMatch[1]);
    if (!(value > 0)) return { raw: raw, ambiguous: true, reason: "유효 수치 없음" };
    var unitRaw = unitMatch[2].toLowerCase().replace(/\s+/g, "");
    var kind = "unknown";
    if (unitRaw === "kg") kind = "kg";
    else if (unitRaw === "g") kind = "g";
    else if (unitRaw === "%" || unitRaw.indexOf("wt") >= 0) kind = "wt_percent";
    else if (unitRaw.indexOf("part") >= 0 || unitRaw === "phr") kind = "parts";
    var name = normalizeFormulaName(raw.slice(0, unitMatch.index));
    if (name === "-") {
      var tail = raw.slice(unitMatch.index + unitMatch[0].length).trim();
      if (tail) name = normalizeFormulaName(tail);
    }
    return {
      raw: raw,
      name: name,
      value: value,
      kind: kind,
      unit: unitMatch[2],
      ratioText: reproCleanLine(value + " " + unitMatch[2], "-", 60),
    };
  }
  function normalizeRecipeReproData(recipe) {
    var r = recipe || {};
    var f1 = String(r.formulation1kg || "").trim();
    var f1Safe = cleanFormulationDisplay(f1);
    var raw = String(r.formulationRaw || "").trim();
    var ing = String(r.ingredientsRaw || "").trim();
    var proc = String(r.processSopRaw || "").trim();
    var sop = Array.isArray(r.sopSteps) ? r.sopSteps.map(function (x) { return reproCleanLine(x, "", 240); }).filter(Boolean) : [];
    return {
      formulation1kgText: f1,
      formulation1kgSafe: f1Safe,
      formulationRawText: raw,
      ingredientsRawText: ing,
      processRawText: proc,
      sopSteps: sop,
      hasFormula: !!(f1 || raw),
    };
  }
  function detectFormulaBasis(recipe) {
    var d = normalizeRecipeReproData(recipe);
    var directChunks = splitFormulaChunks(d.formulation1kgSafe);
    var directItems = directChunks.map(parseFormulaChunk).filter(Boolean);
    var directUnitKinds = directItems.map(function (x) { return x.kind; }).filter(Boolean);
    if (directItems.length >= 2 && directUnitKinds.every(function (k) { return k === "g" || k === "kg"; })) {
      return { key: "direct_1kg", label: "1kg 기준 직접 배합값", source: "formulation1kg" };
    }
    var rawItems = splitFormulaChunks(d.formulationRawText).map(parseFormulaChunk).filter(Boolean);
    var rawKinds = rawItems.map(function (x) { return x.kind; }).filter(Boolean);
    if (rawKinds.length >= 2 && rawKinds.every(function (k) { return k === "wt_percent"; })) {
      return { key: "wt_percent", label: "wt% 기준", source: "formulationRaw" };
    }
    if (rawKinds.length >= 2 && rawKinds.every(function (k) { return k === "parts"; })) {
      return { key: "parts", label: "parts by weight 기준", source: "formulationRaw" };
    }
    if (rawKinds.length >= 2 && rawKinds.every(function (k) { return k === "g" || k === "kg"; })) {
      return { key: "absolute_batch", label: "원문 총량 기준(g/kg)", source: "formulationRaw" };
    }
    if (rawItems.some(function (x) { return x.ambiguous; })) {
      return { key: "ambiguous", label: "배합 기준 불명확", source: "formulationRaw" };
    }
    return { key: "unknown", label: "배합 기준 미확인", source: "unknown" };
  }
  function buildOneKgRowsFromItems(items, mode, isDirect) {
    if (!items.length) return null;
    var rows = [];
    var totalSource = items.reduce(function (acc, x) { return acc + Number(x.value || 0); }, 0);
    if (!(totalSource > 0)) return null;
    if (mode === "wt_percent" || mode === "parts") {
      items.forEach(function (x) {
        var grams = 1000 * Number(x.value || 0) / totalSource;
        rows.push({
          name: x.name || "-",
          ratioText: reproCleanLine(x.value + " " + x.unit, "-", 64),
          grams: grams,
          note: mode === "wt_percent" ? "wt% 비례 환산" : "parts 비례 환산",
        });
      });
      return rows;
    }
    if (mode === "absolute_batch") {
      var scale = 1000 / totalSource;
      items.forEach(function (x) {
        var g = x.kind === "kg" ? Number(x.value || 0) * 1000 : Number(x.value || 0);
        rows.push({
          name: x.name || "-",
          ratioText: reproCleanLine(x.value + " " + x.unit, "-", 64),
          grams: g * scale,
          note: "원문 총량 비례 환산",
        });
      });
      return rows;
    }
    if (isDirect && mode === "direct_1kg") {
      items.forEach(function (x) {
        var g2 = x.kind === "kg" ? Number(x.value || 0) * 1000 : Number(x.value || 0);
        rows.push({
          name: x.name || "-",
          ratioText: reproCleanLine(x.value + " " + x.unit, "-", 64),
          grams: g2,
          note: "1kg 원문 직접값",
        });
      });
      return rows;
    }
    return null;
  }
  function buildOneKgBatch(recipe) {
    var d = normalizeRecipeReproData(recipe);
    var directItems = splitFormulaChunks(d.formulation1kgSafe).map(parseFormulaChunk).filter(Boolean);
    var directAmbiguous = directItems.filter(function (x) { return x.ambiguous; });
    var directValid = directItems.filter(function (x) { return !x.ambiguous && !x.ignored; });
    if (d.formulation1kgSafe && directValid.length >= 2 && directValid.every(function (x) { return x.kind === "g" || x.kind === "kg"; })) {
      var directRows = buildOneKgRowsFromItems(directValid, "direct_1kg", true) || [];
      var directTotal = directRows.reduce(function (acc, x) { return acc + Number(x.grams || 0); }, 0);
      return {
        statusKey: "direct",
        classCode: "A",
        classLabel: "A. 1kg 기준 직접 표시 가능",
        basisLabel: "1kg 기준 직접 배합값",
        rows: directRows,
        totalGrams: directTotal,
        totalError: directTotal - 1000,
        reason: "",
      };
    }
    var rawItems = splitFormulaChunks(d.formulationRawText).map(parseFormulaChunk).filter(Boolean);
    var rawAmbiguous = rawItems.filter(function (x) { return x.ambiguous; });
    var rawValid = rawItems.filter(function (x) { return !x.ambiguous && !x.ignored; });
    function allKind(kind) {
      return rawValid.length >= 2 && rawValid.every(function (x) { return x.kind === kind; });
    }
    var mode = "";
    if (allKind("wt_percent")) mode = "wt_percent";
    else if (allKind("parts")) mode = "parts";
    else if (rawValid.length >= 2 && rawValid.every(function (x) { return x.kind === "g" || x.kind === "kg"; })) mode = "absolute_batch";
    if (mode) {
      var convRows = buildOneKgRowsFromItems(rawValid, mode, false) || [];
      var convTotal = convRows.reduce(function (acc, x) { return acc + Number(x.grams || 0); }, 0);
      var basisMap = {
        wt_percent: "wt% 기준",
        parts: "parts by weight 기준",
        absolute_batch: "원문 총량 기준(g/kg)"
      };
      return {
        statusKey: "convertible",
        classCode: "B",
        classLabel: "B. 1kg 기준 환산 가능(원문 비율 → 환산)",
        basisLabel: basisMap[mode] || "원문 비율 기준",
        rows: convRows,
        totalGrams: convTotal,
        totalError: convTotal - 1000,
        reason: "",
      };
    }
    var reason = "필수 수치 부족";
    if (!d.hasFormula) reason = "배합 수치 누락";
    else if (rawAmbiguous.length || directAmbiguous.length) reason = "범위값/기준 불명확";
    else if (any(d.formulationRawText.toLowerCase(), ["w/b", "solid", "고형분", "액상", "몰비"])) reason = "액상/고형분/몰비 기준 불명확";
    else if (d.formulation1kgText && any(d.formulation1kgText.toLowerCase(), ["환산불가", "missing"])) reason = "1kg 원문이 환산불가로 표기";
    return {
      statusKey: "not_convertible",
      classCode: "C",
      classLabel: "C. 1kg 기준 환산 불가",
      basisLabel: "배합 기준 불명확",
      rows: [],
      totalGrams: 0,
      totalError: 0,
      reason: reason,
    };
  }
  function canConvertTo1kg(recipe) {
    var batch = buildOneKgBatch(recipe);
    return {
      ok: batch.statusKey !== "not_convertible",
      statusKey: batch.statusKey,
      classCode: batch.classCode,
      reason: batch.reason || "",
    };
  }
  function buildProcessSteps(recipe) {
    var d = normalizeRecipeReproData(recipe);
    var out = [];
    if (d.sopSteps && d.sopSteps.length) {
      out = d.sopSteps.slice(0, 12);
    } else if (d.processRawText) {
      var parts = splitFormulaChunks(d.processRawText);
      if (parts.length <= 1) {
        parts = d.processRawText.split(/\s*\d+\)\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
      }
      out = parts.map(function (x) { return reproCleanLine(x, "", 220); }).filter(Boolean).slice(0, 12);
    }
    var joined = out.join(" ").toLowerCase();
    if (out.length < 2 || any(joined, ["미기재", "불명", "unknown", "missing", "확인 필요"])) return [];
    return out;
  }
  function buildReproWarnings(recipe) {
    var d = normalizeRecipeReproData(recipe);
    var conv = canConvertTo1kg(recipe);
    var steps = buildProcessSteps(recipe);
    var out = [];
    if (!d.hasFormula) out.push("배합 수치 누락");
    if (!conv.ok) out.push("1kg 기준 환산 불가: " + (conv.reason || "불가 사유 확인 필요"));
    if (!steps.length) out.push("제조순서 데이터 없음 (원문에서 확인되지 않음)");
    if (!any((d.processRawText || "").toLowerCase(), ["경화", "양생", "curing", "dry", "건조"])) out.push("경화/양생 조건 누락 가능");
    if (recipe && recipe.tier !== "A") out.push("재현 정보 부족 (탐색형 재현 권장)");
    return uniqueShortLines(out, 6);
  }
  function recipeReproPack(recipe) {
    var r = recipe || null;
    if (!r) {
      return {
        statusKey: "not_convertible",
        classCode: "C",
        classLabel: "C. 1kg 기준 환산 불가",
        basisLabel: "배합 기준 불명확",
        rows: [],
        totalGrams: 0,
        totalError: 0,
        reason: "레시피 정보 없음",
        rawSummary: ["원문 배합 정보 없음"],
        processSteps: [],
        warnings: ["레시피 데이터 없음"],
      };
    }
    if (r._reproPackCache) return r._reproPackCache;
    var basis = detectFormulaBasis(r);
    var batch = buildOneKgBatch(r);
    var normData = normalizeRecipeReproData(r);
    var processSteps = buildProcessSteps(r);
    var warnings = buildReproWarnings(r);
    var rawSummary = [];
    if (normData.formulation1kgText) rawSummary.push("1kg 원문: " + reproCleanLine(normData.formulation1kgText, "-", 180));
    if (normData.formulationRawText) rawSummary.push("원문 배합비: " + reproCleanLine(normData.formulationRawText, "-", 180));
    if (normData.ingredientsRawText) rawSummary.push("원료 목록: " + reproCleanLine(normData.ingredientsRawText, "-", 180));
    if (!rawSummary.length) rawSummary.push("원문 배합 정보 없음");
    var pack = {
      statusKey: batch.statusKey,
      classCode: batch.classCode,
      classLabel: batch.classLabel,
      basisLabel: batch.basisLabel || basis.label,
      rows: batch.rows || [],
      totalGrams: Number(batch.totalGrams || 0),
      totalError: Number(batch.totalError || 0),
      reason: batch.reason || "",
      rawSummary: rawSummary,
      processSteps: processSteps,
      warnings: warnings,
    };
    r._reproPackCache = pack;
    return pack;
  }
  function reproPackBadgeHtml(pack) {
    var p = pack || recipeReproPack(null);
    var cls = p.statusKey === "direct" ? "success" : (p.statusKey === "convertible" ? "pending" : "failure");
    return '<span class="summary-chip ' + esc(cls) + '" data-repro-status data-repro-class="' + esc(p.classCode || "C") + '">' + esc(p.classLabel || "C. 1kg 기준 환산 불가") + "</span>";
  }
  function reproPackTableRowsHtml(pack, limit) {
    var p = pack || recipeReproPack(null);
    var rows = Array.isArray(p.rows) ? p.rows.slice(0, limit || p.rows.length) : [];
    if (!rows.length) {
      return "<tr><td colspan='4'>1kg 기준 배합표를 생성할 수 없습니다.</td></tr>";
    }
    return rows.map(function (x) {
      var g = Number(x.grams || 0);
      var gText = g > 0 ? g.toFixed(1) + " g" : "-";
      return "<tr data-repro-row><td>" + esc(x.name || "-") + "</td><td>" + esc(x.ratioText || "-") + "</td><td>" + esc(gText) + "</td><td>" + esc(x.note || "-") + "</td></tr>";
    }).join("");
  }
  function reproPackBlockHtmlFromPack(pack, opts) {
    var p = pack || recipeReproPack(null);
    var compact = !!(opts && opts.compact);
    var ctx = String((opts && opts.context) || "common");
    var rowLimit = compact ? 5 : 24;
    var stepLimit = compact ? 4 : 12;
    var warnLimit = compact ? 4 : 8;
    var totalText = p.rows.length ? (p.totalGrams.toFixed(1) + " g") : "-";
    var diffText = p.rows.length ? (Math.abs(p.totalError || 0).toFixed(1) + " g") : "-";
    var reasonLine = p.statusKey === "not_convertible"
      ? ("<p class='detail-block'><strong>불가 사유:</strong> " + esc(p.reason || "필수 정보 부족") + "</p>")
      : ("<p class='detail-block'><strong>환산 기준:</strong> " + esc(p.basisLabel || "-") + "</p>");
    var steps = (p.processSteps || []).slice(0, stepLimit);
    var warns = (p.warnings || []).slice(0, warnLimit);
    return '<div class="repro-pack ' + (compact ? "is-compact" : "") + '" data-repro-pack data-repro-context="' + esc(ctx) + '" data-repro-status-key="' + esc(p.statusKey || "not_convertible") + '">'
      + '<section class="repro-pack-section"><h4>1) 재현 가능 상태</h4><div class="repro-pack-status">' + reproPackBadgeHtml(p) + "</div>" + reasonLine + "</section>"
      + '<section class="repro-pack-section"><h4>2) 1kg 기준 배합표</h4><div class="table-wrap"><table class="data-table repro-pack-table" data-repro-table><thead><tr><th>성분</th><th>배합비(원문)</th><th>1kg 투입량</th><th>비고</th></tr></thead><tbody>' + reproPackTableRowsHtml(p, rowLimit) + "</tbody></table></div><p class='detail-block'>총합: <strong>" + esc(totalText) + "</strong> / 오차: " + esc(diffText) + "</p></section>"
      + '<section class="repro-pack-section"><h4>3) 원문 배합/비율 정보</h4><ul class="plain-list" data-repro-raw>' + (p.rawSummary || []).slice(0, compact ? 3 : 6).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></section>"
      + '<section class="repro-pack-section"><h4>4) 제조순서</h4>'
      + (steps.length
        ? ("<ol class='step-list' data-repro-process>" + steps.map(function (x, idx) { return "<li><span class='step-index'>" + String(idx + 1) + "</span><span><strong>Step " + String(idx + 1) + ":</strong> " + esc(x) + "</span></li>"; }).join("") + "</ol>")
        : "<p class='detail-block' data-repro-process>제조순서 데이터 없음 (원문에서 확인되지 않음)</p>")
      + "</section>"
      + '<section class="repro-pack-section"><h4>5) 주의사항 / 결측 정보</h4>'
      + (warns.length
        ? ("<ul class='plain-list' data-repro-warnings>" + warns.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>")
        : "<p class='detail-block' data-repro-warnings>-</p>")
      + "</section>"
      + "</div>";
  }
  function reproPackBlockHtml(recipe, opts) {
    return reproPackBlockHtmlFromPack(recipeReproPack(recipe), opts || {});
  }

  function reasonLabel(reason) {
    var map = {
      title: "제목 누락",
      target_product: "목표제품 누락",
      target_property: "목표물성 누락",
      key_ingredients: "핵심원료 누락",
      ingredients_all: "전체 원료 누락",
      process_sop: "공정 SOP 누락",
      formulation_1kg: "1kg 배합 누락",
      formulation_1kg_non_reproducible: "1kg 배합 환산 불가/비재현",
      missing_formulation_flag: "missing_formulation 플래그",
    };
    return map[reason] || reason;
  }
  function reproductionBasis(r) {
    var missing = (r.partialReasons || []).map(reasonLabel);
    if (r.tier === "A") {
      var reproWhy = [];
      reproWhy.push(!r.promotedToA ? "엄격 A 기준을 충족했습니다." : "B1 승격 기준을 충족했습니다.");
      reproWhy.push("목표조건/핵심원료/SOP 정보가 재현 판단에 충분합니다.");
      return {
        reproducible: reproWhy,
        reference: ["참고용 분류 아님"],
        missing: missing.length ? missing : ["핵심 누락 항목 없음"],
      };
    }
    var referenceWhy = ["B 등급(참고용)으로 분류되었습니다.", "재현 전 검토가 필요한 레시피입니다."];
    return {
      reproducible: ["재현 가능 근거가 충분하지 않습니다."],
      reference: referenceWhy,
      missing: missing.length ? missing : ["세부 누락 사유 점검 필요"],
    };
  }
  function additiveAdjustmentPlan(r) {
    var materials = (r.materialHits || []).map(function (h) { return MM[h.materialId] || null; }).filter(Boolean)
      .filter(function (m) { return isAdditiveMaterial(m); });
    var seen = {};
    var rows = [];
    materials.forEach(function (m) {
      if (seen[m.materialId]) return;
      seen[m.materialId] = true;
      var evidence = materialEvidenceSummary(m.materialId);
      var risk = materialRiskText(m);
      var expected = materialExpectedChangeText(m, inferGoalDefForRecipe(r));
      var rangeText = materialFormulationRangeText(m);
      var diff = materialExperimentDifficulty(m, risk, "중립", rangeText);
      rows.push({
        material: m,
        label: materialDisplayLabel(m),
        role: materialRoleText(m),
        expected: expected,
        risk: risk,
        rangeText: rangeText,
        difficulty: diff,
        successHits: evidence.success || 0,
        usageHits: evidence.usage || 0,
        alternatives: alternativeMaterials(m.materialId, 2),
      });
    });
    rows.sort(function (a, b) {
      if (b.successHits !== a.successHits) return b.successHits - a.successHits;
      if (b.usageHits !== a.usageHits) return b.usageHits - a.usageHits;
      return a.label.localeCompare(b.label);
    });
    var core = rows.slice(0, 3);
    var inc = rows.filter(function (x) {
      return any(x.expected, ["향상", "강화", "개선", "increase", "boost"]) && !any(x.risk, ["저하", "감소", "위험", "warning"]);
    }).slice(0, 3);
    var dec = rows.filter(function (x) {
      return any(x.risk, ["저하", "감소", "위험", "warning", "불량", "주의"]);
    }).slice(0, 3);
    var cautious = rows.filter(function (x) {
      return x.difficulty === "높음" || any(x.risk, ["주의", "위험", "warning"]);
    }).slice(0, 3);
    return {
      core: core,
      increase: inc,
      decrease: dec,
      cautious: cautious,
    };
  }
  function detailAdditiveInsights(r) {
    var hits = (r.materialHits || []).map(function (h) { return MM[h.materialId] || null; }).filter(Boolean)
      .filter(function (m) { return isAdditiveMaterial(m); });
    if (!hits.length) return [];
    var seen = {};
    var rows = [];
    hits.forEach(function (m) {
      if (seen[m.materialId]) return;
      seen[m.materialId] = true;
      rows.push({
        material: m,
        facetLabel: additiveFacetLabel(materialPrimaryAdditiveFacet(m)),
        why: materialRoleText(m),
        expected: materialExpectedChangeText(m, null),
        risk: materialRiskText(m),
        alternatives: alternativeMaterials(m.materialId, 2),
      });
    });
    return rows.slice(0, 5);
  }
  function inferGoalDefForRecipe(r) {
    var src = [r.targetProperty || "", r.targetProduct || "", r.application || ""].join(" ").toLowerCase();
    var defs = materialGoalDefs();
    for (var i = 0; i < defs.length; i += 1) {
      var d = defs[i];
      if ((d.keywords || []).some(function (kw) { return src.indexOf(String(kw || "").toLowerCase()) >= 0; })) {
        return d;
      }
    }
    return null;
  }
  function detailUpgradeAdditiveSuggestions(r, currentRows) {
    var existing = {};
    (currentRows || []).forEach(function (x) { existing[x.material.materialId] = true; });
    var out = [];
    var seen = {};
    function pushRow(m, reason, score) {
      if (!m || !isAdditiveMaterial(m) || existing[m.materialId] || seen[m.materialId]) return;
      seen[m.materialId] = true;
      out.push({
        material: m,
        facetLabel: additiveFacetLabel(materialPrimaryAdditiveFacet(m)),
        role: materialRoleText(m),
        expected: materialExpectedChangeText(m, null),
        risk: materialRiskText(m),
        alternatives: alternativeMaterials(m.materialId, 2),
        reason: reason || "목표 물성 보완 후보",
        score: Number(score || 0),
      });
    }
    (currentRows || []).forEach(function (x) {
      (x.alternatives || []).forEach(function (m) {
        pushRow(m, materialDisplayLabel(x.material) + " 보완/대체 후보", 8);
      });
    });
    var goalDef = inferGoalDefForRecipe(r);
    if (goalDef) {
      materialCandidatesForGoal(goalDef.key).forEach(function (x) {
        if (!isAdditiveMaterial(x.material)) return;
        pushRow(x.material, goalDef.label + " 강화 후보", 6 + Number(x.score || 0));
      });
    }
    out.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return materialDisplayLabel(a.material).localeCompare(materialDisplayLabel(b.material));
    });
    return out.slice(0, 5);
  }
  function recipeStoredMeta(code) {
    var map = dataAdminRecipeMetaG();
    var key = String(code || "").trim();
    var row = map[key];
    return row && typeof row === "object" ? row : {};
  }
  function recipeFallbackReproGap(r) {
    var pack = recipeReproPack(r);
    var gaps = [];
    if (!String(r.formulation1kg || r.formulationRaw || "").trim()) gaps.push("formulation_missing");
    if (!String(r.processSopRaw || "").trim()) gaps.push("process_missing");
    if (pack.statusKey === "not_convertible") {
      var reason = String(pack.reason || "").toLowerCase();
      if (any(reason, ["불명확", "단위", "기준"])) gaps.push("unit_unclear");
      if (any(reason, ["총량", "missing", "부족"])) gaps.push("total_batch_missing");
    }
    return dataAdminUnique(gaps, 8);
  }
  function recommendationRiskLevel(riskText) {
    var src = String(riskText || "").toLowerCase();
    if (any(src, ["고위험", "high", "warning", "위험", "불량", "crack"])) return "high";
    if (any(src, ["주의", "risk", "민감", "sensitivity"])) return "medium";
    return "low";
  }
  function recommendationDifficultyLevel(difficultyText) {
    var src = String(difficultyText || "").toLowerCase();
    if (src.indexOf("높음") >= 0 || src.indexOf("hard") >= 0) return "hard";
    if (src.indexOf("보통") >= 0 || src.indexOf("medium") >= 0) return "medium";
    return "easy";
  }
  function inferImprovementIntents(r, reproGap, qualityReason, analytics) {
    var intents = [];
    var goal = String((r && r.targetProperty) || "").toLowerCase();
    var reasons = (qualityReason || []).map(function (x) { return String(x || "").toLowerCase(); }).join(" | ");
    var gaps = (reproGap || []).map(function (x) { return String(x || ""); });
    if (gaps.indexOf("process_missing") >= 0 || gaps.indexOf("curing_missing") >= 0) intents.push("improve curing");
    if (gaps.indexOf("formulation_missing") >= 0 || gaps.indexOf("unit_unclear") >= 0 || gaps.indexOf("total_batch_missing") >= 0) intents.push("stabilize formulation");
    if (gaps.indexOf("alias_unresolved") >= 0) intents.push("reduce variability");
    if (any(goal, ["내수", "water"])) intents.push("improve water resistance");
    else if (any(goal, ["유연", "flex"])) intents.push("increase flexibility");
    else if (any(goal, ["경량", "light"])) intents.push("reduce density");
    else if (any(goal, ["강도", "strength"])) intents.push("increase strength");
    if (analytics && Number(analytics.failCount || 0) > Number(analytics.successCount || 0)) intents.push("reduce cracking");
    if (any(reasons, ["근거 약", "weak", "실패"])) intents.push("improve reproducibility");
    return dataAdminUnique(intents, 4);
  }
  function roleDemandForRecipe(r, inferredRoles, reproGap, analytics) {
    var goal = String((r && r.targetProperty) || "").toLowerCase();
    var counts = {};
    (inferredRoles || []).forEach(function (x) {
      var k = String(x.role || "");
      if (!k) return;
      counts[k] = (counts[k] || 0) + 1;
    });
    var gaps = (reproGap || []).map(function (x) { return String(x || ""); });
    var demand = [];
    function push(role, weight, reason) {
      if (!role) return;
      var prev = demand.find(function (x) { return x.role === role; });
      if (prev) {
        prev.weight = Math.max(prev.weight, Number(weight || 0));
        prev.reason = reason || prev.reason;
        return;
      }
      demand.push({ role: role, weight: Number(weight || 0), reason: reason || "role 보강" });
    }
    if (!counts.binder) push("binder", 34, "binder 부족");
    if (!counts.modifier) push("modifier", 18, "modifier 보강");
    if (gaps.indexOf("curing_missing") >= 0 || gaps.indexOf("process_missing") >= 0) push("curing_accelerator", 28, "경화/공정 안정화 필요");
    if (analytics && Number(analytics.failCount || 0) > Number(analytics.successCount || 0)) {
      push("curing_accelerator", 24, "실패율 보정");
      push("reinforcement", 20, "균열/재현성 보정");
    }
    if (any(goal, ["강도", "strength"])) {
      push("reinforcement", 24, "강도 보강");
      if (!counts.binder) push("binder", 36, "결합력 보강");
    }
    if (any(goal, ["내수", "water"])) push("modifier", 26, "표면/흡수 제어");
    if (any(goal, ["경량", "light", "단열"])) push("foaming_agent", 24, "경량/단열 보강");
    if (any(goal, ["내화", "난연"])) push("filler", 16, "무기질 filler 보강");
    if (!demand.length) push("modifier", 10, "기본 개선");
    demand.sort(function (a, b) { return b.weight - a.weight; });
    return demand.slice(0, 4);
  }
  function roleDemandSummaryLine(demand) {
    if (!Array.isArray(demand) || !demand.length) return "role demand 없음";
    return demand.map(function (x) {
      return x.role + " (" + x.reason + ")";
    }).join(" / ");
  }
  function additiveCandidatePoolForRecipe(r, options) {
    var opts = options || {};
    var demandMap = {};
    (opts.roleDemand || []).forEach(function (x) {
      if (!x || !x.role) return;
      demandMap[String(x.role)] = x;
    });
    var expRows = expSessionsG().filter(function (s) {
      return String(s.baseRecipeCode || s.recipeCode || "") === String((r && r.code) || "");
    });
    var expBlob = expRows.map(function (s) {
      return [s.evaluation || "", s.resultSignalText || "", s.observationText || "", s.processMemoText || ""].join(" ");
    }).join(" ").toLowerCase();
    var goalBlob = [r.targetProperty || "", r.targetProduct || "", r.application || ""].join(" ").toLowerCase();
    var pool = [];
    var seen = {};
    function push(m, baseScore, sourceLabel) {
      if (!m || !m.materialId || !isAdditiveMaterial(m) || seen[m.materialId]) return;
      seen[m.materialId] = true;
      var evidence = materialEvidenceSummary(m.materialId);
      var riskText = materialRiskText(m);
      var expected = materialExpectedChangeText(m, inferGoalDefForRecipe(r));
      var difficulty = materialExperimentDifficulty(m, riskText, "중립", materialFormulationRangeText(m));
      var rolePack = inferMaterialRoleForMaterial(m, { goalBlob: goalBlob, expBlob: expBlob });
      var roleKey = rolePack.role || "modifier";
      var roleBoost = demandMap[roleKey] ? Number(demandMap[roleKey].weight || 0) : (Object.keys(demandMap).length ? -4 : 0);
      var score = Number(baseScore || 0)
        + Number(evidence.success || 0) * 2
        + Math.min(8, Number(evidence.usage || 0))
        + roleBoost
        + Math.round(Number(rolePack.confidence || 0) * 12);
      pool.push({
        material: m,
        additive: materialDisplayLabel(m),
        effect: expected,
        role: materialRoleText(m),
        roleKey: roleKey,
        roleConfidence: Number(rolePack.confidence || 0),
        roleConfidenceText: rolePack.confidenceText || roleConfidenceLabel(rolePack.confidence || 0),
        roleReason: demandMap[roleKey] ? String(demandMap[roleKey].reason || "") : "",
        riskText: riskText,
        risk: recommendationRiskLevel(riskText),
        difficultyRaw: difficulty,
        difficulty: recommendationDifficultyLevel(difficulty),
        source: sourceLabel || "pool",
        score: score,
        evidence: evidence,
      });
    }
    (r.materialHits || []).forEach(function (h) {
      var mm = MM[h.materialId] || null;
      if (mm) push(mm, 60, "recipe-material");
    });
    var goalDef = inferGoalDefForRecipe(r);
    if (goalDef) {
      materialCandidatesForGoal(goalDef.key).slice(0, 20).forEach(function (x) {
        if (!x || !x.material) return;
        push(x.material, 40 + Number(x.score || 0), "goal-candidate");
      });
    }
    if (!pool.length) {
      M.forEach(function (m) {
        if (!isAdditiveMaterial(m)) return;
        push(m, 10, "global-fallback");
      });
    }
    pool.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.additive.localeCompare(b.additive);
    });
    return pool.slice(0, 40);
  }
  function pickRecommendationByStrategy(pool, strategy, usedMap) {
    var rows = (pool || []).filter(function (x) { return !usedMap[x.material.materialId]; });
    var filtered = rows;
    if (strategy === "Conservative") {
      filtered = rows.filter(function (x) { return x.risk === "low" && x.difficulty === "easy"; });
      if (!filtered.length) filtered = rows.filter(function (x) { return x.risk !== "high"; });
    } else if (strategy === "Balanced") {
      filtered = rows.filter(function (x) { return x.risk !== "high"; });
      if (!filtered.length) filtered = rows;
    } else if (strategy === "Aggressive") {
      filtered = rows.filter(function (x) { return x.risk === "high" || x.difficulty === "hard"; });
      if (!filtered.length) filtered = rows.slice().reverse();
    }
    return filtered[0] || rows[0] || null;
  }
  function generateAdditiveRecommendations(recipe) {
    var r = recipe || {};
    if (!r.code) return [];
    var stored = recipeStoredMeta(r.code);
    var reproGap = Array.isArray(stored.reproGap) && stored.reproGap.length
      ? stored.reproGap.slice(0, 8)
      : recipeFallbackReproGap(r);
    var qualityReason = Array.isArray(stored.qualityReason) ? stored.qualityReason.slice(0, 8) : [];
    var analytics = calculateReproAnalytics(r.code);
    var intents = inferImprovementIntents(r, reproGap, qualityReason, analytics);
    var inferredRoles = inferMaterialRoles(r);
    var roleDemand = roleDemandForRecipe(r, inferredRoles, reproGap, analytics);
    var pool = additiveCandidatePoolForRecipe(r, { roleDemand: roleDemand });
    var used = {};
    var strategies = ["Conservative", "Balanced", "Aggressive"];
    var out = strategies.map(function (strategy) {
      var pick = pickRecommendationByStrategy(pool, strategy, used);
      if (!pick) {
        return {
          strategy: strategy,
          additive: "-",
          effect: "additive 후보 데이터 부족",
          risk: strategy === "Aggressive" ? "high" : (strategy === "Balanced" ? "medium" : "low"),
          difficulty: strategy === "Aggressive" ? "hard" : (strategy === "Balanced" ? "medium" : "easy"),
          intent: intents[0] || "improve reproducibility",
          role: roleDemand[0] ? roleDemand[0].role : "modifier",
          roleReason: roleDemand[0] ? roleDemand[0].reason : "role 보강",
          roleConfidence: "0%",
          roleDemandLine: roleDemandSummaryLine(roleDemand),
        };
      }
      used[pick.material.materialId] = true;
      var intent = intents[0] || "improve reproducibility";
      if (strategy === "Balanced" && intents[1]) intent = intents[1];
      if (strategy === "Aggressive" && intents[2]) intent = intents[2];
      return {
        strategy: strategy,
        additive: pick.additive,
        effect: intent + " · " + pick.effect,
        risk: pick.risk,
        difficulty: pick.difficulty,
        intent: intent,
        role: pick.roleKey || "modifier",
        roleReason: pick.roleReason || (roleDemand[0] ? roleDemand[0].reason : ""),
        roleConfidence: pick.roleConfidenceText || roleConfidenceLabel(pick.roleConfidence || 0),
        roleDemandLine: roleDemandSummaryLine(roleDemand),
        source: pick.source,
      };
    });
    return out;
  }
  function additiveSummaryCards(rows, emptyText, includeReason) {
    if (!rows.length) return "<p class='detail-block'>" + esc(emptyText) + "</p>";
    return rows.map(function (x) {
      var altText = x.alternatives.length
        ? x.alternatives.map(function (a) { return materialDisplayLabel(a); }).join(", ")
        : "대체 후보 탐색 필요";
      return "<article class='list-link'><strong>" + esc(materialDisplayLabel(x.material)) + " (" + esc(x.facetLabel) + ")</strong>"
        + "<span>역할: " + esc(x.role || x.why || "-") + " | 예상 변화: " + esc(x.expected || "-") + "</span>"
        + "<span class='additive-card-meta'>예상 리스크: " + esc(x.risk || "-") + "</span>"
        + "<details class='card-more'><summary>더보기</summary>"
        + (includeReason ? "<span class='additive-card-meta'>선정 근거: " + esc(x.reason || "목표 물성/원료 해석 기반") + "</span>" : "")
        + "<span class='additive-card-meta'>대체 물질: " + esc(altText) + "</span>"
        + "</details></article>";
    }).join("");
  }
  function additivePlanCards(rows, emptyText) {
    if (!rows.length) return "<p class='detail-block'>" + esc(emptyText) + "</p>";
    return rows.map(function (x) {
      var altText = (x.alternatives || []).length
        ? x.alternatives.map(function (a) { return materialDisplayLabel(a); }).join(", ")
        : "대체 후보 탐색 필요";
      return "<article class='list-link'><strong>" + esc(x.label || materialDisplayLabel(x.material)) + "</strong>"
        + "<span>역할: " + esc(x.role || "-") + " | 예상 변화: " + esc(x.expected || "-") + "</span>"
        + "<span class='additive-card-meta'>리스크: " + esc(x.risk || "-") + " | 난이도: " + esc(x.difficulty || "보통") + "</span>"
        + "<details class='card-more'><summary>더보기</summary>"
        + "<span class='additive-card-meta'>배합 범위: " + esc(x.rangeText || "-") + "</span>"
        + "<span class='additive-card-meta'>대체 후보: " + esc(altText) + "</span>"
        + "<span class='additive-card-meta'>성공 근거: " + esc(String(x.successHits || 0)) + "건</span>"
        + "</details></article>";
    }).join("");
  }

  function dataAdminRecipeMetaG() {
    var raw = jget(K.dataAdminRecipeMeta, {});
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    return raw;
  }
  function dataAdminRecipeMetaS(map) {
    jset(K.dataAdminRecipeMeta, map && typeof map === "object" ? map : {});
  }
  function dataAdminMaterialMetaG() {
    var raw = jget(K.dataAdminMaterialMeta, {});
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    return raw;
  }
  function dataAdminMaterialMetaS(map) {
    jset(K.dataAdminMaterialMeta, map && typeof map === "object" ? map : {});
  }
  function dataAdminAliasMapG() {
    var raw = jget(K.dataAdminAliasMap, {});
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    return raw;
  }
  function dataAdminAliasMapS(map) {
    jset(K.dataAdminAliasMap, map && typeof map === "object" ? map : {});
  }
  function dataAdminNorm(v) {
    return String(v || "")
      .toLowerCase()
      .replace(/\(.*?\)/g, " ")
      .replace(/[^a-z0-9가-힣]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  function dataAdminSplit(text) {
    return String(text || "")
      .split(/[|,;\/\n]+/)
      .map(function (x) { return x.trim(); })
      .filter(Boolean);
  }
  function dataAdminUnique(list, limit) {
    var seen = {};
    var out = [];
    (list || []).forEach(function (x) {
      var t = String(x || "").trim();
      if (!t) return;
      var key = t.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      out.push(t);
    });
    return limit ? out.slice(0, limit) : out;
  }
  function dataAdminIssueLabel(key) {
    var map = {
      formulation_missing: "배합 수치 누락",
      unit_unclear: "단위/기준 불명확",
      total_batch_missing: "총량 기준 부족",
      process_missing: "제조순서 누락",
      curing_missing: "경화/양생 조건 누락",
      alias_unresolved: "alias 미해결",
      canonical_merge: "canonical merge 후보",
      evidence_weak: "근거 약함",
      variant_candidate: "Variant 실험 후보",
    };
    return map[key] || key;
  }
  function dataAdminSuggestedAction(key) {
    var map = {
      formulation_missing: "배합비 보강 필요",
      unit_unclear: "배합 기준 정규화 필요",
      total_batch_missing: "총량 기준 보강 필요",
      process_missing: "제조순서 보강 필요",
      curing_missing: "경화/양생 조건 보강 필요",
      alias_unresolved: "alias 정리 필요",
      canonical_merge: "canonical merge 검토",
      evidence_weak: "재현 근거 보강 필요",
      variant_candidate: "Variant 실험 세션 연결 검토",
    };
    return map[key] || "운영자 검토 필요";
  }
  function dataAdminImpactLabel(score) {
    var n = Number(score || 0);
    if (n >= 80) return "높음";
    if (n >= 45) return "보통";
    return "낮음";
  }
  function dataAdminQualityStatusOrder(status) {
    var map = { blocked: 0, weak: 1, partial: 2, ready: 3 };
    return map[String(status || "")] != null ? map[String(status || "")] : 9;
  }
  function dataAdminQualityStatusLabel(status) {
    var map = { ready: "ready", partial: "partial", weak: "weak", blocked: "blocked" };
    return map[String(status || "")] || "partial";
  }
  function dataAdminNowLabel(ts) {
    var n = Number(ts || 0);
    if (!(n > 0)) return "-";
    return new Date(n).toLocaleString("ko-KR", { hour12: false });
  }
  function dataAdminHasCuring(rawProcess) {
    return any(String(rawProcess || "").toLowerCase(), ["경화", "양생", "curing", "건조", "dry"]);
  }
  function dataAdminRecipeTextTokens(r) {
    var joined = [r.keyIngredientsRaw || "", r.ingredientsRaw || ""].join("|");
    var tokens = dataAdminSplit(joined)
      .map(function (x) { return x.replace(/\d+(\.\d+)?\s*(wt%|%|g|kg|parts?|phr)/ig, "").trim(); })
      .map(function (x) { return x.replace(/^[-:•·\s]+|[-:•·\s]+$/g, ""); })
      .filter(function (x) {
        if (!x) return false;
        if (x.length < 2) return false;
        if (isProblemDisplayText(x)) return false;
        if (any(x.toLowerCase(), ["water", "binder", "base", "mix", "paste", "powder", "slurry", "적당량", "소량"])) return false;
        return true;
      });
    return dataAdminUnique(tokens, 18);
  }
  function dataAdminMaterialMetaRow(material, metaMap) {
    var mid = material.materialId;
    var raw = metaMap[mid] && typeof metaMap[mid] === "object" ? metaMap[mid] : {};
    var baseAliases = dataAdminUnique(
      dataAdminSplit(material.aliases || "").concat(dataAdminSplit(material.standardNameVariants || "")),
      60
    );
    return {
      canonicalName: String(raw.canonicalName || material.standardName || material.materialId || "").trim(),
      aliases: Array.isArray(raw.aliases) ? dataAdminUnique(raw.aliases, 80) : baseAliases,
      unresolvedAliases: Array.isArray(raw.unresolvedAliases) ? dataAdminUnique(raw.unresolvedAliases, 40) : [],
      mergeCandidates: Array.isArray(raw.mergeCandidates) ? dataAdminUnique(raw.mergeCandidates, 20) : [],
      updatedAt: Number(raw.updatedAt || 0),
    };
  }
  function dataAdminAliasLookup(materialMetaMap) {
    var map = {};
    M.forEach(function (m) {
      var row = dataAdminMaterialMetaRow(m, materialMetaMap);
      [m.standardName, m.materialId].concat(row.aliases || []).forEach(function (tk) {
        var key = dataAdminNorm(tk);
        if (!key || map[key]) return;
        map[key] = m.materialId;
      });
    });
    return map;
  }
  function dataAdminRecipeAutoMeta(r, aliasLookup) {
    var normData = normalizeRecipeReproData(r);
    var reproPack = recipeReproPack(r);
    var processSteps = buildProcessSteps(r);
    var gaps = [];
    var aliasUnknown = [];
    if (!normData.hasFormula) gaps.push("formulation_missing");
    if (reproPack.statusKey === "not_convertible") {
      var reasonLow = String(reproPack.reason || "").toLowerCase();
      if (any(reasonLow, ["기준 불명확", "범위값", "단위"])) gaps.push("unit_unclear");
      if (any(reasonLow, ["필수 수치 부족", "총량", "missing"])) gaps.push("total_batch_missing");
      if (!any(reasonLow, ["기준 불명확", "범위값", "단위", "필수 수치 부족", "총량", "missing"])) gaps.push("total_batch_missing");
    }
    if (!processSteps.length) gaps.push("process_missing");
    if (!dataAdminHasCuring(normData.processRawText)) gaps.push("curing_missing");
    (r.materialHits || []).forEach(function (h) {
      if (!h.materialId || !MM[h.materialId]) {
        var txt = h.standardName || h.materialId || "";
        if (txt) aliasUnknown.push(txt);
      }
    });
    dataAdminRecipeTextTokens(r).forEach(function (tk) {
      var k = dataAdminNorm(tk);
      if (k && !aliasLookup[k]) aliasUnknown.push(tk);
    });
    aliasUnknown = dataAdminUnique(aliasUnknown, 8);
    if (aliasUnknown.length) gaps.push("alias_unresolved");
    gaps = dataAdminUnique(gaps, 8);

    var formulaComplete = !!normData.hasFormula;
    var processComplete = processSteps.length > 0;
    var aliasAmbiguous = aliasUnknown.length > 0;
    var status = "partial";
    if (formulaComplete && processComplete && !aliasAmbiguous && gaps.length === 0 && (reproPack.classCode === "A" || reproPack.classCode === "B")) status = "ready";
    else if (!formulaComplete || (reproPack.classCode === "C" && (!processComplete || aliasAmbiguous))) status = "blocked";
    else if (gaps.length >= 4 || recipeOutcomeBucket(r) === "failure") status = "weak";

    var reasons = [];
    if (status === "ready") reasons.push("formula/process/alias 충분");
    if (status === "partial") reasons.push("일부 누락 항목 보강 필요");
    if (status === "weak") reasons.push("추천 근거 또는 재현 정보가 약함");
    if (status === "blocked") reasons.push("재현 활용이 어려운 핵심 결측");
    reasons = dataAdminUnique(reasons.concat(gaps.map(dataAdminIssueLabel)), 6);

    return {
      code: r.code,
      title: r.title,
      goal: r.targetProperty || r.targetProduct || "-",
      outcomeBucket: recipeOutcomeBucket(r),
      outcomeLabel: recipeOutcomeLabel(r),
      reproClass: reproPack.classCode || "unknown",
      reproStatusKey: reproPack.statusKey || "not_convertible",
      formulaComplete: formulaComplete,
      processComplete: processComplete,
      aliasAmbiguous: aliasAmbiguous,
      aliasUnknown: aliasUnknown,
      qualityStatus: status,
      qualityReason: reasons,
      reproGap: gaps,
      updatedAt: 0,
      adminNote: "",
    };
  }
  function dataAdminMergeCandidates(material, materialMetaMap) {
    var self = dataAdminMaterialMetaRow(material, materialMetaMap);
    var selfTokens = dataAdminUnique([material.standardName, material.materialId].concat(self.aliases || []), 40)
      .map(dataAdminNorm)
      .filter(Boolean);
    var out = [];
    M.forEach(function (other) {
      if (other.materialId === material.materialId) return;
      var otherMeta = dataAdminMaterialMetaRow(other, materialMetaMap);
      var otherTokens = dataAdminUnique([other.standardName, other.materialId].concat(otherMeta.aliases || []), 20)
        .map(dataAdminNorm)
        .filter(Boolean);
      var hit = selfTokens.some(function (tk) {
        if (!tk || tk.length < 3) return false;
        return otherTokens.some(function (ot) {
          if (!ot || ot.length < 3) return false;
          return tk === ot || tk.indexOf(ot) >= 0 || ot.indexOf(tk) >= 0;
        });
      });
      if (hit) out.push(materialDisplayLabel(other));
    });
    return dataAdminUnique(out, 3);
  }
  function dataAdminLevenshteinDistance(a, b) {
    var s = String(a || "");
    var t = String(b || "");
    if (s === t) return 0;
    if (!s.length) return t.length;
    if (!t.length) return s.length;
    var prev = [];
    var curr = [];
    var i = 0;
    for (i = 0; i <= t.length; i += 1) prev[i] = i;
    for (i = 1; i <= s.length; i += 1) {
      curr[0] = i;
      for (var j = 1; j <= t.length; j += 1) {
        var cost = s.charAt(i - 1) === t.charAt(j - 1) ? 0 : 1;
        curr[j] = Math.min(
          curr[j - 1] + 1,
          prev[j] + 1,
          prev[j - 1] + cost
        );
      }
      var tmp = prev;
      prev = curr;
      curr = tmp;
    }
    return prev[t.length];
  }
  function dataAdminJaroWinkler(a, b) {
    var s1 = String(a || "");
    var s2 = String(b || "");
    if (!s1 || !s2) return 0;
    if (s1 === s2) return 1;
    var l1 = s1.length;
    var l2 = s2.length;
    var matchDist = Math.floor(Math.max(l1, l2) / 2) - 1;
    var s1Matches = new Array(l1);
    var s2Matches = new Array(l2);
    var matches = 0;
    var transpositions = 0;
    for (var i = 0; i < l1; i += 1) {
      var start = Math.max(0, i - matchDist);
      var end = Math.min(i + matchDist + 1, l2);
      for (var j = start; j < end; j += 1) {
        if (s2Matches[j]) continue;
        if (s1.charAt(i) !== s2.charAt(j)) continue;
        s1Matches[i] = true;
        s2Matches[j] = true;
        matches += 1;
        break;
      }
    }
    if (!matches) return 0;
    var k = 0;
    for (i = 0; i < l1; i += 1) {
      if (!s1Matches[i]) continue;
      while (!s2Matches[k]) k += 1;
      if (s1.charAt(i) !== s2.charAt(k)) transpositions += 1;
      k += 1;
    }
    transpositions /= 2;
    var jaro = ((matches / l1) + (matches / l2) + ((matches - transpositions) / matches)) / 3;
    var prefix = 0;
    var maxPrefix = Math.min(4, Math.min(l1, l2));
    for (i = 0; i < maxPrefix; i += 1) {
      if (s1.charAt(i) === s2.charAt(i)) prefix += 1;
      else break;
    }
    return jaro + (prefix * 0.1 * (1 - jaro));
  }
  function dataAdminSimilarityScore(a, b) {
    var x = dataAdminNorm(a);
    var y = dataAdminNorm(b);
    if (!x || !y) return 0;
    if (x === y) return 1;
    var lev = dataAdminLevenshteinDistance(x, y);
    var levSim = 1 - (lev / Math.max(x.length, y.length, 1));
    var jw = dataAdminJaroWinkler(x, y);
    return Math.max(levSim, jw);
  }
  function dataAdminAliasBestSuggestion(token, currentMaterialId, materialMetaMap) {
    var target = String(token || "").trim();
    if (!target) return null;
    var best = null;
    M.forEach(function (m) {
      var metaRow = dataAdminMaterialMetaRow(m, materialMetaMap);
      var pool = [metaRow.canonicalName, m.standardName, m.materialId].concat(metaRow.aliases || []);
      var localBest = 0;
      pool.forEach(function (p) {
        var score = dataAdminSimilarityScore(target, p);
        if (score > localBest) localBest = score;
      });
      if (!best || localBest > best.score) {
        best = {
          materialId: m.materialId,
          materialLabel: materialDisplayLabel(m),
          score: localBest,
          isSelf: m.materialId === currentMaterialId,
        };
      }
    });
    if (!best || best.score < 0.85) return null;
    return best;
  }
  function dataAdminExtractCuring(processText) {
    var text = String(processText || "");
    var lines = text.split(/[|;\n]+/).map(function (x) { return x.trim(); }).filter(Boolean);
    var hits = lines.filter(function (line) {
      return any(line.toLowerCase(), ["curing", "경화", "양생", "건조", "dry"]);
    });
    if (hits.length) return hits.slice(0, 3).join(" | ");
    return "-";
  }
  function dataAdminDownloadJson(filename, payload) {
    var blob = new Blob([JSON.stringify(payload || {}, null, 2)], { type: "application/json;charset=utf-8" });
    var href = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(href);
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 120);
  }
  function generateReproPack(recipe, overrides) {
    var r = recipe || {};
    var ov = overrides || {};
    var pack = recipeReproPack(r);
    var processSteps = Array.isArray(ov.processSteps) && ov.processSteps.length
      ? ov.processSteps
      : buildProcessSteps(r);
    var rawProcess = String(ov.process || r.processSopRaw || processSteps.join(" | ") || "").trim();
    var formulaText = String(ov.formula || r.formulation1kg || r.formulationRaw || "").trim();
    var materials = dataAdminUnique(
      (r.materialHits || []).map(function (h) {
        var mm = MM[h.materialId];
        if (mm) return materialDisplayLabel(mm);
        return h.standardName || h.materialId || "";
      }).concat(dataAdminSplit(r.keyIngredientsRaw || "")),
      20
    );
    return {
      code: String(r.code || "").trim(),
      goal: String(ov.goal || r.targetProperty || r.targetProduct || "").trim(),
      formula: formulaText || "-",
      process: processSteps.length ? processSteps : (rawProcess ? [rawProcess] : ["제조순서 데이터 없음"]),
      curing: String(ov.curing || dataAdminExtractCuring(rawProcess)).trim() || "-",
      batch: String(ov.batch || (pack.rows && pack.rows.length ? "1000 g" : detectFormulaBasis(r).label || "-")).trim(),
      materials: materials,
      reproStatus: pack.classCode || "C",
      oneKgTable: (pack.rows || []).map(function (x) {
        return {
          name: x.name || "-",
          ratio: x.ratioText || "-",
          grams: Number(x.grams || 0),
          note: x.note || "-",
        };
      }),
      warnings: (pack.warnings || []).slice(0, 8),
    };
  }
  function dataAdminPriorityRows(recipeRows, materialRows, variantRows) {
    var recentMap = {};
    recG().forEach(function (code, idx) { recentMap[String(code)] = Math.max(0, 12 - idx); });
    var sessionMap = {};
    expSessionsG().forEach(function (s) {
      if (s && s.baseRecipeCode) sessionMap[s.baseRecipeCode] = (sessionMap[s.baseRecipeCode] || 0) + 1;
    });
    var rows = [];
    recipeRows.forEach(function (row) {
      if (row.qualityStatus === "ready" && !(row.reproGap || []).length) return;
      var primaryIssue = (row.reproGap || [])[0] || (row.qualityStatus === "weak" ? "evidence_weak" : "process_missing");
      var base = row.qualityStatus === "blocked" ? 82 : (row.qualityStatus === "weak" ? 64 : 42);
      var impact = base + ((row.reproGap || []).length * 6) + (row.outcomeBucket === "success" ? 14 : 4) + ((recentMap[row.code] || 0) * 2) + ((sessionMap[row.code] || 0) * 5);
      rows.push({
        key: "recipe|" + row.code,
        targetType: "recipe",
        targetCode: row.code,
        targetLabel: row.code + " | " + row.title,
        issueType: primaryIssue,
        issueLabel: dataAdminIssueLabel(primaryIssue),
        impactScore: impact,
        impactLevel: dataAdminImpactLabel(impact),
        linkedCount: Number(row.materialLinkedCount || 0),
        qualityStatus: row.qualityStatus,
        reproClass: row.reproClass,
        updatedAt: Number(row.updatedAt || 0),
        suggestedAction: dataAdminSuggestedAction(primaryIssue),
      });
    });
    materialRows.forEach(function (row) {
      var unresolvedCount = (row.unresolvedAliases || []).length;
      var mergeCount = (row.mergeCandidates || []).length;
      if (!unresolvedCount && !mergeCount) return;
      var issueType = unresolvedCount ? "alias_unresolved" : "canonical_merge";
      var impact = 28 + row.linkedRecipeCount * 4 + unresolvedCount * 12 + mergeCount * 5;
      rows.push({
        key: "material|" + row.materialId,
        targetType: "material",
        targetMaterialId: row.materialId,
        targetLabel: row.label,
        issueType: issueType,
        issueLabel: dataAdminIssueLabel(issueType),
        impactScore: impact,
        impactLevel: dataAdminImpactLabel(impact),
        linkedCount: row.linkedRecipeCount,
        qualityStatus: unresolvedCount ? "weak" : "partial",
        reproClass: "unknown",
        updatedAt: Number(row.updatedAt || 0),
        suggestedAction: dataAdminSuggestedAction(issueType),
      });
    });
    (variantRows || []).forEach(function (row) {
      var createdTs = recipeVariantTimestamp(row.createdAt) || Date.now();
      var impact = 52 + Math.min(18, Number(row.risk === "high" ? 12 : (row.risk === "medium" ? 8 : 4)));
      rows.push({
        key: "variant|" + row.variantCode,
        targetType: "variant",
        targetCode: row.baseRecipeCode,
        targetVariantCode: row.variantCode,
        targetLabel: row.variantCode + " | " + row.baseRecipeCode + " | " + row.strategy,
        issueType: "variant_candidate",
        issueLabel: dataAdminIssueLabel("variant_candidate"),
        impactScore: impact,
        impactLevel: dataAdminImpactLabel(impact),
        linkedCount: 1,
        qualityStatus: "partial",
        reproClass: "unknown",
        updatedAt: createdTs,
        suggestedAction: dataAdminSuggestedAction("variant_candidate"),
      });
    });
    return rows;
  }
  function dataAdminPage() {
    var rt = document.querySelector("[data-data-admin-root]");
    if (!rt) return;
    var scopeSel = rt.querySelector("[data-admin-scope]");
    var qualitySel = rt.querySelector("[data-admin-quality]");
    var reproSel = rt.querySelector("[data-admin-repro]");
    var issueSel = rt.querySelector("[data-admin-issue]");
    var sortSel = rt.querySelector("[data-admin-sort]");
    var searchInput = rt.querySelector("[data-admin-search]");
    var recipeSummary = rt.querySelector("[data-admin-recipe-summary]");
    var aliasSummary = rt.querySelector("[data-admin-alias-summary]");
    var gapSummary = rt.querySelector("[data-admin-gap-summary]");
    var queueSummary = rt.querySelector("[data-admin-queue-summary]");
    var importSummaryBox = rt.querySelector("[data-admin-import-summary]");
    var importInput = rt.querySelector("[data-admin-import-file]");
    var importHistoryTable = rt.querySelector("[data-admin-import-history-table]");
    var recipeTable = rt.querySelector("[data-admin-recipe-table]");
    var materialList = rt.querySelector("[data-admin-material-list]");
    var gapList = rt.querySelector("[data-admin-gap-list]");
    var queueList = rt.querySelector("[data-admin-queue-list]");
    var lastUpdated = rt.querySelector("[data-admin-last-updated]");
    var feedback = rt.querySelector("[data-admin-feedback]");
    var panelMap = {};
    rt.querySelectorAll("[data-admin-panel]").forEach(function (node) {
      panelMap[node.getAttribute("data-admin-panel")] = node;
    });

    var state = {
      scope: scopeSel ? scopeSel.value || "all" : "all",
      quality: qualitySel ? qualitySel.value || "" : "",
      repro: reproSel ? reproSel.value || "" : "",
      issue: issueSel ? issueSel.value || "" : "",
      sort: sortSel ? sortSel.value || "impact" : "impact",
      query: searchInput ? String(searchInput.value || "").trim().toLowerCase() : "",
    };
    var recipeMetaMap = dataAdminRecipeMetaG();
    var materialMetaMap = dataAdminMaterialMetaG();
    var renderMaterialRowsById = {};
    var renderRecipeRowsByCode = {};
    var renderQueueRowsByKey = {};

    function setFeedback(text, kind) {
      if (!feedback) return;
      feedback.textContent = "실행 액션 로그: " + String(text || "-");
      feedback.classList.remove("status-ok", "status-warn");
      if (kind === "ok") feedback.classList.add("status-ok");
      if (kind === "warn") feedback.classList.add("status-warn");
    }

    function syncPanelVisibility() {
      Object.keys(panelMap).forEach(function (key) {
        panelMap[key].style.display = (state.scope === "all" || state.scope === key) ? "" : "none";
      });
    }
    function filterByCommon(rowBlob, qualityStatus, reproClass, issues) {
      if (state.quality && qualityStatus !== state.quality) return false;
      if (state.repro && String(reproClass || "unknown") !== state.repro) return false;
      if (state.issue && (issues || []).indexOf(state.issue) < 0) return false;
      if (state.query) {
        var blob = String(rowBlob || "").toLowerCase();
        if (blob.indexOf(state.query) < 0) return false;
      }
      return true;
    }
    function sortRows(rows) {
      var out = rows.slice();
      if (state.sort === "recent") {
        out.sort(function (a, b) {
          if (Number(b.updatedAt || 0) !== Number(a.updatedAt || 0)) return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
          return String(a.code || a.materialId || "").localeCompare(String(b.code || b.materialId || ""));
        });
        return out;
      }
      if (state.sort === "linked") {
        out.sort(function (a, b) {
          if (Number(b.linkedRecipeCount || b.materialLinkedCount || 0) !== Number(a.linkedRecipeCount || a.materialLinkedCount || 0)) {
            return Number(b.linkedRecipeCount || b.materialLinkedCount || 0) - Number(a.linkedRecipeCount || a.materialLinkedCount || 0);
          }
          return String(a.code || a.materialId || "").localeCompare(String(b.code || b.materialId || ""));
        });
        return out;
      }
      if (state.sort === "blocked") {
        out.sort(function (a, b) {
          var qa = dataAdminQualityStatusOrder(a.qualityStatus);
          var qb = dataAdminQualityStatusOrder(b.qualityStatus);
          if (qa !== qb) return qa - qb;
          return String(a.code || a.materialId || "").localeCompare(String(b.code || b.materialId || ""));
        });
        return out;
      }
      out.sort(function (a, b) {
        if (Number(b.impactScore || 0) !== Number(a.impactScore || 0)) return Number(b.impactScore || 0) - Number(a.impactScore || 0);
        return String(a.code || a.materialId || "").localeCompare(String(b.code || b.materialId || ""));
      });
      return out;
    }
    function persistRecipeMeta(code, patch) {
      var key = String(code || "").trim();
      if (!key) return;
      var prev = recipeMetaMap[key] && typeof recipeMetaMap[key] === "object" ? recipeMetaMap[key] : {};
      recipeMetaMap[key] = Object.assign({}, prev, patch || {}, { updatedAt: Date.now() });
      dataAdminRecipeMetaS(recipeMetaMap);
    }
    function persistMaterialMeta(materialId, patch) {
      var key = String(materialId || "").trim();
      if (!key) return;
      var prev = materialMetaMap[key] && typeof materialMetaMap[key] === "object" ? materialMetaMap[key] : {};
      materialMetaMap[key] = Object.assign({}, prev, patch || {}, { updatedAt: Date.now() });
      dataAdminMaterialMetaS(materialMetaMap);
    }
    function recipeBaseWithOverrides(code) {
      var recipe = by(code);
      if (!recipe) return null;
      var meta = recipeMetaMap[code] && typeof recipeMetaMap[code] === "object" ? recipeMetaMap[code] : {};
      var clone = Object.assign({}, recipe);
      if (meta.fixedFormula) {
        clone.formulation1kg = String(meta.fixedFormula);
        clone.formulationRaw = String(meta.fixedFormula);
      }
      if (meta.fixedProcess) {
        clone.processSopRaw = String(meta.fixedProcess);
        clone.sopSteps = dataAdminSplit(meta.fixedProcess);
      }
      return clone;
    }
    function recipeReproGapUpdated(row, removeList) {
      var drops = removeList || [];
      return dataAdminUnique((row.reproGap || []).filter(function (x) { return drops.indexOf(x) < 0; }), 8);
    }
    function recipeQualityFromGap(row, nextGap) {
      var gaps = nextGap || [];
      if (!gaps.length && row.formulaComplete && row.processComplete && !row.aliasAmbiguous) return "ready";
      if (gaps.some(function (g) { return g === "formulation_missing" || g === "process_missing" || g === "alias_unresolved"; })) return "blocked";
      if (gaps.length >= 3) return "weak";
      return "partial";
    }
    function createQueueTask(row) {
      if (!row) return;
      var linkedType = (row.targetType === "recipe" || row.targetType === "variant") ? "recipe" : "page";
      var linkedId = (row.targetType === "recipe" || row.targetType === "variant")
        ? String(row.targetCode || "")
        : ("search.html?materialIds=" + encodeURIComponent(String(row.targetMaterialId || "")));
      var note = row.suggestedAction || "운영 보강 작업";
      if (row.targetType === "variant" && row.targetVariantCode) {
        note += " | variant: " + row.targetVariantCode;
      }
      goalAdd("daily", {
        title: "[DataAdmin] " + row.targetLabel,
        status: "planned",
        priority: row.impactScore >= 80 ? "high" : "normal",
        dueDate: todayIso(),
        linkedType: linkedType,
        linkedId: linkedId,
        note: note,
      });
    }
    function exportReproPackByCode(code) {
      var recipe = recipeBaseWithOverrides(code);
      if (!recipe) {
        setFeedback("Repro Pack 생성 실패: recipe code 없음", "warn");
        return;
      }
      var pack = generateReproPack(recipe);
      dataAdminDownloadJson("repro_pack_" + code + ".json", pack);
      setFeedback("Repro Pack 생성 완료: repro_pack_" + code + ".json", "ok");
      return pack;
    }
    function materialRowSnapshot(materialId) {
      var key = String(materialId || "").trim();
      if (!key) return null;
      if (renderMaterialRowsById[key]) return renderMaterialRowsById[key];
      var m = M.find(function (x) { return x.materialId === key; });
      if (!m) return null;
      var metaRow = dataAdminMaterialMetaRow(m, materialMetaMap);
      return {
        materialId: m.materialId,
        label: materialDisplayLabel(m),
        canonicalName: metaRow.canonicalName || m.standardName || m.materialId,
        aliases: metaRow.aliases || [],
        unresolvedAliases: metaRow.unresolvedAliases || [],
        mergeCandidates: metaRow.mergeCandidates || [],
      };
    }
    function buildRows() {
      var aliasLookup = dataAdminAliasLookup(materialMetaMap);
      dataAdminAliasMapS(aliasLookup);

      var recipeRows = R.map(function (r) {
        var effectiveRecipe = recipeBaseWithOverrides(r.code) || r;
        var auto = dataAdminRecipeAutoMeta(effectiveRecipe, aliasLookup);
        var stored = recipeMetaMap[r.code] && typeof recipeMetaMap[r.code] === "object" ? recipeMetaMap[r.code] : {};
        var analytics = calculateReproAnalytics(r.code);
        var baseStatus = dataAdminQualityStatusLabel(stored.qualityStatus || auto.qualityStatus);
        var scoreStatus = analytics.experimentCount > 0
          ? qualityStatusFromReproScore(analytics.reproScore)
          : baseStatus;
        var mergedReasons = Array.isArray(stored.qualityReason) && stored.qualityReason.length
          ? dataAdminUnique(stored.qualityReason, 8)
          : auto.qualityReason;
        if (analytics.experimentCount > 0) {
          mergedReasons = dataAdminUnique(
            mergedReasons.concat([
              "실험 성공률 " + analytics.successRatePct.toFixed(1) + "%",
              "Repro score " + analytics.reproScore.toFixed(1),
            ]),
            8
          );
        }
        return Object.assign({}, auto, {
          qualityStatus: scoreStatus,
          qualityReason: mergedReasons,
          reproGap: Array.isArray(stored.reproGap) && stored.reproGap.length
            ? dataAdminUnique(stored.reproGap, 8)
            : auto.reproGap,
          adminNote: String(stored.adminNote || "").trim(),
          updatedAt: Number(stored.updatedAt || 0),
          materialLinkedCount: Number((r.materialHits || []).length || 0),
          experimentCount: analytics.experimentCount,
          successCount: analytics.successCount,
          failCount: analytics.failCount,
          successRate: analytics.successRate,
          successRatePct: analytics.successRatePct,
          reproScore: analytics.reproScore,
          lastExperimentAt: analytics.lastExperimentAt,
        });
      });
      var unresolvedFreq = {};
      recipeRows.forEach(function (row) {
        (row.aliasUnknown || []).forEach(function (x) {
          var k = dataAdminNorm(x);
          if (!k) return;
          unresolvedFreq[k] = (unresolvedFreq[k] || 0) + 1;
        });
      });
      var materialRows = M.map(function (m) {
        var metaRow = dataAdminMaterialMetaRow(m, materialMetaMap);
        var unresolved = (metaRow.unresolvedAliases || []).slice();
        if (!unresolved.length) {
          var selfTokens = dataAdminUnique([m.standardName, m.materialId].concat(metaRow.aliases || []), 25)
            .map(dataAdminNorm)
            .filter(Boolean);
          var cands = [];
          Object.keys(unresolvedFreq).forEach(function (k) {
            if (!k || k.length < 3) return;
            var hit = selfTokens.some(function (tk) { return tk && (tk.indexOf(k) >= 0 || k.indexOf(tk) >= 0); });
            if (hit) cands.push(k + " (" + String(unresolvedFreq[k]) + ")");
          });
          unresolved = dataAdminUnique(cands, 3);
        }
        var mergeCandidates = (metaRow.mergeCandidates || []).length
          ? metaRow.mergeCandidates
          : dataAdminMergeCandidates(m, materialMetaMap);
        return {
          materialId: m.materialId,
          label: materialDisplayLabel(m),
          canonicalName: metaRow.canonicalName || m.standardName || m.materialId,
          aliases: metaRow.aliases,
          unresolvedAliases: unresolved,
          mergeCandidates: mergeCandidates,
          linkedRecipeCount: Number(MU[m.materialId] || 0),
          updatedAt: Number(metaRow.updatedAt || 0),
          qualityStatus: unresolved.length ? "weak" : "ready",
        };
      });
      var variantRows = recipeVariantsG();
      return {
        recipeRows: recipeRows,
        materialRows: materialRows,
        variantRows: variantRows,
        queueRows: dataAdminPriorityRows(recipeRows, materialRows, variantRows),
      };
    }

    function render() {
      syncPanelVisibility();
      var built = buildRows();
      var recipeRows = built.recipeRows.filter(function (row) {
        return filterByCommon(
          [row.code, row.title, row.goal, row.aliasUnknown.join(" "), row.qualityReason.join(" "), row.adminNote].join(" "),
          row.qualityStatus,
          row.reproClass,
          row.reproGap
        );
      });
      var materialRows = built.materialRows.filter(function (row) {
        var issues = row.unresolvedAliases.length ? ["alias_unresolved"] : (row.mergeCandidates.length ? ["canonical_merge"] : []);
        return filterByCommon(
          [row.materialId, row.label, row.aliases.join(" "), row.unresolvedAliases.join(" "), row.mergeCandidates.join(" ")].join(" "),
          row.qualityStatus,
          "unknown",
          issues
        );
      });
      var gapRows = recipeRows.filter(function (row) { return row.reproGap && row.reproGap.length; });
      var queueRows = built.queueRows.filter(function (row) {
        return filterByCommon(
          [row.targetLabel, row.issueType, row.suggestedAction].join(" "),
          row.qualityStatus,
          row.reproClass,
          [row.issueType]
        );
      });
      recipeRows = sortRows(recipeRows);
      materialRows = sortRows(materialRows);
      gapRows = sortRows(gapRows);
      queueRows = sortRows(queueRows);

      renderRecipeRowsByCode = {};
      recipeRows.forEach(function (x) { renderRecipeRowsByCode[x.code] = x; });
      renderMaterialRowsById = {};
      materialRows.forEach(function (x) { renderMaterialRowsById[x.materialId] = x; });
      renderQueueRowsByKey = {};
      queueRows.forEach(function (x) { renderQueueRowsByKey[x.key] = x; });

      if (recipeSummary) {
        var stats = { ready: 0, partial: 0, weak: 0, blocked: 0 };
        recipeRows.forEach(function (x) { stats[x.qualityStatus] = (stats[x.qualityStatus] || 0) + 1; });
        recipeSummary.innerHTML = "총 " + recipeRows.length + "건 | ready " + stats.ready + " | partial " + stats.partial + " | weak " + stats.weak + " | blocked " + stats.blocked;
      }
      if (aliasSummary) {
        var unresolvedTotal = materialRows.reduce(function (acc, row) { return acc + (row.unresolvedAliases || []).length; }, 0);
        aliasSummary.innerHTML = "원료 " + materialRows.length + "건 | 미해결 alias 후보 " + unresolvedTotal + "건";
      }
      if (gapSummary) gapSummary.innerHTML = "gap 항목 " + gapRows.length + "건";
      if (queueSummary) queueSummary.innerHTML = "보강 우선순위 " + queueRows.length + "건";
      if (importSummaryBox) {
        var importRowsCount = persistentStoreRecipesG().length;
        var importLogs = notebookImportLogsG();
        if (!importLogs.length) {
          importSummaryBox.innerHTML = "Notebook import 이력이 없습니다. JSON/JSONL 파일을 업로드해 Import Recipes를 실행하세요.";
        } else {
          var latestImport = importLogs[0] || {};
          var errCount = Array.isArray(latestImport.errors) ? latestImport.errors.length : 0;
          var detailLine = errCount
            ? (" | parse 경고 " + errCount + "건 (" + esc((latestImport.errors || []).slice(0, 3).join(", ")) + ")")
            : "";
          importSummaryBox.innerHTML = "누적 import 레시피 " + importRowsCount + "건 | 마지막 실행 "
            + esc(dataAdminNowLabel(Number(latestImport.ts || 0)))
            + " | mode " + esc(String(latestImport.mode || "-"))
            + " | parsed " + esc(String(Number(latestImport.parsed || 0)))
            + " | imported " + esc(String(Number(latestImport.imported || 0)))
            + " | updated " + esc(String(Number(latestImport.updated || 0)))
            + " | skipped " + esc(String(Number(latestImport.skipped || 0)))
            + detailLine;
        }
      }
      if (importHistoryTable) {
        var historyRows = persistentStoreHistoryG();
        importHistoryTable.innerHTML = historyRows.length
          ? historyRows.slice(0, 20).map(function (row) {
            var tsText = row && row.timestamp ? new Date(row.timestamp).toLocaleString("ko-KR", { hour12: false }) : "-";
            return "<tr data-admin-import-history-row>"
              + "<td>" + esc(String((row && row.source) || "-")) + "</td>"
              + "<td>" + esc(tsText) + "</td>"
              + "<td>" + esc(String(Number((row && row.imported) || 0))) + "</td>"
              + "<td>" + esc(String(Number((row && row.updated) || 0))) + "</td>"
              + "<td>" + esc(String(Number((row && row.skipped) || 0))) + "</td>"
              + "</tr>";
          }).join("")
          : "<tr><td colspan='5'>아직 import history가 없습니다.</td></tr>";
      }
      var rankingMap = {};
      computeRecipeRanking().forEach(function (row) { rankingMap[row.recipeCode] = row; });

      if (recipeTable) {
        recipeTable.innerHTML = recipeRows.length
          ? recipeRows.map(function (row) {
            var selectHtml = "<select class='data-admin-quality-select' data-admin-set-quality='" + esc(row.code) + "'>"
              + ["ready", "partial", "weak", "blocked"].map(function (k) {
                return "<option value='" + k + "'" + (row.qualityStatus === k ? " selected" : "") + ">" + k + "</option>";
              }).join("")
              + "</select>";
            var reasonChips = row.qualityReason.map(function (txt) { return "<span class='admin-chip'>" + esc(txt) + "</span>"; }).join("");
            var gapChips = (row.reproGap || []).map(function (key) { return "<span class='admin-chip issue'>" + esc(dataAdminIssueLabel(key)) + "</span>"; }).join("");
            var metaObj = recipeAnalysisMetaFor(row.code);
            var metaChip = metaObj
              ? ("<span class='admin-chip merge' data-admin-recipe-meta='" + esc(row.code) + "'>"
                + "meta: " + esc(String(metaObj.binder_type || "-")) + " / "
                + esc(String(metaObj.activator_type || "-")) + " / "
                + "fiber " + esc(metaObj.fiber_present ? "Y" : "N") + " / "
                + esc(String(metaObj.estimated_class || "-"))
                + "</span>")
              : "";
            var expCount = Number(row.experimentCount || 0);
            var successRatePct = Number(row.successRatePct || 0);
            var reproScore = Number(row.reproScore || 0);
            var rankingRow = rankingMap[row.code] || null;
            var rankingScore = rankingRow ? Number(rankingRow.rankingScore || 0) : 0;
            var actions = "<div class='admin-actions'>"
              + "<button type='button' class='admin-mini-btn' data-admin-recipe-action='fix-formula' data-code='" + esc(row.code) + "'>Fix Formula</button>"
              + "<button type='button' class='admin-mini-btn' data-admin-recipe-action='fix-process' data-code='" + esc(row.code) + "'>Fix Process</button>"
              + "<button type='button' class='admin-mini-btn' data-admin-recipe-action='fix-alias' data-code='" + esc(row.code) + "'>Fix Alias</button>"
              + "<button type='button' class='admin-mini-btn' data-admin-recipe-action='repro-pack' data-code='" + esc(row.code) + "'>Create Repro Pack</button>"
              + "<button type='button' class='admin-mini-btn' data-admin-recipe-action='create-session' data-code='" + esc(row.code) + "'>Create Experiment Session</button>"
              + "</div>";
            return "<tr>"
              + "<td><strong>" + esc(row.code) + "</strong></td>"
              + "<td><strong>" + esc(row.title || "-") + "</strong><br><span>" + esc(row.goal || "-") + "</span></td>"
              + "<td>" + esc(row.outcomeLabel) + " / " + esc(shortlistReproLabel(by(row.code))) + "</td>"
              + "<td>" + esc(row.reproClass || "unknown") + "</td>"
              + "<td>" + esc(row.formulaComplete ? "충분" : "누락") + "</td>"
              + "<td>" + esc(row.processComplete ? "충분" : "누락") + "</td>"
              + "<td>" + (row.aliasAmbiguous ? "ambiguous (" + row.aliasUnknown.length + ")" : "ok") + "</td>"
              + "<td data-analytics-exp='" + esc(row.code) + "'>" + esc(String(expCount)) + "</td>"
              + "<td data-analytics-rate='" + esc(row.code) + "'>" + esc(successRatePct.toFixed(1)) + "%</td>"
              + "<td data-analytics-score='" + esc(row.code) + "'><strong class='repro-score-badge'>" + esc(reproScore.toFixed(1)) + "</strong></td>"
              + "<td data-ranking-score='" + esc(row.code) + "'><strong class='ranking-score-badge'>" + esc(rankingScore.toFixed(1)) + "</strong></td>"
              + "<td>" + selectHtml + "</td>"
              + "<td><div class='admin-chip-row'>" + reasonChips + gapChips + metaChip + "</div><div class='admin-alias-actions'><input type='text' data-admin-note-input='" + esc(row.code) + "' placeholder='운영 메모' value='" + esc(row.adminNote || "") + "'><button type='button' class='admin-mini-btn' data-admin-note-save='" + esc(row.code) + "'>노트 저장</button></div>" + actions + "</td>"
              + "</tr>";
          }).join("")
          : "<tr><td colspan='13'>조건에 맞는 recipe 품질 항목이 없습니다.</td></tr>";
      }
      if (materialList) {
        materialList.innerHTML = materialRows.length
          ? materialRows.map(function (row) {
            var aliasChips = (row.aliases || []).slice(0, 12).map(function (a) {
              return "<span class='admin-chip'>" + esc(a) + " <button type='button' class='admin-mini-btn delete' data-admin-alias-del='" + esc(row.materialId) + "' data-admin-alias-value='" + esc(a) + "'>삭제</button></span>";
            }).join("");
            var unresolvedChips = (row.unresolvedAliases || []).length
              ? row.unresolvedAliases.map(function (x) {
                var suggestion = dataAdminAliasBestSuggestion(x, row.materialId, materialMetaMap);
                var suggestLine = suggestion
                  ? "<span class='admin-chip merge' data-admin-alias-suggest='" + esc(row.materialId + "|" + x) + "'>suggest: " + esc(suggestion.materialLabel) + " (" + esc(suggestion.score.toFixed(2)) + ")</span>"
                  : "<span class='admin-chip' data-admin-alias-suggest='" + esc(row.materialId + "|" + x) + "'>suggest: 없음 (&lt;0.85)</span>";
                var mergeBtn = suggestion
                  ? "<button type='button' class='admin-mini-btn' data-admin-alias-merge='" + esc(row.materialId) + "' data-admin-target-mid='" + esc(suggestion.materialId) + "' data-admin-alias-value='" + esc(x) + "'>Merge</button>"
                  : "<button type='button' class='admin-mini-btn' disabled>Merge</button>";
                return "<div class='admin-suggest-row'>"
                  + "<span class='admin-chip issue'>" + esc(x) + "</span>"
                  + suggestLine
                  + "<div class='admin-actions'>"
                  + mergeBtn
                  + "<button type='button' class='admin-mini-btn' data-admin-alias-promote='" + esc(row.materialId) + "' data-admin-alias-value='" + esc(x) + "'>Promote</button>"
                  + "<button type='button' class='admin-mini-btn delete' data-admin-alias-ignore='" + esc(row.materialId) + "' data-admin-alias-value='" + esc(x) + "'>Ignore</button>"
                  + "</div>"
                  + "</div>";
              }).join("")
              : "<span class='inline-note status-ok'>미해결 alias 없음</span>";
            var mergeChips = (row.mergeCandidates || []).length
              ? row.mergeCandidates.map(function (x) { return "<span class='admin-chip merge'>" + esc(x) + "</span>"; }).join("")
              : "<span class='inline-note'>merge 후보 없음</span>";
            return "<article class='admin-row-card'>"
              + "<div class='admin-row-head'><strong>" + esc(row.label) + "</strong><span class='quality-chip " + esc(row.qualityStatus) + "'>" + esc(dataAdminQualityStatusLabel(row.qualityStatus)) + "</span></div>"
              + "<p class='admin-row-meta'>canonical: " + esc(row.canonicalName) + " | linked recipe: " + esc(String(row.linkedRecipeCount)) + " | updated: " + esc(dataAdminNowLabel(row.updatedAt)) + "</p>"
              + "<div class='admin-chip-row'>" + aliasChips + "</div>"
              + "<div class='admin-alias-actions'><input type='text' data-admin-alias-input='" + esc(row.materialId) + "' placeholder='추가 alias 입력'><button type='button' class='admin-mini-btn' data-admin-alias-add='" + esc(row.materialId) + "'>alias 추가</button></div>"
              + "<div class='admin-chip-row'>" + unresolvedChips + "</div>"
              + "<div class='admin-chip-row'>" + mergeChips + "</div>"
              + "</article>";
          }).join("")
          : "<div class='empty-panel'>조건에 맞는 material alias 항목이 없습니다.</div>";
      }
      if (gapList) {
        gapList.innerHTML = gapRows.length
          ? gapRows.map(function (row) {
            var chips = (row.reproGap || []).map(function (g) { return "<span class='admin-chip issue'>" + esc(dataAdminIssueLabel(g)) + "</span>"; }).join("");
            return "<article class='admin-row-card'>"
              + "<div class='admin-row-head'><strong>" + esc(row.code + " | " + row.title) + "</strong><span class='quality-chip " + esc(row.qualityStatus) + "'>" + esc(dataAdminQualityStatusLabel(row.qualityStatus)) + "</span></div>"
              + "<p class='admin-row-meta'>repro " + esc(row.reproClass || "unknown") + " | outcome " + esc(row.outcomeLabel) + " | alias ambiguous " + (row.aliasAmbiguous ? "yes" : "no") + "</p>"
              + "<div class='admin-chip-row'>" + chips + "</div>"
              + "</article>";
          }).join("")
          : "<div class='empty-panel'>표시할 repro gap 항목이 없습니다.</div>";
      }
      if (queueList) {
        queueList.innerHTML = queueRows.length
          ? queueRows.map(function (row) {
            var openHref = "./search.html?axis=material&materialIds=" + encodeURIComponent(String(row.targetMaterialId || ""));
            if (row.targetType === "recipe" && row.targetCode) {
              openHref = "./detail.html?code=" + encodeURIComponent(row.targetCode);
            } else if (row.targetType === "variant" && row.targetCode) {
              openHref = "./detail.html?code=" + encodeURIComponent(row.targetCode)
                + "&variantCode=" + encodeURIComponent(String(row.targetVariantCode || ""));
            }
            var recIndicator = "";
            if (row.targetType === "recipe" && row.targetCode) {
              var recipeRow = by(row.targetCode);
              var recs = recipeRow ? generateAdditiveRecommendations(recipeRow) : [];
              if (recs.length) {
                recIndicator = "<span class='recommend-indicator' data-queue-recommend='" + esc(row.targetCode) + "' title='Recipe 개선 제안 " + esc(String(recs.length)) + "개'>REC " + esc(String(recs.length)) + "</span>";
              }
            }
            var variantIndicator = row.targetType === "variant"
              ? "<span class='admin-chip variant-label' data-queue-variant='" + esc(String(row.targetVariantCode || "")) + "'>VARIANT</span>"
              : "";
            var actions = "<div class='admin-actions'>"
              + "<a class='admin-mini-btn' data-admin-queue-action='open-recipe' data-key='" + esc(row.key) + "' href='" + esc(openHref) + "'>Open Recipe</a>"
              + "<button type='button' class='admin-mini-btn' data-admin-queue-action='create-task' data-key='" + esc(row.key) + "'>Create Task</button>"
              + "<button type='button' class='admin-mini-btn' data-admin-queue-action='repro-pack' data-key='" + esc(row.key) + "'>Generate Repro Pack</button>"
              + "</div>";
            return "<article class='admin-row-card'>"
              + "<div class='admin-row-head'><strong>" + esc(row.targetLabel) + "</strong><span class='quality-chip " + esc(row.qualityStatus) + "'>" + esc(row.impactLevel) + "</span></div>"
              + "<p class='admin-row-meta'>issue: " + esc(row.issueLabel) + " | impact: " + esc(String(Math.round(Number(row.impactScore || 0)))) + " | linked: " + esc(String(row.linkedCount || 0)) + "</p>"
              + "<div class='admin-chip-row'><span class='admin-chip issue'>" + esc(dataAdminIssueLabel(row.issueType)) + "</span><span class='admin-chip'>" + esc(row.suggestedAction) + "</span>" + variantIndicator + recIndicator + "</div>"
              + actions
              + "</article>";
          }).join("")
          : "<div class='empty-panel'>조건에 맞는 priority queue 항목이 없습니다.</div>";
      }
      var latestTs = 0;
      Object.keys(recipeMetaMap).forEach(function (k) { latestTs = Math.max(latestTs, Number((recipeMetaMap[k] || {}).updatedAt || 0)); });
      Object.keys(materialMetaMap).forEach(function (k) { latestTs = Math.max(latestTs, Number((materialMetaMap[k] || {}).updatedAt || 0)); });
      if (lastUpdated) lastUpdated.textContent = "최근 메타 업데이트: " + dataAdminNowLabel(latestTs);
    }

    if (scopeSel) scopeSel.addEventListener("change", function () { state.scope = scopeSel.value || "all"; render(); });
    if (qualitySel) qualitySel.addEventListener("change", function () { state.quality = qualitySel.value || ""; render(); });
    if (reproSel) reproSel.addEventListener("change", function () { state.repro = reproSel.value || ""; render(); });
    if (issueSel) issueSel.addEventListener("change", function () { state.issue = issueSel.value || ""; render(); });
    if (sortSel) sortSel.addEventListener("change", function () { state.sort = sortSel.value || "impact"; render(); });
    if (searchInput) searchInput.addEventListener("input", function () { state.query = String(searchInput.value || "").trim().toLowerCase(); render(); });

    rt.addEventListener("change", function (ev) {
      var t = ev.target;
      if (!(t instanceof HTMLElement)) return;
      if (!t.matches("[data-admin-set-quality]")) return;
      var code = String(t.getAttribute("data-admin-set-quality") || "");
      var value = String(t.value || "partial");
      persistRecipeMeta(code, { qualityStatus: value });
      render();
    });
    rt.addEventListener("click", function (ev) {
      var t = ev.target;
      if (!(t instanceof HTMLElement)) return;
      if (t.matches("[data-admin-import-run]")) {
        var file = importInput && importInput.files && importInput.files.length ? importInput.files[0] : null;
        if (!file) {
          setFeedback("Import 실패: 업로드할 JSON/JSONL 파일을 선택하세요.", "warn");
          return;
        }
        setFeedback("Import 실행 중: " + file.name, "ok");
        file.text().then(function (txt) {
          var result = importNotebookRecipes(txt, file.name);
          if (importInput) importInput.value = "";
          var statusKind = (Number(result.imported || 0) + Number(result.updated || 0)) > 0 ? "ok" : "warn";
          setFeedback(
            "Import 완료 (" + result.mode + "): imported " + result.imported + ", updated " + result.updated + ", skipped " + result.skipped,
            statusKind
          );
          render();
        }).catch(function () {
          setFeedback("Import 실패: 파일을 읽을 수 없습니다.", "warn");
        });
        return;
      }
      var recipeAction = t.getAttribute("data-admin-recipe-action");
      if (recipeAction) {
        var code = String(t.getAttribute("data-code") || "");
        var row0 = renderRecipeRowsByCode[code];
        var recipe = by(code);
        if (!row0 || !recipe) return;
        if (recipeAction === "fix-formula") {
          var defaultFormula = String(((recipeMetaMap[code] || {}).fixedFormula) || recipe.formulation1kg || recipe.formulationRaw || "").trim();
          var nextFormula = prompt("보강할 배합비/배합식을 입력하세요", defaultFormula);
          if (nextFormula == null) return;
          nextFormula = String(nextFormula || "").trim();
          if (!nextFormula) {
            setFeedback("Fix Formula 취소: 입력값 없음", "warn");
            return;
          }
          var nextGapF = recipeReproGapUpdated(row0, ["formulation_missing", "unit_unclear", "total_batch_missing"]);
          var nextStatusF = recipeQualityFromGap(Object.assign({}, row0, { formulaComplete: true }), nextGapF);
          persistRecipeMeta(code, {
            fixedFormula: nextFormula,
            reproGap: nextGapF,
            qualityStatus: nextStatusF,
            qualityReason: dataAdminUnique((row0.qualityReason || []).concat(["formula 보강 완료"]), 8),
          });
          setFeedback(code + " formula 보강 저장", "ok");
          render();
          return;
        }
        if (recipeAction === "fix-process") {
          var defaultProcess = String(((recipeMetaMap[code] || {}).fixedProcess) || recipe.processSopRaw || "").trim();
          var nextProcess = prompt("보강할 제조순서를 입력하세요 (구분: | 또는 ;)", defaultProcess);
          if (nextProcess == null) return;
          nextProcess = String(nextProcess || "").trim();
          if (!nextProcess) {
            setFeedback("Fix Process 취소: 입력값 없음", "warn");
            return;
          }
          var removeKeys = ["process_missing"];
          if (dataAdminHasCuring(nextProcess)) removeKeys.push("curing_missing");
          var nextGapP = recipeReproGapUpdated(row0, removeKeys);
          var nextStatusP = recipeQualityFromGap(Object.assign({}, row0, { processComplete: true }), nextGapP);
          persistRecipeMeta(code, {
            fixedProcess: nextProcess,
            reproGap: nextGapP,
            qualityStatus: nextStatusP,
            qualityReason: dataAdminUnique((row0.qualityReason || []).concat(["process 보강 완료"]), 8),
          });
          setFeedback(code + " process 보강 저장", "ok");
          render();
          return;
        }
        if (recipeAction === "fix-alias") {
          var unresolvedText = (row0.aliasUnknown || []).join(" | ");
          var nextAliasNote = prompt("해결한 alias 또는 canonical 매핑 메모를 입력하세요", unresolvedText || ((recipeMetaMap[code] || {}).aliasFixNote || ""));
          if (nextAliasNote == null) return;
          var nextGapA = recipeReproGapUpdated(row0, ["alias_unresolved"]);
          var nextStatusA = recipeQualityFromGap(Object.assign({}, row0, { aliasAmbiguous: false }), nextGapA);
          persistRecipeMeta(code, {
            aliasFixNote: String(nextAliasNote || "").trim(),
            reproGap: nextGapA,
            qualityStatus: nextStatusA,
            qualityReason: dataAdminUnique((row0.qualityReason || []).concat(["alias 정리 완료"]), 8),
          });
          setFeedback(code + " alias 보강 저장", "ok");
          render();
          return;
        }
        if (recipeAction === "repro-pack") {
          var pack = exportReproPackByCode(code);
          if (pack) {
            var nextGapR = recipeReproGapUpdated(row0, ["formulation_missing", "unit_unclear", "total_batch_missing", "process_missing", "curing_missing"]);
            var nextStatusR = pack.formula !== "-" && Array.isArray(pack.process) && pack.process.length ? recipeQualityFromGap(row0, nextGapR) : row0.qualityStatus;
            persistRecipeMeta(code, {
              lastReproPackAt: Date.now(),
              reproGap: nextGapR,
              qualityStatus: nextStatusR,
              qualityReason: dataAdminUnique((row0.qualityReason || []).concat(["repro pack 생성"]), 8),
            });
            render();
          }
          return;
        }
        if (recipeAction === "create-session") {
          var session = createExperimentSession(recipeBaseWithOverrides(code) || recipe);
          if (!session) {
            setFeedback("Experiment Session 생성 실패: recipe 정보 없음", "warn");
            return;
          }
          persistRecipeMeta(code, {
            lastExperimentSessionId: session.sessionId,
            qualityReason: dataAdminUnique((row0.qualityReason || []).concat(["experiment session 생성"]), 8),
          });
          setFeedback("Experiment Session 생성 완료: " + session.sessionId, "ok");
          location.href = "./experiment-log.html?sessionId=" + encodeURIComponent(session.sessionId) + "&code=" + encodeURIComponent(code);
          return;
        }
      }
      var queueAction = t.getAttribute("data-admin-queue-action");
      if (queueAction) {
        var qKey = String(t.getAttribute("data-key") || "");
        var qRow = renderQueueRowsByKey[qKey];
        if (!qRow) return;
        if (queueAction === "create-task") {
          createQueueTask(qRow);
          setFeedback("Task 생성 완료: " + qRow.targetLabel, "ok");
          return;
        }
        if (queueAction === "repro-pack") {
          if ((qRow.targetType === "recipe" || qRow.targetType === "variant") && qRow.targetCode) {
            exportReproPackByCode(qRow.targetCode);
          } else {
            setFeedback("material 큐는 Repro Pack 생성 대상이 아닙니다.", "warn");
          }
          return;
        }
        if (queueAction === "open-recipe") {
          setFeedback("Open Recipe: " + qRow.targetLabel, "ok");
          return;
        }
      }
      var noteCode = t.getAttribute("data-admin-note-save");
      if (noteCode) {
        var input = rt.querySelector("[data-admin-note-input='" + noteCode + "']");
        persistRecipeMeta(noteCode, { adminNote: String((input && input.value) || "").trim() });
        setFeedback(noteCode + " 운영 메모 저장", "ok");
        render();
        return;
      }
      var addMid = t.getAttribute("data-admin-alias-add");
      var delMid = t.getAttribute("data-admin-alias-del");
      var promoteMid = t.getAttribute("data-admin-alias-promote");
      var ignoreMid = t.getAttribute("data-admin-alias-ignore");
      var mergeMid = t.getAttribute("data-admin-alias-merge");
      if (!(addMid || delMid || promoteMid || ignoreMid || mergeMid)) return;
      var materialId = addMid || delMid || promoteMid || ignoreMid || mergeMid || "";
      var row = materialRowSnapshot(materialId);
      if (!row) return;
      var nextAliases = (row.aliases || []).slice();
      if (addMid) {
        var inp = rt.querySelector("[data-admin-alias-input='" + addMid + "']");
        var val = String((inp && inp.value) || "").trim();
        if (val) nextAliases.push(val);
        if (inp) inp.value = "";
      }
      if (delMid) {
        var delAlias = String(t.getAttribute("data-admin-alias-value") || "").trim().toLowerCase();
        nextAliases = nextAliases.filter(function (x) { return String(x || "").trim().toLowerCase() !== delAlias; });
      }
      var tokenRaw = String(t.getAttribute("data-admin-alias-value") || "").replace(/\s+\(\d+\)$/, "").trim();
      if (promoteMid && tokenRaw) nextAliases.push(tokenRaw);
      nextAliases = dataAdminUnique(nextAliases, 80);
      var unresolved = (row.unresolvedAliases || []).slice();
      if ((promoteMid || ignoreMid || mergeMid) && tokenRaw) {
        unresolved = unresolved.filter(function (x) { return String(x || "").trim() !== tokenRaw; });
      }
      persistMaterialMeta(materialId, {
        canonicalName: row.canonicalName,
        aliases: nextAliases,
        unresolvedAliases: unresolved,
        mergeCandidates: row.mergeCandidates || [],
      });
      if (mergeMid && tokenRaw) {
        var targetMid = String(t.getAttribute("data-admin-target-mid") || "").trim();
        if (targetMid) {
          var targetRow = materialRowSnapshot(targetMid);
          if (targetRow) {
            var targetAliases = dataAdminUnique((targetRow.aliases || []).concat([tokenRaw]), 80);
            persistMaterialMeta(targetMid, {
              canonicalName: targetRow.canonicalName,
              aliases: targetAliases,
              unresolvedAliases: targetRow.unresolvedAliases || [],
              mergeCandidates: targetRow.mergeCandidates || [],
            });
            setFeedback("Alias Merge: " + tokenRaw + " -> " + targetRow.canonicalName, "ok");
          }
        }
      } else if (promoteMid && tokenRaw) {
        setFeedback("Alias Promote: " + tokenRaw + " -> " + row.canonicalName, "ok");
      } else if (ignoreMid && tokenRaw) {
        setFeedback("Alias Ignore: " + tokenRaw, "warn");
      } else if (addMid) {
        setFeedback("Alias 추가 저장: " + row.canonicalName, "ok");
      } else if (delMid) {
        setFeedback("Alias 삭제 저장: " + row.canonicalName, "ok");
      }
      render();
    });
    render();
  }

  function detail() {
    var rt = document.querySelector("[data-detail-root]");
    if (!rt) return;
    var detailQs = new URLSearchParams(location.search);
    var code = detailQs.get("code") || "";
    var focusVariantCode = detailQs.get("variantCode") || "";
    var r = by(code) || A[0] || R[0];
    if (!r) { rt.innerHTML = '<div class="empty-panel">표시할 레시피가 없습니다.</div>'; return; }
    recS(r.code);
    var status = '<div class="chip-row">' + qualityChips(r) + "</div>";
    var reproText = r.tier === "A" ? "재현 가능" : "재현 전 검토 필요";
    var keyIngredients = r.keyIngredientsRaw || r.ingredientsRaw || "-";
    var provenance = recipeProvenanceFor(r.code);
    var importedAtText = "-";
    if (provenance.importedAt && provenance.importedAt !== "-") {
      var importedTs = Date.parse(provenance.importedAt);
      importedAtText = Number.isFinite(importedTs) ? new Date(importedTs).toLocaleString("ko-KR", { hour12: false }) : provenance.importedAt;
    }
    var basis = reproductionBasis(r);
    var topCtx = jget(K.lastTop, null);
    var topItem = topCtx && topCtx.items ? topCtx.items[r.code] : null;
    var queryStudioCtx = studioContextFromQuery();
    var detailShortCtx = shortlistContextFromQuery();
    if (!detailShortCtx || !detailShortCtx.materialId) {
      var storedShortCtx = shortlistContextG();
      if (storedShortCtx && storedShortCtx.materialId && shortlistEntryForCode(storedShortCtx, r.code)) {
        detailShortCtx = storedShortCtx;
      }
    }
    if (detailShortCtx && detailShortCtx.materialId) {
      var prevShortCtx = shortlistContextG();
      if (prevShortCtx && prevShortCtx.materialId === detailShortCtx.materialId) {
        detailShortCtx = Object.assign({}, prevShortCtx, detailShortCtx);
      }
      shortlistContextS(detailShortCtx);
    }
    var shortlistItem = detailShortCtx ? shortlistEntryForCode(detailShortCtx, r.code) : null;
    var compareCtxRows = cmpCtxFor(r.code);
    var detailCtxRows = [];
    if (queryStudioCtx && (queryStudioCtx.materialId || queryStudioCtx.materialLabel)) {
      detailCtxRows.push({
        source: "additive-studio-query",
        sourceLabel: "Additive Studio",
        materialId: queryStudioCtx.materialId || "",
        materialLabel: queryStudioCtx.materialLabel || queryStudioCtx.materialId || "-",
        recommendationTier: queryStudioCtx.recommendationTier || "bronze",
        recommendationTierLabel: queryStudioCtx.recommendationTierLabel || recommendationTierLabel(queryStudioCtx.recommendationTier || "bronze"),
        role: queryStudioCtx.role || "",
        expected: queryStudioCtx.expected || "",
        risk: queryStudioCtx.risk || "",
        alternatives: queryStudioCtx.alternatives || [],
      });
    }
    compareCtxRows.forEach(function (x) {
      var sig = String(x.signature || ((x.materialId || "") + "|" + (x.source || "")));
      if (detailCtxRows.some(function (r0) { return String(r0.signature || ((r0.materialId || "") + "|" + (r0.source || ""))) === sig; })) return;
      detailCtxRows.push(x);
    });
    var additiveTierContextCards = detailCtxRows.length
      ? detailCtxRows.slice(0, 3).map(function (x) {
        var altText = Array.isArray(x.alternatives) && x.alternatives.length ? x.alternatives.join(", ") : "대체 후보 탐색 필요";
        var tierLabel = x.recommendationTierLabel || recommendationTierLabel(x.recommendationTier || "bronze");
        return "<article class='list-link'><strong>" + esc(x.materialLabel || x.materialId || "-") + " <em class='tier-chip'>" + esc(tierLabel) + "</em></strong>"
          + "<span>역할: " + esc(x.role || "-") + " | 예상 변화: " + esc(x.expected || "-") + "</span>"
          + "<span class='additive-card-meta'>리스크: " + esc(x.risk || "-") + "</span>"
          + "<details class='card-more'><summary>더보기</summary>"
          + "<span class='additive-card-meta'>추천 강도: " + esc(tierLabel) + "</span>"
          + "<span class='additive-card-meta'>대체 물질: " + esc(altText) + "</span>"
          + "</details></article>";
      }).join("")
      : "<p class='detail-block'>추천 강도 컨텍스트가 없습니다.</p>";
    var topReasonBlock = topItem
      ? "<p class='detail-block'><strong>Top 추천 순위:</strong> " + esc(String(topItem.rank)) + "위</p><p class='detail-block'><strong>왜 Top 추천인지:</strong> " + esc(topItem.line1) + "</p><p class='detail-block reason-two-line'>" + esc(topItem.line2) + "</p>" + (topItem.shortlistLine ? ("<p class='detail-block'><strong>핵심 근거:</strong> " + esc(topItem.shortlistLine) + "</p>") : "")
      : "<p class='detail-block'>최근 Top 5 추천 컨텍스트에 포함되지 않았습니다.</p>";
    var shortlistReasonLine = detailShortCtx && detailShortCtx.materialId
      ? (shortlistItem
        ? esc(shortlistItem.line || [shortlistItem.outcome, shortlistItem.repro, shortlistItem.goalFit, shortlistItem.contribution].filter(Boolean).join(" / "))
        : "현재 Gold 숏리스트 상위권에는 포함되지 않았습니다.")
      : "Gold 숏리스트 컨텍스트가 없습니다.";
    var additiveInsights = detailAdditiveInsights(r);
    var relatedAdditiveCards = additiveSummaryCards(additiveInsights, "관련 추가 배합물질 정보가 없습니다.", false);
    var upgradeAdditives = detailUpgradeAdditiveSuggestions(r, additiveInsights);
    var upgradeAdditiveCards = additiveSummaryCards(upgradeAdditives, "업그레이드용 추가 물질 제안이 없습니다.", true);
    var addPlan = additiveAdjustmentPlan(r);
    var inferredMaterialRoles = inferMaterialRoles(r);
    var materialRolePanelHtml = inferredMaterialRoles.length
      ? ("<div class='material-role-panel' data-material-role-panel='" + esc(r.code) + "'><table class='material-role-table'><thead><tr><th>Material</th><th>Role</th><th>Confidence</th></tr></thead><tbody>"
        + inferredMaterialRoles.map(function (row) {
          return "<tr data-material-role-row='" + esc(row.materialId || row.material) + "'>"
            + "<td data-role-material>" + esc(row.material || "-") + "</td>"
            + "<td><span class='role-chip' data-role-name='" + esc(row.role || "-") + "'>" + esc(row.role || "-") + "</span></td>"
            + "<td><strong class='role-confidence' data-role-confidence='" + esc(row.confidenceText || "0%") + "'>" + esc(row.confidenceText || "0%") + "</strong></td>"
            + "</tr>";
        }).join("")
        + "</tbody></table></div>")
      : "<p class='detail-block'>추론 가능한 material role 데이터가 없습니다.</p>";
    var improvementRecs = generateAdditiveRecommendations(r);
    var recipeVariants = recipeVariantsForBase(r.code);
    var recipeVariantMap = {};
    recipeVariants.forEach(function (x) { recipeVariantMap[x.variantCode] = x; });
    var roleDemandLine = improvementRecs.length ? String(improvementRecs[0].roleDemandLine || "") : "";
    var recCardsHtml = improvementRecs.length
      ? ("<div class='recommend-grid' data-detail-recommendations='" + esc(r.code) + "' data-role-based='true'>" + improvementRecs.map(function (rec, idx) {
        return "<article class='recommend-card' data-recommend-strategy='" + esc(rec.strategy) + "'>"
          + "<h3>" + esc(rec.strategy) + "</h3>"
          + "<p><strong>Additive:</strong> " + esc(rec.additive || "-") + "</p>"
          + "<p><strong>Effect:</strong> " + esc(rec.effect || "-") + "</p>"
          + "<p><strong>Role Fit:</strong> <span class='chip' data-recommend-role='" + esc(rec.role || "-") + "'>" + esc(rec.role || "-") + "</span> <span class='muted-inline' data-recommend-role-confidence>" + esc(rec.roleConfidence || "0%") + "</span></p>"
          + "<p class='detail-block reason-two-line'><strong>Role reason:</strong> " + esc(rec.roleReason || "-") + "</p>"
          + "<p><strong>Risk:</strong> <span class='chip'>" + esc(rec.risk || "-") + "</span></p>"
          + "<p><strong>Difficulty:</strong> <span class='chip'>" + esc(rec.difficulty || "-") + "</span></p>"
          + "<div class='card-actions compact-actions'><button type='button' class='ghost-btn' data-create-variant='" + esc(String(idx)) + "'>Create Variant</button></div>"
          + "</article>";
      }).join("") + "</div>")
      : "<p class='detail-block'>개선 제안을 생성하지 못했습니다.</p>";
    var variantHistoryHtml = recipeVariants.length
      ? ("<div class='variant-history-panel' data-variant-history='" + esc(r.code) + "'>" + recipeVariants.map(function (row) {
        var createdAt = recipeVariantTimestamp(row.createdAt);
        var createdLabel = createdAt ? new Date(createdAt).toLocaleString("ko-KR", { hour12: false }) : "-";
        var activeClass = focusVariantCode && focusVariantCode === row.variantCode ? " is-active" : "";
        return "<article class='variant-history-row" + activeClass + "' data-variant-code='" + esc(row.variantCode) + "'>"
          + "<div class='recipe-head'><strong>" + esc(row.variantCode) + "</strong><span class='chip'>" + esc(row.strategy || "-") + "</span></div>"
          + "<p class='detail-block'><strong>Additive:</strong> " + esc(row.additive || "-") + "</p>"
          + "<p class='detail-block'><strong>Created:</strong> " + esc(createdLabel) + "</p>"
          + "<div class='card-actions compact-actions'><button type='button' class='ghost-btn start-link' data-variant-to-exp='" + esc(row.variantCode) + "'>실험 후보 등록</button></div>"
          + "</article>";
      }).join("") + "</div>")
      : "<p class='detail-block'>생성된 Variant가 없습니다. Recommendation 카드에서 Create Variant를 실행하세요.</p>";
    var corePlanCards = additivePlanCards(addPlan.core, "핵심 추가 물질 정보가 없습니다.");
    var increasePlanCards = additivePlanCards(addPlan.increase, "늘려볼 후보가 없습니다.");
    var decreasePlanCards = additivePlanCards(addPlan.decrease, "줄여볼 후보가 없습니다.");
    var cautiousPlanCards = additivePlanCards(addPlan.cautious, "보수적으로 시작할 물질이 없습니다.");
    var detailVariantSeed = []
      .concat(addPlan.core || [])
      .concat(addPlan.increase || [])
      .concat(addPlan.decrease || [])
      .concat(addPlan.cautious || [])
      .concat(upgradeAdditives || [])
      .map(function (x) {
        var m = x.material || null;
        return {
          material: m,
          materialId: m ? m.materialId : "",
          label: x.label || (m ? materialDisplayLabel(m) : ""),
          role: x.role || (m ? materialRoleText(m) : ""),
          expected: x.expected || (m ? materialExpectedChangeText(m, null) : ""),
          risk: x.risk || (m ? materialRiskText(m) : ""),
          difficulty: x.difficulty || (m ? materialExperimentDifficulty(m, x.risk || "", "중립", x.rangeText || "") : "보통"),
          rangeText: x.rangeText || (m ? materialFormulationRangeText(m) : ""),
          evidenceSuccess: Number(x.successHits || x.evidenceSuccess || 0),
          evidenceUsage: Number(x.usageHits || x.evidenceUsage || 0),
          alternatives: Array.isArray(x.alternatives) ? x.alternatives : [],
          recommendationTier: Number(x.successHits || 0) >= 4 ? "gold" : "silver",
        };
      });
    var detailVariants = buildExperimentVariants({
      sourceLabel: "Detail",
      targetProperty: r.targetProperty || (inferGoalDefForRecipe(r) ? inferGoalDefForRecipe(r).label : "핵심 물성"),
      goalLabel: inferGoalDefForRecipe(r) ? inferGoalDefForRecipe(r).label : "",
      targetProduct: r.targetProduct || "",
      candidates: detailVariantSeed,
      baseCode: r.code,
    });
    var detailVariantCards = variantCardsHtml(detailVariants, "data-detail-variant");
    var detailShortMetaByCode = {};
    if (detailShortCtx && Array.isArray(detailShortCtx.entries)) {
      detailShortCtx.entries.forEach(function (x) {
        if (!x || !x.code) return;
        detailShortMetaByCode[x.code] = x;
      });
    }
    var detailGoalDef = inferGoalDefForRecipe(r);
    var detailGoalLabel = detailGoalDef ? detailGoalDef.label : (r.targetProperty || "핵심 물성");
    var detailSelectedCtx = detailCtxRows.length ? detailCtxRows[0] : null;
    var detailPicks = primaryPickFromRows({
      rows: [r],
      variants: detailVariants,
      shortlistCtx: detailShortCtx || null,
      shortlistMetaByCode: detailShortMetaByCode,
      goalLabel: detailGoalLabel,
      sourceLabel: "detail-primary-pick",
      selectedMaterialId: detailSelectedCtx ? detailSelectedCtx.materialId : "",
      selectedMaterialLabel: detailSelectedCtx ? detailSelectedCtx.materialLabel : "",
      relatedCount: detailShortCtx ? Number(detailShortCtx.relatedCount || 0) : 0,
      successCount: detailShortCtx ? Number(detailShortCtx.successCount || 0) : 0,
      sparseHint: detailShortCtx ? String(detailShortCtx.sparseHint || "") : "",
    });
    var detailPrimaryHtml = detailPicks && detailPicks.primary
      ? (primaryPickCardHtml(detailPicks.primary, "is-primary", 'data-detail-primary-start="primary"')
        + (detailPicks.alternative
          ? ('<details class="card-more"><summary>대안 1개 보기</summary>' + primaryPickCardHtml(detailPicks.alternative, "is-alt", 'data-detail-primary-start="alternative"') + "</details>")
          : ""))
      : "<p class='detail-block'>먼저 실험할 1안을 생성하지 못했습니다.</p>";
    var materialRows = r.materialHits.length
      ? "<ul class='plain-list'>" + r.materialHits.slice(0, 8).map(function (m) {
        var role = m.roles || m.categoryTags || "-";
        return "<li><strong>" + esc(m.standardName || m.materialId || "-") + "</strong> - " + esc(role) + "</li>";
      }).join("") + "</ul>"
      : "<p class='detail-block'>material master 연결 원료 정보가 없습니다.</p>";
    var checklistRows = [
      { label: "배합 정보 확인", ok: has_repro_1kg(r), note: has_repro_1kg(r) ? "1kg 기준 배합 확인 가능" : "1kg 배합 정보 보완 필요" },
      { label: "SOP 확인", ok: (r.processSopRaw || "").length >= 20, note: (r.processSopRaw || "").length >= 20 ? "공정 SOP 확인 가능" : "공정 SOP 보완 필요" },
      { label: "핵심 추가 배합물질 확보 여부", ok: previewAdditives(r, null, 3).length > 0, note: previewAdditives(r, null, 3).length > 0 ? "추가 물질 후보 확인 가능" : "추가 물질 확인 필요" },
      { label: "예상 리스크 확인", ok: !!String(r.risks || "").trim(), note: String(r.risks || "").trim() ? "리스크 메모 확인 가능" : "리스크 정보 보완 필요" },
    ];
    var checklistHtml = "<ul class='plain-list'>"
      + checklistRows.map(function (x) {
        return "<li><strong>" + esc(x.label) + ":</strong> " + (x.ok ? "완료" : "확인 필요") + " - " + esc(x.note) + "</li>";
      }).join("")
      + "</ul>";
    var detailReproPack = recipeReproPack(r);
    var reproCoreRows = (detailReproPack.rows || []).slice(0, 5);
    var reproCoreHtml = reproCoreRows.length
      ? ("<ul class='plain-list detail-compact-list'>" + reproCoreRows.map(function (x) {
        var grams = Number(x.grams || 0);
        var gText = grams > 0 ? grams.toFixed(1) + " g" : "-";
        return "<li><strong>" + esc(x.name || "-") + ":</strong> " + esc(gText) + " <span class='muted-inline'>(" + esc(x.ratioText || "-") + ")</span></li>";
      }).join("") + "</ul>")
      : "<p class='detail-block'>핵심 성분 환산값이 없습니다.</p>";
    var reproSummaryLine = detailReproPack.statusKey === "not_convertible"
      ? ("1kg 기준 환산 불가: " + (detailReproPack.reason || "불가 사유 확인 필요"))
      : ("환산 기준: " + (detailReproPack.basisLabel || "-"));
    var reproStepCount = (detailReproPack.processSteps || []).length;
    var reproWarnTop = (detailReproPack.warnings || [])[0] || "-";
    var compactWarn = "";
    if (detailReproPack.classCode === "C") {
      compactWarn = '<div class="detail-compact-alert is-risk"><strong>재현 상태 C:</strong> 1kg 환산 불가 · ' + esc(detailReproPack.reason || "필수 정보 부족") + "</div>";
    } else if (r.tier !== "A") {
      compactWarn = '<div class="detail-compact-alert"><strong>참고용 데이터:</strong> 재현 전 검토가 필요합니다.</div>';
    }
    var reproAnalytics = calculateReproAnalytics(r.code);
    var reliabilityStatus = qualityStatusFromReproScore(reproAnalytics.reproScore);
    var reliabilityLastDate = reproAnalytics.lastExperimentAt
      ? new Date(reproAnalytics.lastExperimentAt).toLocaleString("ko-KR", { hour12: false })
      : "-";
    var reliabilityPanelHtml = "<div class='reliability-grid' data-detail-reliability='" + esc(r.code) + "'>"
      + "<p class='detail-block'><strong>Experiment Count:</strong> <span data-detail-exp-count='" + esc(r.code) + "'>" + esc(String(reproAnalytics.experimentCount)) + "</span></p>"
      + "<p class='detail-block'><strong>Success Rate:</strong> <span data-detail-success-rate='" + esc(r.code) + "'>" + esc(reproAnalytics.successRatePct.toFixed(1)) + "%</span></p>"
      + "<p class='detail-block'><strong>Repro Score:</strong> <span class='repro-score-badge' data-detail-repro-score='" + esc(r.code) + "'>" + esc(reproAnalytics.reproScore.toFixed(1)) + "</span></p>"
      + "<p class='detail-block'><strong>Last Experiment:</strong> <span data-detail-last-exp='" + esc(r.code) + "'>" + esc(reliabilityLastDate) + "</span></p>"
      + "<p class='detail-block'><strong>Auto Quality:</strong> <span class='quality-chip " + esc(reliabilityStatus) + "'>" + esc(reliabilityStatus) + "</span></p>"
      + "</div>";
    var railGoal = detailGoalLabel || r.targetProperty || "-";
    var railAdditives = previewAdditives(r, null, 2);
    var railAdditiveText = railAdditives.length ? railAdditives.join(", ") : "핵심 추가 배합물질 정보 없음";
    var similarShortlistRows = [];
    if (detailShortCtx && detailShortCtx.materialId) {
      similarShortlistRows = materialRecipeShortlist(detailShortCtx.materialId, detailShortCtx.goalKey || "", 8)
        .map(function (entry, idx) {
          var meta = shortlistEntryMeta(entry, idx + 1, detailShortCtx.materialLabel || detailShortCtx.materialId, detailShortCtx.goalLabel || railGoal);
          if (!meta || meta.code === r.code) return null;
          return meta;
        })
        .filter(Boolean)
        .slice(0, 4);
    }
    var similarShortlistHtml = similarShortlistRows.length
      ? ("<ul class='plain-list'>" + similarShortlistRows.map(function (x) {
        return "<li><strong><a href='./detail.html?code=" + encodeURIComponent(x.code) + "'>" + esc(x.code) + "</a></strong> - " + esc(x.line || "-") + "</li>";
      }).join("") + "</ul>")
      : "<p class='detail-block'>같은 기준의 유사/후보 레시피 정보가 없습니다.</p>";
    var engineSimilarRows = similarRecipesForRecipe(r, 5).filter(function (entry) {
      return entry && entry.recipe && entry.recipe.code !== r.code;
    }).slice(0, 5);
    var engineSimilarHtml = "<div class='similar-recipes-panel'><p class='inline-note'><strong>Similarity Engine Top 5</strong></p><div class='similar-recipes-list'>"
      + (engineSimilarRows.length
        ? engineSimilarRows.map(function (entry) {
          var row = entry.recipe;
          return "<a class='similar-recipe-row' href='./detail.html?code=" + encodeURIComponent(row.code) + "'><strong>" + esc(row.code) + "</strong><span>" + esc(row.title || "-") + "</span><em class='similarity-score'>" + esc(similarityScoreText(entry.score)) + "</em></a>";
        }).join("")
        : "<div class='empty-row'>기준 유사도(0.60 이상) 레시피가 없습니다.</div>")
      + "</div></div>";
    var additiveFoundation = additiveFoundationRows(r, 3);
    var additiveFoundationHtml = additiveFoundation.length
      ? ("<div class='recommend-grid'>" + additiveFoundation.map(function (row) {
        return "<article class='recommendation-card'><h3>" + esc(row.strategy || "-") + "</h3><p><strong>Additive:</strong> " + esc(row.additive || "-") + "</p><p><strong>Expected Effect:</strong> " + esc(row.effect || "-") + "</p><p><strong>Risk:</strong> <span class='chip'>" + esc(row.risk || "-") + "</span></p><p><strong>Difficulty:</strong> <span class='chip'>" + esc(row.difficulty || "-") + "</span></p></article>";
      }).join("") + "</div>")
      : "<p class='detail-block'>목표 물성 기반 Additive foundation 제안을 생성하지 못했습니다.</p>";
    function foldSection(title, bodyHtml, openFlag) {
      return '<details class="detail-fold"' + (openFlag ? " open" : "") + '><summary>' + esc(title) + "</summary><div class='detail-fold-body'>" + bodyHtml + "</div></details>";
    }
    rt.innerHTML = '<section class="detail-console-layout">'
      + '<div class="detail-console-main">'
      + '<section class="detail-hero detail-hero-compact"><div class="detail-code">' + esc(r.code) + "</div><h1>" + esc(r.title) + '</h1><p class="detail-purpose reason-two-line">' + esc(r.application || "-") + "</p>" + status + compactWarn
      + '<div class="card-actions detail-main-cta"><a class="solid-link" data-exp-start-detail="' + esc(r.code) + '" href="./experiment-log.html?code=' + encodeURIComponent(r.code) + '">실험기록 시작</a><button class="ghost-btn" data-cmp="' + esc(r.code) + '">비교 추가</button><button class="ghost-btn variant-button" data-detail-generate-variant="' + esc(r.code) + '">Generate Variant</button><button class="ghost-btn" data-fav="' + esc(r.code) + '">즐겨찾기</button></div></section>'
      + '<section class="detail-priority-grid">'
      + '<article class="detail-card detail-card-key"><h2>선택 레시피 정보</h2><p class="detail-block"><strong>레시피 코드:</strong> ' + esc(r.code) + '</p><p class="detail-block"><strong>목표제품:</strong> ' + esc(r.targetProduct || "-") + '</p><p class="detail-block"><strong>목표물성:</strong> ' + esc(r.targetProperty || "-") + '</p><p class="detail-block reason-two-line"><strong>핵심 원료:</strong> ' + esc(keyIngredients) + '</p><p class="detail-block"><strong>Source:</strong> <span class="source-chip" data-provenance-source="' + esc(r.code) + '">' + esc(provenance.source || "Dataset") + '</span></p><p class="detail-block"><strong>Imported date:</strong> <span data-provenance-imported="' + esc(r.code) + '">' + esc(importedAtText) + '</span></p><p class="detail-block"><strong>Notebook name:</strong> <span data-provenance-notebook="' + esc(r.code) + '">' + esc(provenance.notebookName || "-") + '</span></p><p class="detail-block"><strong>A/B 상태:</strong> ' + esc(qualityLabel(r)) + ' | <strong>재현 가능 여부:</strong> ' + esc(reproText) + "</p></article>"
      + '<article class="detail-card detail-card-key"><h2>Top 추천 근거</h2>' + topReasonBlock + '<div class="card-actions compact-actions"><a class="solid-link" href="./results.html">전체 추천 보기</a></div></article>'
      + '<article class="detail-card detail-card-key"><h2>Gold 숏리스트 포함 사유</h2><p class="detail-block"><strong>기준 Gold 물질:</strong> ' + esc((detailShortCtx && detailShortCtx.materialId) ? (detailShortCtx.materialLabel || detailShortCtx.materialId) : "-") + '</p><p class="detail-block reason-two-line">' + shortlistReasonLine + "</p></article>"
      + '<article class="detail-card detail-card-focus"><h2>먼저 실험할 1안</h2><p class="detail-block">기준 레시피 기반 후보안으로 바로 1차 실험을 시작합니다.</p>' + detailPrimaryHtml + "</article>"
      + '<article class="detail-card detail-card-focus"><h2>재현 패키지</h2><div class="detail-repro-summary"><div class="detail-repro-head">' + reproPackBadgeHtml(detailReproPack) + '<span class="source-chip">제조순서 ' + esc(String(reproStepCount)) + " step</span></div><p class='detail-block'>" + esc(reproSummaryLine) + "</p><p class='detail-block'><strong>주의:</strong> " + esc(reproWarnTop) + "</p><p class='detail-block detail-mini-caption'>1) 재현 가능 상태 · 2) 1kg 기준 배합표 · 3) 원문 배합/비율 정보 · 4) 제조순서 · 5) 주의사항 / 결측 정보</p>" + reproCoreHtml + reproPackBlockHtmlFromPack(detailReproPack, { compact: true, context: "detail" }) + "<details class='card-more repro-pack-collapse'><summary>배합표/제조순서 상세 보기</summary>" + reproPackBlockHtmlFromPack(detailReproPack, { compact: false, context: "detail-full" }) + "</details></div></article>"
      + '<article class="detail-card detail-card-key"><h2>Repro Reliability</h2><p class="detail-block">Experiment Session 기반 재현 신뢰도 지표입니다.</p>' + reliabilityPanelHtml + "</article>"
      + '<article class="detail-card detail-card-key"><h2>Similar Recipes</h2><p class="detail-block">구조 유사도(재료/바인더/활성화제/목표물성) 기반 상위 후보입니다.</p>' + engineSimilarHtml + "</article>"
      + '<article class="detail-card detail-card-key"><h2>Additive Recommendation Foundation</h2><p class="detail-block">목표 물성 + 레시피 메타 기반 보수/균형/공격 출발 제안입니다.</p>' + additiveFoundationHtml + "</article>"
      + '<article class="detail-card detail-card-key"><h2>Material Roles</h2><p class="detail-block">레시피 원료 + 실험 결과 + effects/risks 메타 기반 자동 추론 결과입니다.</p>' + materialRolePanelHtml + "</article>"
      + '<article class="detail-card detail-card-focus"><h2>Recipe Improvement Suggestions</h2><p class="detail-block">Gap/실험결과/원료 특성을 기반으로 보수/균형/공격 3안 제안을 생성했습니다.</p><p class="detail-block" data-role-demand-line><strong>Role demand:</strong> ' + esc(roleDemandLine || "-") + "</p>" + recCardsHtml + "</article>"
      + '<article class="detail-card detail-card-key"><h2>Variant History</h2><p class="detail-block">추천 카드에서 생성한 Variant 이력을 관리합니다.</p>' + variantHistoryHtml + "</article>"
      + "</section>"
      + '<section class="detail-secondary-stack">'
      + foldSection("관련 추가 배합물질 제안", "<p class='detail-block'>핵심 1~2개만 먼저 검토하고 필요 시 확장하세요.</p>" + relatedAdditiveCards, false)
      + foldSection("유사/후보 레시피 제안 (레시피 업그레이드용 추가 물질)", "<p class='detail-block'>동일 Gold 물질 기준 상위 레시피와 컨텍스트를 함께 확인합니다.</p>" + similarShortlistHtml + "<p class='detail-block'><strong>추천 강도 컨텍스트</strong></p>" + additiveTierContextCards + "<p class='detail-block'><strong>레시피 업그레이드용 추가 물질</strong></p>" + upgradeAdditiveCards, false)
      + foldSection("실험 후속안 생성 (실험용 배합 후보안 생성 / 실험 적용 가이드 (추가 물질) / 다음 실험에서 늘려볼 후보 / 다음 실험에서 줄여볼 후보 / 보수적으로 시작해야 하는 물질)", "<p class='detail-block'>보수/균형/공격 후속안을 요약으로 보고 필요할 때 펼쳐서 확인합니다.</p>" + detailVariantCards + "<details class='card-more'><summary>후속 물질 가이드 보기</summary><p class='detail-block'><strong>핵심 추가 물질</strong></p>" + corePlanCards + "<p class='detail-block'><strong>다음 실험에서 늘려볼 후보</strong></p>" + increasePlanCards + "<p class='detail-block'><strong>다음 실험에서 줄여볼 후보</strong></p>" + decreasePlanCards + "<p class='detail-block'><strong>보수적으로 시작해야 하는 물질</strong></p>" + cautiousPlanCards + "</details>", false)
      + foldSection("재현 판단 근거 / 원료 마스터", "<p class='detail-block'><strong>재현 판단 근거</strong></p><ul class='plain-list'>" + basis.reproducible.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul><p class='detail-block'><strong>참고용 사유</strong></p><ul class='plain-list'>" + basis.reference.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul><p class='detail-block'><strong>누락 정보</strong></p><ul class='plain-list'>" + basis.missing.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul><p class='detail-block'><strong>원료 마스터 요약</strong></p>" + materialRows + "<p class='detail-block'><strong>재현 준비 체크</strong></p>" + checklistHtml, false)
      + "</section>"
      + "</div>"
      + '<aside class="detail-decision-rail"><div class="detail-rail-sticky"><h2>실험 의사결정</h2><p class="detail-block"><strong>기준 레시피:</strong> ' + esc(r.code) + '</p><p class="detail-block"><strong>목표 물성:</strong> ' + esc(railGoal) + '</p><p class="detail-block reason-two-line"><strong>핵심 추가 배합물질:</strong> ' + esc(railAdditiveText) + '</p><p class="detail-block"><strong>재현 상태:</strong> ' + esc(detailReproPack.classCode || "C") + "</p><div class='card-actions rail-actions'><a class='solid-link' data-exp-start-detail='" + esc(r.code) + "' href='./experiment-log.html?code=" + encodeURIComponent(r.code) + "'>실험기록 시작</a><button class='ghost-btn' data-cmp='" + esc(r.code) + "'>비교 추가</button><a class='ghost-btn start-link' data-detail-primary-start='primary' href='./experiment-log.html?code=" + encodeURIComponent(r.code) + "'>이 후보안으로 실험</a></div></div></aside>"
      + "</section>";
    rt.querySelectorAll("[data-cmp]").forEach(function (btn) {
      btn.addEventListener("click", function () { alert(cmpA(r.code)); });
    });
    rt.querySelectorAll("[data-fav]").forEach(function (btn) {
      btn.addEventListener("click", function () { btn.textContent = favT(r.code) ? "즐겨찾기 해제" : "즐겨찾기"; });
    });
    bindPrimaryPickStart(rt, "data-detail-primary-start", detailPicks, "detail-primary-pick");
    rt.querySelectorAll("[data-create-variant]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var idx = Number(btn.getAttribute("data-create-variant"));
        if (!(idx >= 0)) return;
        var rec = improvementRecs[idx];
        if (!rec) return;
        var created = createRecipeVariant(r, rec);
        if (!created) {
          alert("Variant 생성 실패: 레시피 정보가 부족합니다.");
          return;
        }
        alert("Variant 생성 완료: " + created.variantCode);
        location.href = "./detail.html?code=" + encodeURIComponent(r.code) + "&variantCode=" + encodeURIComponent(created.variantCode);
      });
    });
    rt.querySelectorAll("[data-variant-to-exp]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var variantCode = String(btn.getAttribute("data-variant-to-exp") || "");
        var variant = recipeVariantMap[variantCode] || recipeVariantByCode(variantCode);
        if (!variant) {
          alert("Variant 정보를 찾지 못했습니다.");
          return;
        }
        var payload = recipeVariantPrefillPayload(variant, r);
        if (!payload) {
          alert("실험 세션 연계 데이터 생성에 실패했습니다.");
          return;
        }
        jset(K.expPrefill, payload);
        location.href = "./experiment-log.html?code=" + encodeURIComponent(r.code);
      });
    });
    rt.querySelectorAll("[data-exp-start-detail]").forEach(function (a) {
      a.addEventListener("click", function () {
        var fromTop = topItem || recommendationReasonFor(r.code);
        saveLaunchContext({
          from: "detail",
          code: r.code,
          title: r.title,
          rank: topItem ? topItem.rank : 0,
          line1: fromTop.line1 || "",
          line2: fromTop.line2 || "",
          keyIngredients: r.keyIngredientsRaw || r.ingredientsRaw || "",
          coreAdditives: previewAdditives(r, null, 3),
        });
      });
    });
    rt.querySelectorAll("[data-detail-variant]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var idx = Number(btn.getAttribute("data-detail-variant"));
        if (!(idx >= 0)) return;
        var variant = detailVariants[idx];
        if (!variant) return;
        var payload = variantPrefillPayload(variant, r.code, { sourceLabel: "Detail" });
        if (!payload) return;
        jset(K.expPrefill, payload);
        location.href = "./experiment-log.html?code=" + encodeURIComponent(r.code);
      });
    });
    rt.querySelectorAll("[data-detail-generate-variant]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var goalText = String(r.targetProperty || (inferGoalDefForRecipe(r) ? inferGoalDefForRecipe(r).label : "") || "").trim();
        var bundle = buildFormulationBundle(goalText, R);
        var cand = null;
        if (bundle && Array.isArray(bundle.candidates) && bundle.candidates.length) {
          cand = bundle.candidates.find(function (x) { return x.strategy === "Balanced"; }) || bundle.candidates[0];
        }
        var additiveText = cand && Array.isArray(cand.recommended_additives)
          ? cand.recommended_additives.slice(0, 2).join(", ")
          : "";
        if (!additiveText) {
          additiveText = improvementRecs.length ? String(improvementRecs[0].additive || "-") : "-";
        }
        var strategy = cand ? String(cand.strategy || "Balanced") : "Balanced";
        var created = createRecipeVariant(r, {
          strategy: strategy,
          additive: additiveText || "-",
          effect: cand ? String(cand.formula_adjustment || "") : "Generated Variant",
          risk: strategy === "Aggressive" ? "high" : (strategy === "Balanced" ? "medium" : "low"),
          difficulty: strategy === "Aggressive" ? "hard" : (strategy === "Balanced" ? "medium" : "easy"),
        });
        if (!created) {
          alert("Variant 생성 실패: 레시피 정보를 확인하세요.");
          return;
        }
        location.href = "./detail.html?code=" + encodeURIComponent(r.code) + "&variantCode=" + encodeURIComponent(created.variantCode);
      });
    });
  }


  function recipeDetailDeepPage() {
    var rt = document.querySelector("[data-recipe-detail-root]");
    if (!rt) return;
    var p = new URLSearchParams(location.search);
    var selectedId = String(localStorage.getItem(K.selectedRecipeId) || "");
    var code = norm(p.get("code") || p.get("id") || selectedId);
    var recipe = by(code) || A[0] || R[0] || null;
    if (!recipe) {
      rt.innerHTML = '<section class="container"><h2>레시피 상세 분석</h2><div class="recipe-detail-panel"><div class="empty-row">표시할 레시피가 없습니다.</div></div></section>';
      return;
    }
    localStorage.setItem(K.selectedRecipeId, recipe.code);
    var keyItems = previewIngredients(recipe, 8);
    var additiveItems = previewAdditives(recipe, null, 6);
    var roles = inferMaterialRoles(recipe);
    var expectedPerf = tidyDisplayText(
      recipe.outcomeReason || recipe.outcome || (recipe.targetProperty ? (recipe.targetProperty + " 중심 성능 확인") : ""),
      "기대 성능 근거가 부족해 탐색형으로 검토하세요."
    );
    var riskText = tidyDisplayText(recipe.risks || "", "명시된 리스크가 없어 사전 소량 테스트를 권장합니다.");
    var roleRows = roles.length
      ? ("<ul class='plain-list'>"
        + roles.slice(0, 8).map(function (row) {
          return "<li><strong>" + esc(row.material || "-") + "</strong> - " + esc(row.role || "modifier") + " <span class='source-chip'>" + esc(row.confidenceText || "낮음") + "</span></li>";
        }).join("")
        + "</ul>")
      : "<p>-</p>";
    var keyTags = keyItems.length
      ? keyItems.map(function (m) { return "<span>" + esc(m) + "</span>"; }).join("")
      : "<span>-</span>";
    var additiveTags = additiveItems.length
      ? additiveItems.map(function (m) { return "<span>" + esc(m) + "</span>"; }).join("")
      : "<span>-</span>";
    rt.innerHTML = "<section class='container'>"
      + "<h2>레시피 상세 분석</h2>"
      + "<div class='recipe-detail-panel'>"
      + "<article class='detail-card'>"
      + "<h3>" + esc(recipe.title || recipe.code) + "</h3>"
      + "<p class='detail-block'><strong>레시피 코드:</strong> " + esc(recipe.code) + " | <strong>목표 물성:</strong> " + esc(recipe.targetProperty || "-") + "</p>"
      + "<div class='detail-section'><h4>레시피 구성</h4>"
      + "<p class='detail-block'><strong>핵심 원료</strong></p><div class='detail-tags'>" + keyTags + "</div>"
      + "<p class='detail-block'><strong>추가 배합 물질</strong></p><div class='detail-tags'>" + additiveTags + "</div>"
      + "<p class='detail-block'><strong>1kg 기준 배합</strong></p>" + renderRecipeTable(recipe)
      + "</div>"
      + "<div class='detail-section'><h4>원료 역할</h4>" + roleRows + "</div>"
      + "<div class='detail-section'><h4>기대 성능</h4><p>" + esc(expectedPerf) + "</p></div>"
      + "<div class='detail-section'><h4>리스크</h4><p>" + esc(riskText) + "</p></div>"
      + "<div class='card-actions compact-actions'><a class='ghost-btn' href='./results.html'>결과로 돌아가기</a><a class='solid-link' href='./detail.html?code=" + encodeURIComponent(recipe.code) + "'>기존 상세 콘솔 열기</a></div>"
      + "</article>"
      + "</div>"
      + "</section>";
  }


  function compare() {
    var rt = document.querySelector("[data-compare-root]");
    if (!rt) return;
    var rows = cmpG().map(by).filter(Boolean);
    if (rows.length < 2) {
      rt.innerHTML = '<div class="empty-panel"><h2>비교할 레시피를 2개 이상 선택하세요.</h2><a class="solid-link" href="./results.html">결과로 이동</a></div>';
      return;
    }
    var logs = logG();
    var logMap = {};
    var compareCtxMap = cmpCtxG();
    var shortlistCtx = shortlistContextG();
    logs.forEach(function (x) {
      if (!x || !x.recipeCode || logMap[x.recipeCode]) return;
      logMap[x.recipeCode] = x;
    });
    function materialFromLabel(label) {
      var low = String(label || "").toLowerCase();
      return M.find(function (m) {
        return materialDisplayLabel(m).toLowerCase() === low;
      }) || null;
    }
    function compareContextRows(code) {
      return Array.isArray(compareCtxMap[code]) ? compareCtxMap[code].slice(0, 3) : [];
    }
    function compareContextSummary(contexts) {
      if (!contexts.length) return "추가 배합물질 컨텍스트 기록 없음";
      return contexts.slice(0, 2).map(function (x) {
        var tail = x.goalLabel ? (" / 목표물성: " + x.goalLabel) : "";
        var tierLabel = x.recommendationTierLabel || recommendationTierLabel(x.recommendationTier || "bronze");
        return (x.materialLabel || x.materialId || "-") + " (" + tierLabel + ")" + tail;
      }).join(" | ");
    }
    function compareContextDetails(contexts) {
      if (!contexts.length) return "<span class='additive-card-meta'>스튜디오 유입 컨텍스트 기록이 없습니다.</span>";
      return contexts.map(function (x) {
        var altText = Array.isArray(x.alternatives) && x.alternatives.length
          ? x.alternatives.join(", ")
          : "대체 후보 탐색 필요";
        return "<span class='additive-card-meta'><strong>" + esc(x.materialLabel || x.materialId || "-") + "</strong> | 역할: " + esc(x.role || "-") + "</span>"
          + "<span class='additive-card-meta'>추천 강도: " + esc(x.recommendationTierLabel || recommendationTierLabel(x.recommendationTier || "bronze")) + "</span>"
          + "<span class='additive-card-meta'>예상 변화: " + esc(x.expected || "-") + " | 리스크: " + esc(x.risk || "-") + "</span>"
          + "<span class='additive-card-meta'>바인더 적합: " + esc(x.binderFit || "-") + " | 배합 범위: " + esc(x.rangeText || "-") + "</span>"
          + "<span class='additive-card-meta'>피해야 할 조건: " + esc(x.avoidWhen || "-") + " | 난이도: " + esc(x.difficulty || "보통") + "</span>"
          + "<span class='additive-card-meta'>대체 물질: " + esc(altText) + "</span>";
      }).join("");
    }
    function evaluationBadge(logRow) {
      if (!logRow || !logRow.evaluation) return '<span class="summary-chip">실험기록 없음</span>';
      if (logRow.evaluation === "성공") return '<span class="summary-chip success">실험기록: 성공</span>';
      if (logRow.evaluation === "실패") return '<span class="summary-chip failure">실험기록: 실패</span>';
      return '<span class="summary-chip pending">실험기록: 보완</span>';
    }
    function compareMeta(r) {
      var top = recommendationMetaFor(r.code);
      var logRow = logMap[r.code] || null;
      var risk = riskSignal(r);
      var succ = successScore(r);
      var info = infoCompletenessScore(r);
      var rankBonus = top.rank > 0 ? Math.max(0, 6 - top.rank) * 20 : 0;
      var score = reproPriority(r) * 120 + succ * 4 + info * 2 + rankBonus - (risk ? 28 : 0);
      if (logRow && logRow.evaluation === "실패") score -= 20;
      if (logRow && logRow.evaluation === "성공") score += 14;
      return {
        top: top,
        log: logRow,
        risk: risk,
        score: score,
        additives: previewAdditives(r, null, 3),
        keyIngredients: previewIngredients(r, 5),
        contexts: compareContextRows(r.code),
        shortlistLine: top.shortlistLine || shortlistLineForCode(shortlistCtx, r.code),
      };
    }
    var metas = {};
    rows.forEach(function (r) { metas[r.code] = compareMeta(r); });
    var ranked = rows.slice().sort(function (a, b) {
      return metas[b.code].score - metas[a.code].score;
    });
    var first = ranked[0];
    var alternative = ranked.find(function (r) {
      return r.code !== first.code && !metas[r.code].risk;
    }) || ranked[1];
    var caution = ranked.find(function (r) {
      if (r.code === first.code || (alternative && r.code === alternative.code)) return false;
      var m = metas[r.code];
      return m.risk || r.tier === "B" || (m.log && m.log.evaluation === "실패");
    }) || ranked[ranked.length - 1];
    function diffAdditives(base, other) {
      if (!base || !other) return [];
      var bset = {};
      (metas[base.code].additives || []).forEach(function (x) { bset[x] = true; });
      return (metas[other.code].additives || []).filter(function (x) { return !bset[x]; }).slice(0, 2);
    }
    function additiveDiffText(r) {
      if (!first || r.code === first.code) return "기준 후보";
      var plus = diffAdditives(first, r);
      var minus = diffAdditives(r, first);
      if (plus.length && minus.length) return "추가: " + plus.join(", ") + " / 기준만 포함: " + minus.join(", ");
      if (plus.length) return "추가: " + plus.join(", ");
      if (minus.length) return "기준만 포함: " + minus.join(", ");
      return "핵심 추가 물질 구성이 유사";
    }
    function likelyContributors() {
      var stats = {};
      ranked.forEach(function (r) {
        (metas[r.code].additives || []).forEach(function (label) {
          if (!stats[label]) stats[label] = { label: label, count: 0, codes: [], inFirst: false };
          stats[label].count += 1;
          stats[label].codes.push(r.code);
          if (first && r.code === first.code) stats[label].inFirst = true;
        });
      });
      return Object.keys(stats).map(function (label) {
        var st = stats[label];
        var m = materialFromLabel(label);
        var appearsIn = st.codes.slice(0, 3).join(", ");
        var expected = m ? materialExpectedChangeText(m, null) : "예상 변화는 상세 확인";
        var risk = m ? materialRiskText(m) : "리스크는 상세 확인";
        var score = (st.inFirst ? 4 : 0) + ((rows.length - st.count) * 2);
        return {
          label: label,
          appearsIn: appearsIn,
          expected: expected,
          risk: risk,
          score: score,
        };
      }).filter(function (x) {
        var st = stats[x.label];
        return st.count > 0 && st.count < rows.length;
      }).sort(function (a, b) {
        if (b.score !== a.score) return b.score - a.score;
        return a.label.localeCompare(b.label);
      }).slice(0, 5);
    }
    var contributorRows = likelyContributors();
    var compareVariantSeed = [];
    var compareVariantSeen = {};
    function pushCompareVariantSeed(raw) {
      var row = normalizeVariantCandidate(raw, first ? first.targetProperty : "");
      if (!row) return;
      var key = String(row.materialId || row.label).toLowerCase();
      if (compareVariantSeen[key]) return;
      compareVariantSeen[key] = true;
      compareVariantSeed.push(row);
    }
    ranked.forEach(function (r) {
      (metas[r.code].contexts || []).forEach(function (ctx) {
        pushCompareVariantSeed({
          materialId: ctx.materialId,
          materialLabel: ctx.materialLabel,
          role: ctx.role,
          expected: ctx.expected,
          risk: ctx.risk,
          difficulty: ctx.difficulty,
          rangeText: ctx.rangeText,
          alternatives: ctx.alternatives,
          recommendationTier: ctx.recommendationTier || "silver",
          recommendationTierLabel: ctx.recommendationTierLabel,
          evidenceSuccess: ctx.evidenceSuccess || 0,
        });
      });
    });
    contributorRows.forEach(function (x) {
      var m = materialFromLabel(x.label);
      var evidence = m ? materialEvidenceSummary(m.materialId) : { success: 0, usage: 0 };
      pushCompareVariantSeed({
        material: m,
        materialId: m ? m.materialId : "",
        materialLabel: x.label,
        role: m ? materialRoleText(m) : "성능 차이 기여 후보",
        expected: x.expected,
        risk: x.risk,
        difficulty: m ? materialExperimentDifficulty(m, x.risk, "중립", m ? materialFormulationRangeText(m) : "") : "보통",
        rangeText: m ? materialFormulationRangeText(m) : "-",
        alternatives: m ? alternativeMaterials(m.materialId, 2) : [],
        recommendationTier: "silver",
        evidenceSuccess: evidence.success || 0,
        evidenceUsage: evidence.usage || 0,
      });
    });
    var compareVariants = buildExperimentVariants({
      sourceLabel: "Compare",
      targetProperty: first ? first.targetProperty : "핵심 물성",
      goalLabel: first ? first.targetProperty : "",
      targetProduct: first ? first.targetProduct : "",
      candidates: compareVariantSeed,
      baseCode: first ? first.code : "",
    });
    if (compareVariants[0] && !compareVariants[0].baseCode && first) compareVariants[0].baseCode = first.code;
    if (compareVariants[1] && !compareVariants[1].baseCode && alternative) compareVariants[1].baseCode = alternative.code;
    if (compareVariants[2] && !compareVariants[2].baseCode && caution) compareVariants[2].baseCode = caution.code;
    var compareVariantHtml = variantCardsHtml(compareVariants, "data-compare-variant");
    var comparePicks = primaryPickFromRows({
      rows: ranked,
      variants: compareVariants,
      shortlistCtx: shortlistCtx || null,
      shortlistMetaByCode: {},
      goalLabel: first ? (first.targetProperty || "핵심 물성") : "핵심 물성",
      sourceLabel: "compare-primary-pick",
      selectedMaterialId: shortlistCtx ? shortlistCtx.materialId : "",
      selectedMaterialLabel: shortlistCtx ? shortlistCtx.materialLabel : "",
      relatedCount: shortlistCtx ? Number(shortlistCtx.relatedCount || 0) : 0,
      successCount: shortlistCtx ? Number(shortlistCtx.successCount || 0) : 0,
      sparseHint: shortlistCtx ? String(shortlistCtx.sparseHint || "") : "",
    });
    var comparePrimaryHtml = comparePicks && comparePicks.primary
      ? (primaryPickCardHtml(comparePicks.primary, "is-primary", 'data-compare-primary-start="primary"')
        + (comparePicks.alternative
          ? ('<details class="card-more"><summary>대안 1개 보기</summary>' + primaryPickCardHtml(comparePicks.alternative, "is-alt", 'data-compare-primary-start="alternative"') + "</details>")
          : ""))
      : "<div class='empty-row'>먼저 실험할 1안을 생성하지 못했습니다.</div>";
    function prioritizedChanges() {
      var out = [];
      var firstSet = {};
      (metas[first.code].additives || []).forEach(function (x) { firstSet[x] = true; });
      var altDiff = diffAdditives(first, alternative);
      if (altDiff.length) {
        out.push("1순위: 대안 후보 차이 물질(" + altDiff.join(", ") + ") 중 1개만 소량 치환해 비교 실험하세요.");
      }
      if (contributorRows.length) {
        var top = contributorRows[0];
        if (firstSet[top.label]) out.push("2순위: '" + top.label + "' 농도를 소폭 낮추거나 분산 조건을 조정해 민감도 확인.");
        else out.push("2순위: '" + top.label + "'를 보조 첨가해 성능 차이 기여도를 검증.");
      }
      if (contributorRows.length > 1) {
        var next = contributorRows[1];
        out.push("3순위: '" + next.label + "'를 후속 변수로 배치해 재현성/리스크 변화를 비교.");
      }
      if (caution && metas[caution.code].risk) {
        out.push("주의: " + caution.code + " 계열 리스크가 있어 보수 배합(저함량/단계 증량)으로 시작.");
      }
      if (metas[first.code].log && metas[first.code].log.evaluation === "실패") {
        out.push("운영: 1순위 후보 실패 이력이 있어 대안 후보를 병행해 손실 리스크를 줄이세요.");
      }
      if (!out.length) {
        out.push("1순위: 1순위 후보와 대안 후보의 핵심 추가 배합물질 차이 1개만 조정하세요.");
        out.push("2순위: 실험 후 성공/보완/실패 원인을 로그에 기록하고 다음 변수 1개를 갱신하세요.");
      }
      return out;
    }
    var improve = prioritizedChanges();
    function card(r) {
      var m = metas[r.code];
      var topRankText = m.top.rank ? (m.top.rank + "위") : "-";
      var whyText = m.top.line1 || "비교 화면 점수(재현성/리스크/정보충실도) 기반 후보";
      var whyText2 = m.top.line2 || "상세에서 근거를 확인하세요.";
      var additives = m.additives.length ? m.additives : ["추가 물질 정보 없음"];
      var keyIngs = m.keyIngredients.length ? m.keyIngredients : ["핵심 원료 정보 없음"];
      var repro = r.tier === "A" ? "재현 가능" : "재현 전 검토 필요";
      var shortlistLine = m.shortlistLine || "Gold 기여도/물성 적합도/재현성/성공 근거는 상세 검토 필요";
      return '<article class="compare-decision-card"><div class="recipe-head"><div class="recipe-code">' + esc(r.code) + '</div>' + evaluationBadge(m.log) + '</div><h3 class="recipe-title compact-title">' + esc(r.title) + '</h3><div class="meta-grid compact-meta"><div><strong>목표제품</strong><span>' + esc(r.targetProduct || "-") + '</span></div><div><strong>목표물성</strong><span>' + esc(r.targetProperty || "-") + '</span></div></div><p class="property-summary"><strong>핵심 원료:</strong> ' + esc(keyIngs.slice(0, 5).join(", ")) + '</p><p class="property-summary"><strong>핵심 추가 배합물질:</strong> ' + esc(additives.slice(0, 3).join(", ")) + '</p><p class="property-summary"><strong>핵심 비교 근거:</strong> ' + esc(shortlistLine) + '</p><p class="property-summary"><strong>1순위 대비 차이:</strong> ' + esc(additiveDiffText(r)) + '</p><p class="property-summary"><strong>유입 컨텍스트:</strong> ' + esc(compareContextSummary(m.contexts)) + '</p><p class="property-summary"><strong>A/B 상태:</strong> ' + esc(qualityLabel(r)) + ' | <strong>재현 가능 여부:</strong> ' + esc(repro) + '</p><p class="property-summary"><strong>추천 순위:</strong> ' + esc(topRankText) + '</p><p class="recommend-reason reason-two-line"><strong>추천 이유:</strong> ' + esc(whyText) + '</p><p class="recommend-reason reason-two-line">' + esc(whyText2) + '</p><details class="card-more"><summary>더보기</summary>' + compareContextDetails(m.contexts) + "<span class='additive-card-meta'>주요 리스크: " + esc(r.risks || "리스크 정보 없음") + "</span></details><div class='card-actions compact-actions'><a class='ghost-btn start-link' data-compare-start='" + esc(r.code) + "' href='./experiment-log.html?code=" + encodeURIComponent(r.code) + "'>이 레시피로 실험 착수</a><button class='ghost-btn' data-compare-fav='" + esc(r.code) + "'>즐겨찾기</button><a class='ghost-btn' href='./detail.html?code=" + encodeURIComponent(r.code) + "'>상세 보기</a><button class='ghost-btn' data-compare-remove='" + esc(r.code) + "'>비교 제외</button></div></article>";
    }
    function pickCard(label, r, tone) {
      if (!r) return "";
      var m = metas[r.code];
      var reason = m.top.line1 || "재현성/리스크/정보충실도 기반 후보";
      var extra = m.top.line2 || "";
      var diff = r === alternative ? diffAdditives(first, alternative) : [];
      var diffText = diff.length ? ("물질 차이: " + diff.join(", ")) : "물질 차이는 상세 비교에서 확인";
      return '<article class="pick-card ' + esc(tone) + '"><h3>' + esc(label) + '</h3><p><strong>' + esc(r.code) + " | " + esc(r.title) + '</strong></p><p>' + esc(reason) + '</p><p>' + esc(extra || diffText) + '</p></article>';
    }
    var diffItems = ranked.map(function (r) {
      return "<li><strong>" + esc(r.code) + ":</strong> " + esc(additiveDiffText(r)) + "</li>";
    }).join("");
    var matrixRows = buildCompareMatrix(ranked);
    var matrixHtml = compareMatrixTableHtml(matrixRows);
    var contributorHtml = contributorRows.length
      ? contributorRows.map(function (x) {
        return "<article class='list-link'><strong>" + esc(x.label) + "</strong><span>등장 후보: " + esc(x.appearsIn) + "</span><span class='additive-card-meta'>예상 변화: " + esc(x.expected) + "</span><details class='card-more'><summary>더보기</summary><span class='additive-card-meta'>리스크: " + esc(x.risk) + "</span></details></article>";
      }).join("")
      : "<div class='empty-row'>성능 차이 기여 후보를 계산하기 위한 추가 정보가 부족합니다.</div>";
    rt.innerHTML = '<section class="compare-shell"><h1>배합 선택과 다음 개선 결정</h1><p class="compare-caption">비교 후 바로 실험 우선순위를 정하고, 다음 개선 포인트를 확인할 수 있습니다.</p><section class="compare-improve-box"><h2 class="panel-title">먼저 실험할 1안</h2><p class="inline-note">추천 레시피와 후보안을 하나의 실험 결정 흐름으로 연결했습니다.</p>' + comparePrimaryHtml + '</section><section class="compare-pick-box"><h2 class="panel-title">최종 선택 보조 박스</h2><div class="compare-pick-grid">' + pickCard("추천 시작안", first, "pick-primary") + pickCard("대안", alternative, "pick-alt") + pickCard("주의 후보", caution, "pick-caution") + '</div></section><section class="compare-improve-box"><h2 class="panel-title">Recipe Compare</h2><div id="compareMatrix">' + matrixHtml + '</div><div class="card-actions compact-actions"><button id="exportExperiment" class="secondary-btn" type="button">Export Experiment Plan</button></div></section><section class="compare-improve-box compare-additive-diff-box"><h2 class="panel-title">후보별 핵심 추가 배합물질 차이</h2><ul class="plain-list">' + diffItems + '</ul><h2 class="panel-title">성능 차이 기여 가능성이 높은 추가 물질</h2><div class="link-list">' + contributorHtml + '</div></section><section class="compare-card-grid">' + ranked.map(card).join("") + '</section><section class="compare-improve-box"><h2 class="panel-title">다음 실험안 생성 (보수/균형/공격)</h2>' + compareVariantHtml + '</section><section class="compare-improve-box"><h2 class="panel-title">다음 개선 제안 (우선순위)</h2><ul class="plain-list">' + improve.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + '</ul></section></section>';
    rt.querySelectorAll("[data-compare-remove]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var code = btn.getAttribute("data-compare-remove");
        var next = cmpG().filter(function (x) { return x !== code; });
        cmpS(next);
        compare();
      });
    });
    rt.querySelectorAll("[data-compare-fav]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var code = btn.getAttribute("data-compare-fav");
        var on = favT(code);
        btn.textContent = on ? "즐겨찾기 해제" : "즐겨찾기";
      });
    });
    var exportBtn = rt.querySelector("#exportExperiment");
    if (exportBtn) {
      exportBtn.addEventListener("click", function () {
        var payload = {
          ts: Date.now(),
          recipes: ranked.map(function (x) {
            return {
              code: x.code,
              title: x.title,
              targetProperty: x.targetProperty || "",
              targetProduct: x.targetProduct || "",
            };
          }),
          matrix: matrixRows.slice(),
          primaryCode: first ? first.code : "",
        };
        jset(K.compareExport, payload);
        if (first && first.code) {
          saveLaunchContext({
            from: "compare-export",
            code: first.code,
            title: first.title || "",
            rank: 1,
            line1: "비교 매트릭스 기준 우선 후보",
            line2: "Export Experiment Plan으로 전달됨",
            keyIngredients: first.keyIngredientsRaw || first.ingredientsRaw || "",
            coreAdditives: metas[first.code] ? (metas[first.code].additives || []) : [],
          });
          location.href = "./experiment-log.html?code=" + encodeURIComponent(first.code);
          return;
        }
        alert("실험으로 내보낼 기준 레시피가 없습니다.");
      });
    }
    bindPrimaryPickStart(rt, "data-compare-primary-start", comparePicks, "compare-primary-pick");
    rt.querySelectorAll("[data-compare-start]").forEach(function (a) {
      a.addEventListener("click", function () {
        var code = a.getAttribute("data-compare-start") || "";
        var row = by(code);
        var m = metas[code] || { top: { rank: 0, line1: "", line2: "" }, additives: [] };
        saveLaunchContext({
          from: "compare",
          code: code,
          title: row ? row.title : "",
          rank: m.top.rank || 0,
          line1: m.top.line1 || "",
          line2: m.top.line2 || "",
          keyIngredients: row ? (row.keyIngredientsRaw || row.ingredientsRaw || "") : "",
          coreAdditives: m.additives || [],
        });
      });
    });
    rt.querySelectorAll("[data-compare-variant]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var idx = Number(btn.getAttribute("data-compare-variant"));
        if (!(idx >= 0)) return;
        var variant = compareVariants[idx];
        if (!variant) return;
        var code = norm(variant.baseCode || (first ? first.code : ""));
        var payload = variantPrefillPayload(variant, code, { sourceLabel: "Compare" });
        if (!payload) return;
        jset(K.expPrefill, payload);
        var nextUrl = "./experiment-log.html";
        if (payload.code) nextUrl += "?code=" + encodeURIComponent(payload.code);
        location.href = nextUrl;
      });
    });
  }

  function exp() {
    var rt = document.querySelector("[data-experiment-root]");
    if (!rt) return;
    var c = new URLSearchParams(location.search).get("code") || "";
    var prefill = jget(K.expPrefill, null);
    if (!c && prefill && prefill.code) c = prefill.code;
    var init = by(c) || A[0] || R[0];
    if (!init) return;
    rt.innerHTML = '<section class="experiment-shell"><h1>실험기록</h1><div class="experiment-layout"><form class="experiment-form panel" data-form><div class="field"><label>레시피</label><select name="recipeCode"></select></div><div class="field"><label>실험일자</label><input type="date" name="experimentDate"></div><div class="field"><label>실제 배합</label><textarea name="actualFormulation" rows="5"></textarea></div><div class="field"><label>후보안 변경 포인트</label><textarea name="variantChangePoint" rows="3" placeholder="증가/감소/치환 방향을 간단히 기록"></textarea></div><div class="field"><label>공정 메모</label><textarea name="processMemo" rows="3"></textarea></div><div class="field"><label>결과</label><select name="evaluation"><option>성공</option><option>보완</option><option>실패</option></select></div><div class="field"><label>관찰 포인트</label><textarea name="observationMemo" rows="4" placeholder="1차 테스트에서 관찰할 핵심 포인트"></textarea></div><button class="primary-btn" type="submit">저장</button></form><aside class="panel"><h2 class="subtle-title">실험 착수 대상 요약</h2><div class="exp-prefill-grid" data-exp-prefill style="display:none;"></div><div class="detail-block" data-exp-context></div><h2 class="subtle-title">최근 실험기록</h2><div class="log-list" data-history></div></aside></div></section>';
    var f = rt.querySelector("[data-form]");
    var sel = f.querySelector("[name='recipeCode']");
    A.concat(B).forEach(function (r) {
      var o = document.createElement("option");
      o.value = r.code;
      o.textContent = r.code + " - " + r.title;
      sel.appendChild(o);
    });
    sel.value = init.code;
    var formField = f.querySelector("[name='actualFormulation']");
    var changeField = f.querySelector("[name='variantChangePoint']");
    var processField = f.querySelector("[name='processMemo']");
    var observationField = f.querySelector("[name='observationMemo']");
    formField.value = cleanFormulationDisplay(init.formulation1kg || "");
    f.querySelector("[name='experimentDate']").value = new Date().toISOString().slice(0, 10);
    if (prefill) {
      var prefillBox = rt.querySelector("[data-exp-prefill]");
      var variantName = tidyDisplayText(prefill.variantName || "", "");
      var variantReason = compactList(prefill.variantReasonLines || [], 2);
      var variantCore = compactList(prefill.variantCoreAdditives || [], 2);
      var variantDirections = compactList(prefill.variantDirections || [], 2);
      var directionLabel = tidyDisplayText(prefill.variantDirectionLabel || variantDirections.join(" / "), "-");
      var startLine = tidyDisplayText(prefill.variantStartLine || "", "");
      var testPoint = tidyDisplayText(prefill.variantTestPoint || prefill.reviewPoint || "", "소량 사전 테스트");
      var summaryName = variantName || tidyDisplayText(prefill.materialLabel || "", "후보안 정보 없음");
      var summaryTarget = tidyDisplayText(prefill.variantTargetProperty || prefill.goalLabel || "", "핵심 물성");
      var expectedBenefit = tidyDisplayText(prefill.variantExpectedBenefit || prefill.expected || "", "기대 변화 확인 필요");
      var expectedRisk = tidyDisplayText(prefill.variantExpectedRisk || prefill.risk || "", "리스크 확인 필요");
      var observationPoints = uniqueShortLines((prefill.primaryObservationPoints || []).concat([testPoint]), 3);
      var stopSignals = uniqueShortLines((prefill.primaryStopSignals || []).concat([expectedRisk]), 3);
      var additiveText = tidyDisplayText(variantCore.join(", ") || prefill.materialLabel || "", "-");
      var roleText = tidyDisplayText(prefill.role || "", "역할 정보 확인");
      var expectedText = tidyDisplayText(prefill.expected || "", expectedBenefit);
      var riskText = tidyDisplayText(prefill.risk || "", expectedRisk);
      var altRows = Array.isArray(prefill.alternatives) ? prefill.alternatives : csv(prefill.alternatives || "");
      var altText = tidyDisplayText(compactList(altRows, 2).join(", "), "대체 후보 확인");
      var changeText = variantDirections.join(" / ");
      if (!changeText) {
        var rangeText = tidyRangeText(prefill.rangeText || "");
        if (rangeText !== "-") changeText = "권장 범위 참고: " + rangeText;
      }
      changeText = tidyDisplayText(changeText, "변경 포인트 확인");
      if (prefillBox) {
        prefillBox.style.display = "grid";
        prefillBox.innerHTML =
          "<article class='exp-brief-block'><h3>후보안 요약</h3><p><strong>" + esc(summaryName) + "</strong></p><p>목표 물성: " + esc(summaryTarget) + "</p><p>추가 배합물질: " + esc(additiveText) + "</p><p>역할: " + esc(roleText) + "</p><p>실험 시작 난이도: " + esc(prefill.variantDifficulty || prefill.difficulty || "보통") + "</p></article>"
          + "<article class='exp-brief-block'><h3>변경 포인트</h3><p>방향: " + esc(directionLabel) + "</p><p>" + esc(changeText) + "</p><p>1차 테스트 권장 포인트: " + esc(testPoint) + "</p>" + (startLine ? ("<p>실험 시작 문장: " + esc(startLine) + "</p>") : "") + "</article>"
          + "<article class='exp-brief-block'><h3>예상 장점</h3><p>예상 변화: " + esc(expectedText) + "</p><p>" + esc(expectedBenefit) + "</p><p>관찰 포인트: " + esc(observationPoints.join(" / ") || "-") + "</p>" + (variantReason.length ? ("<p>근거: " + esc(variantReason.join(" / ")) + "</p>") : "") + "</article>"
          + "<article class='exp-brief-block'><h3>예상 리스크</h3><p>리스크: " + esc(riskText) + "</p><p>" + esc(expectedRisk) + "</p><p>중단 신호: " + esc(stopSignals.join(" / ") || "-") + "</p><p>대체 물질: " + esc(altText) + "</p>" + (prefill.avoidWhen ? ("<p>주의: " + esc(tidyDisplayText(prefill.avoidWhen, "-")) + "</p>") : "") + "</article>";
      }
      if (!changeField.value.trim()) {
        changeField.value = changeText;
      }
      if (!processField.value.trim()) {
        var pLines = [];
        if (startLine) pLines.push("[실험 시작] " + startLine);
        pLines.push("방향: " + directionLabel);
        pLines.push("핵심 추가 배합물질: " + additiveText);
        pLines.push("권장 포인트: " + testPoint);
        if (stopSignals.length) pLines.push("중단 신호: " + stopSignals.join(" / "));
        processField.value = pLines.join("\n");
      }
      if (!observationField.value.trim()) {
        var obsRows = [];
        obsRows.push("관찰 포인트:");
        observationPoints.forEach(function (x) { obsRows.push("- " + x); });
        if (stopSignals.length) {
          obsRows.push("중단 신호:");
          stopSignals.forEach(function (x) { obsRows.push("- " + x); });
        }
        observationField.value = obsRows.join("\n");
      }
    }
    function updateContext(syncFormulation) {
      var cur = by(sel.value) || init;
      var plan = additiveAdjustmentPlan(cur);
      var repro = cur.tier === "A" ? "재현 가능" : "재현 전 검토 필요";
      var launch = launchContextForCode(cur.code);
      var topReason = recommendationReasonFor(cur.code);
      var activeVariant = prefill && prefill.variantName && (!prefill.code || prefill.code === cur.code) ? prefill : null;
      var reason1 = (launch && launch.line1) || topReason.line1 || "추천 이유 요약 정보 없음";
      var reason2 = (launch && launch.line2) || topReason.line2 || "";
      var launchObs = uniqueShortLines(launch && Array.isArray(launch.observationPoints) ? launch.observationPoints : [], 3);
      var launchStop = uniqueShortLines(launch && Array.isArray(launch.stopSignals) ? launch.stopSignals : [], 3);
      var variantObs = uniqueShortLines(activeVariant && Array.isArray(activeVariant.primaryObservationPoints) ? activeVariant.primaryObservationPoints : [], 3);
      var variantStop = uniqueShortLines(activeVariant && Array.isArray(activeVariant.primaryStopSignals) ? activeVariant.primaryStopSignals : [], 3);
      var obsLine = variantObs.length ? variantObs.join(" / ") : (launchObs.length ? launchObs.join(" / ") : "-");
      var stopLine = variantStop.length ? variantStop.join(" / ") : (launchStop.length ? launchStop.join(" / ") : "-");
      var additiveList = (launch && Array.isArray(launch.coreAdditives) && launch.coreAdditives.length)
        ? launch.coreAdditives.slice(0, 3)
        : previewAdditives(cur, null, 3);
      var summary = '<p><strong>레시피 코드:</strong> ' + esc(cur.code) + '</p>'
        + '<p><strong>제목:</strong> ' + esc(cur.title) + '</p>'
        + '<p><strong>목표제품:</strong> ' + esc(cur.targetProduct || "-") + '</p>'
        + '<p><strong>목표물성:</strong> ' + esc(cur.targetProperty || "-") + '</p>'
        + '<p><strong>핵심 원료:</strong> ' + esc(cur.keyIngredientsRaw || cur.ingredientsRaw || "-") + '</p>'
        + '<p><strong>핵심 추가 배합물질:</strong> ' + esc(additiveList.length ? additiveList.join(", ") : "-") + '</p>'
        + '<p><strong>추천 이유 요약:</strong> ' + esc(reason1) + (reason2 ? "<br>" + esc(reason2) : "") + '</p>'
        + '<p><strong>A/B 상태:</strong> ' + esc(qualityLabel(cur)) + '</p>'
        + '<p><strong>재현 가능 여부:</strong> ' + esc(repro) + "</p>"
        + (activeVariant ? ('<p><strong>선택 후보안:</strong> ' + esc(activeVariant.variantName || "-") + "</p>") : "")
        + (activeVariant ? ('<p><strong>변경 방향:</strong> ' + esc(activeVariant.variantDirectionLabel || "-") + "</p>") : "")
        + (activeVariant ? ('<p><strong>후보안 핵심 물질:</strong> ' + esc((activeVariant.variantCoreAdditives || []).slice(0, 2).join(", ") || "-") + "</p>") : "")
        + (activeVariant ? ('<p><strong>1차 테스트 포인트:</strong> ' + esc(activeVariant.variantTestPoint || "-") + "</p>") : "")
        + '<p><strong>관찰 포인트:</strong> ' + esc(obsLine) + "</p>"
        + '<p><strong>중단 신호:</strong> ' + esc(stopLine) + "</p>"
        + '<p><strong>핵심 추가 물질:</strong> ' + esc((plan.core || []).map(function (x) { return x.label; }).join(", ") || "-") + '</p>'
        + '<p><strong>늘려볼 후보:</strong> ' + esc((plan.increase || []).map(function (x) { return x.label; }).join(", ") || "-") + '</p>'
        + '<p><strong>줄여볼 후보:</strong> ' + esc((plan.decrease || []).map(function (x) { return x.label; }).join(", ") || "-") + '</p>'
        + '<p><strong>보수 시작 후보:</strong> ' + esc((plan.cautious || []).map(function (x) { return x.label; }).join(", ") || "-") + "</p>";
      rt.querySelector("[data-exp-context]").innerHTML = summary;
      if (syncFormulation) {
        formField.value = cleanFormulationDisplay(cur.formulation1kg || "");
        if (!changeField.value.trim()) {
          var variantChange = activeVariant && Array.isArray(activeVariant.variantDirections)
            ? activeVariant.variantDirections.join(" / ")
            : "";
          var fallbackChange = variantChange || ((plan.core || []).slice(0, 2).map(function (x) { return x.label; }).join(", "));
          changeField.value = tidyDisplayText(fallbackChange, "변경 포인트 확인");
        }
      }
    }
    updateContext(true);
    sel.addEventListener("change", function () {
      updateContext(true);
    });
    function rh() {
      var box = rt.querySelector("[data-history]");
      var l = logG();
      box.innerHTML = l.length ? l.slice(0, 8).map(function (x) {
        return '<article class="log-card"><div class="log-head"><strong>' + esc(x.recipeCode) + '</strong><span>' + esc(x.experimentDate) + '</span></div><p><strong>실제 배합:</strong> ' + esc(x.actualFormulation || "-") + '</p><p><strong>변경 포인트:</strong> ' + esc(x.variantChangePoint || "-") + '</p><p><strong>관찰 포인트:</strong> ' + esc(x.observationMemo || "-") + "</p></article>";
      }).join("") : '<div class="empty-row">저장된 기록이 없습니다.</div>';
    }
    rh();
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var row = {
        id: Date.now(),
        recipeCode: sel.value,
        experimentDate: f.querySelector("[name='experimentDate']").value,
        actualFormulation: f.querySelector("[name='actualFormulation']").value.trim(),
        variantChangePoint: f.querySelector("[name='variantChangePoint']").value.trim(),
        processMemo: processField.value.trim(),
        evaluation: f.querySelector("[name='evaluation']").value,
        observationMemo: observationField.value.trim(),
      };
      var logs = logG();
      logs.unshift(row);
      logS(logs);
      recS(row.recipeCode);
      localStorage.removeItem(K.expPrefill);
      rh();
      alert("실험기록을 저장했습니다.");
    });
  }

  function expSessionPage() {
    var rt = document.querySelector("[data-experiment-root]");
    if (!rt) return;
    var p = new URLSearchParams(location.search);
    var requestedSessionId = norm(p.get("sessionId"));
    var c = norm(p.get("code"));
    var prefill = jget(K.expPrefill, null);
    if (!c && prefill && prefill.code) c = norm(prefill.code);
    var init = by(c) || A[0] || R[0];
    if (!init) return;
    var session = requestedSessionId ? expSessionById(requestedSessionId) : null;
    if (!session) {
      session = expSessionFromContext({
        prefill: prefill,
        launch: launchContextForCode(c || init.code),
        recipe: init,
        baseRecipeCode: c || init.code,
      });
      if (requestedSessionId) session.sessionId = requestedSessionId;
    }
    rt.innerHTML = [
      '<section class="experiment-shell">',
      "<h1>실험 세션 실행/저장/재개</h1>",
      '<p class="inline-note">세션 상태를 관리하며 임시저장/재개/복제를 수행합니다.</p>',
      '<div class="warning-box exp-session-banner" data-exp-banner style="display:none;"></div>',
      '<div class="experiment-layout">',
      '<form class="experiment-form panel" data-form>',
      '<section class="exp-session-section"><h2>1) 실험 기본 정보</h2>',
      '<div class="field"><label>실험명</label><input name="sessionTitle" type="text" placeholder="예: 내수성 1차 보수안"></div>',
      '<div class="field"><label>세션 상태</label><select name="sessionStatus"></select></div>',
      '<div class="field"><label>기준 레시피</label><select name="recipeCode"></select></div>',
      '<div class="field"><label>실험일자</label><input type="date" name="experimentDate"></div>',
      '<div class="field"><label>목표 물성</label><input name="goalLabelDisplay" type="text" readonly></div>',
      '<div class="field"><label>핵심 추가 배합물질</label><input name="coreAdditivesDisplay" type="text" readonly></div>',
      "</section>",
      '<section class="exp-session-section"><h2>재현 패키지</h2><div data-exp-repro></div></section>',
      '<section class="exp-session-section"><h2>2) 실제 배합</h2>',
      '<div class="field"><label>실제 배합</label><textarea name="actualFormulation" rows="5" placeholder="기준 레시피 대비 실제 사용 배합을 기록"></textarea></div>',
      "</section>",
      '<section class="exp-session-section"><h2>3) 후보안 변경 포인트</h2>',
      '<div class="field"><label>변경 포인트</label><textarea name="variantChangePoint" rows="4" placeholder="증가/감소/치환한 핵심 항목을 짧게 기록"></textarea></div>',
      "</section>",
      '<section class="exp-session-section"><h2>4) 관찰/결과 기록</h2>',
      '<div class="field"><label>공정 메모</label><textarea name="processMemo" rows="3" placeholder="혼합 순서, 점도 변화, 경화 시작 시점 등"></textarea></div>',
      '<div class="field"><label>관찰 포인트</label><textarea name="observationMemo" rows="4" placeholder="점도, 기포, 균열, 표면 변화, 경화 상태 등"></textarea></div>',
      '<div class="field"><label>실제 결과/이상 징후</label><textarea name="resultSignalMemo" rows="3" placeholder="중단/주의 신호를 포함해 기록"></textarea></div>',
      '<div class="field"><label>결과</label><select name="evaluation"><option>성공</option><option selected>보완</option><option>실패</option></select></div>',
      "</section>",
      '<section class="exp-session-section"><h2>5) 다음 액션</h2>',
      '<div class="field"><label>다음 수정안</label><textarea name="nextActionMemo" rows="3" placeholder="다음 배합 수정 또는 재실험 계획"></textarea></div>',
      '<div class="field"><label>재실험 여부</label><select name="reExperimentFlag"><option value="">선택</option><option value="yes">재실험</option><option value="no">중단</option></select></div>',
      '<div class="field"><label>보류 사유</label><textarea name="holdReasonMemo" rows="2" placeholder="보류 상태라면 사유를 기록"></textarea></div>',
      "</section>",
      '<div class="session-action-grid">',
      '<button class="secondary-btn" type="button" data-session-save-draft>임시저장</button>',
      '<button class="primary-btn" type="button" data-session-save-home>저장 후 홈으로</button>',
      '<button class="ghost-btn" type="button" data-session-open-recent>최근 세션 불러오기</button>',
      '<button class="ghost-btn" type="button" data-session-clone>새 실험으로 복제</button>',
      "</div>",
      '<section class="exp-session-section exp-session-list-section">',
      "<h2>Experiment Session List</h2>",
      "<p class='inline-note'>Repro Pack 기반으로 생성된 세션을 포함해 결과를 기록합니다.</p>",
      '<div class="table-wrap"><table class="exp-session-table"><thead><tr><th>Session ID</th><th>Recipe Code</th><th>Goal</th><th>Status</th><th>Created</th><th>Action</th></tr></thead><tbody data-exp-session-table></tbody></table></div>',
      "</section>",
      "</form>",
      '<aside class="panel">',
      '<h2 class="subtle-title">실행 정보 요약</h2>',
      '<div class="exp-prefill-grid" data-exp-prefill style="display:none;"></div>',
      '<div class="detail-block" data-exp-context></div>',
      '<details class="material-expand-block" data-session-recent-wrap><summary>최근 세션 불러오기</summary><div class="link-list" data-session-recent></div></details>',
      '<h2 class="subtle-title">최근 실험기록</h2>',
      '<div class="log-list" data-history></div>',
      '<h2 class="subtle-title">실험 기록</h2>',
      '<div class="experiment-list" data-experiment-list></div>',
      "</aside>",
      "</div>",
      "</section>"
    ].join("");
    var f = rt.querySelector("[data-form]");
    var banner = rt.querySelector("[data-exp-banner]");
    var sel = f.querySelector("[name='recipeCode']");
    var st = f.querySelector("[name='sessionStatus']");
    var titleField = f.querySelector("[name='sessionTitle']");
    var dateField = f.querySelector("[name='experimentDate']");
    var goalField = f.querySelector("[name='goalLabelDisplay']");
    var coreField = f.querySelector("[name='coreAdditivesDisplay']");
    var formulaField = f.querySelector("[name='actualFormulation']");
    var changeField = f.querySelector("[name='variantChangePoint']");
    var processField = f.querySelector("[name='processMemo']");
    var observationField = f.querySelector("[name='observationMemo']");
    var resultField = f.querySelector("[name='resultSignalMemo']");
    var nextActionField = f.querySelector("[name='nextActionMemo']");
    var reExpField = f.querySelector("[name='reExperimentFlag']");
    var holdField = f.querySelector("[name='holdReasonMemo']");
    var evalField = f.querySelector("[name='evaluation']");
    var expListRoot = rt.querySelector("[data-experiment-list]");
    var expReproTarget = f.querySelector("[data-exp-repro]");
    var prefillBox = rt.querySelector("[data-exp-prefill]");
    var recentBox = rt.querySelector("[data-session-recent]");
    var recentWrap = rt.querySelector("[data-session-recent-wrap]");
    var historyBox = rt.querySelector("[data-history]");
    var sessionTable = f.querySelector("[data-exp-session-table]");
    expStatusDefs().forEach(function (x) {
      var o = document.createElement("option");
      o.value = x.key;
      o.textContent = x.label;
      st.appendChild(o);
    });
    var seenCode = {};
    A.concat(B).forEach(function (r) {
      if (!r || !r.code || seenCode[r.code]) return;
      seenCode[r.code] = true;
      var o = document.createElement("option");
      o.value = r.code;
      o.textContent = r.code + " - " + r.title;
      sel.appendChild(o);
    });
    function showBanner(kind, text) {
      if (!banner) return;
      banner.style.display = "block";
      banner.classList.remove("is-error", "is-success");
      banner.classList.add(kind === "error" ? "is-error" : "is-success");
      banner.innerHTML = "<strong>" + esc(kind === "error" ? "오류" : "안내") + "</strong><p>" + esc(text) + "</p>";
    }
    function curRecipe() { return by(sel.value) || by(session.baseRecipeCode) || init; }
    function goalLabelFor(s0, r0) {
      var gd = materialGoalDefByKey(s0.goalKey || "");
      if (s0.goalLabel) return s0.goalLabel;
      if (gd) return gd.label;
      return r0.targetProperty || "-";
    }
    function dateFromTs(ts) {
      var n = Number(ts || Date.now());
      if (!Number.isFinite(n)) n = Date.now();
      return new Date(n).toISOString().slice(0, 10);
    }
    function legacyContext(s0, r0) {
      var launch = launchContextForCode(r0.code);
      var source = prefill && (!prefill.code || prefill.code === r0.code) ? prefill : null;
      var material = s0.materialId ? MM[s0.materialId] : null;
      if (!material && launch && launch.selectedMaterialId) material = MM[launch.selectedMaterialId] || null;
      var goalLabel = goalLabelFor(s0, r0);
      var goalDef = materialGoalDefByKey(s0.goalKey || "");
      var coreAdditives = uniqueShortLines(
        (source && source.variantCoreAdditives)
        || (s0.coreAdditives && s0.coreAdditives.length ? s0.coreAdditives : [])
        || (launch && launch.coreAdditives)
        || previewAdditives(r0, null, 3),
        3
      );
      var roleText = source
        ? tidyDisplayText(source.role || "", "역할 정보 확인")
        : (material ? tidyDisplayText(materialRoleText(material), "역할 정보 확인") : "역할 정보 확인");
      var expectedText = source
        ? tidyDisplayText(source.expected || source.variantExpectedBenefit || "", "예상 변화 확인")
        : tidyDisplayText(materialExpectedChangeText(material, goalDef), "예상 변화 확인");
      var riskText = source
        ? tidyDisplayText(source.risk || source.variantExpectedRisk || "", "리스크 확인 필요")
        : tidyDisplayText(materialRiskText(material), "리스크 확인 필요");
      var altRows = [];
      if (source && source.alternatives) {
        altRows = Array.isArray(source.alternatives) ? source.alternatives : csv(source.alternatives || "");
      } else if (material) {
        altRows = alternativeMaterials(material.materialId, 2).map(function (m0) { return materialDisplayLabel(m0); });
      }
      var alternatives = tidyDisplayText(compactList(altRows, 2).join(", "), "대체 후보 확인");
      var testPoint = source
        ? tidyDisplayText(source.variantTestPoint || source.reviewPoint || "", "소량 사전 테스트")
        : tidyDisplayText(materialReviewPointText(material), "소량 사전 테스트");
      var startLine = source ? tidyDisplayText(source.variantStartLine || "", "") : "";
      var directionLabel = source
        ? tidyDisplayText(source.variantDirectionLabel || "", "")
        : tidyDisplayText((s0.changePointsText || "").split(/\n/)[0], "증가/감소/치환 검토");
      var difficulty = source
        ? tidyDisplayText(source.variantDifficulty || source.difficulty || "", "")
        : "";
      if (!difficulty && material) {
        difficulty = materialExperimentDifficulty(material, riskText, "보통", materialFormulationRangeText(material));
      }
      if (!difficulty) difficulty = "보통";
      var watchPoints = uniqueShortLines(
        (source && source.primaryObservationPoints)
        || (s0.watchPoints && s0.watchPoints.length ? s0.watchPoints : [])
        || (launch && launch.observationPoints)
        || primaryPickObservationTemplates(goalLabel),
        3
      );
      var stopSignals = uniqueShortLines(
        (source && source.primaryStopSignals)
        || (s0.stopSignals && s0.stopSignals.length ? s0.stopSignals : [])
        || (launch && launch.stopSignals)
        || primaryPickStopTemplates(goalLabel),
        3
      );
      var changeRows = source && Array.isArray(source.variantDirections)
        ? source.variantDirections
        : (s0.changePointsText || "").split(/\n|[|;]/);
      var changeText = tidyDisplayText(compactList(changeRows, 2).join(" / "), "변경 포인트 확인");
      return {
        goalLabel: goalLabel,
        additiveText: tidyDisplayText(coreAdditives.join(", "), "-"),
        roleText: roleText,
        expectedText: expectedText,
        riskText: riskText,
        alternatives: alternatives,
        testPoint: testPoint,
        startLine: startLine,
        directionLabel: directionLabel,
        difficulty: difficulty,
        watchPoints: watchPoints,
        stopSignals: stopSignals,
        changeText: changeText,
        summaryName: tidyDisplayText(
          (source && (source.variantName || source.primaryPickTitle))
          || s0.primaryPickTitle
          || s0.variantType
          || "",
          "실험 1안"
        ),
      };
    }
    function hydrateSessionDefaults(s0) {
      var r0 = by(s0.baseRecipeCode) || init;
      if (!s0.baseRecipeCode) s0.baseRecipeCode = r0.code;
      if (!s0.goalLabel) s0.goalLabel = goalLabelFor(s0, r0);
      if (!s0.primaryPickTitle) s0.primaryPickTitle = expSessionTitle(s0);
      if (!s0.variantType) s0.variantType = "보수안";
      if (!s0.actualFormulaText) s0.actualFormulaText = cleanFormulationDisplay(r0.formulation1kg || "");
      var ctx = legacyContext(s0, r0);
      if (!s0.coreAdditives.length && ctx.additiveText !== "-") {
        s0.coreAdditives = uniqueShortLines(ctx.additiveText.split(/[|,]/), 3);
      }
      if (!s0.changePointsText) s0.changePointsText = ctx.changeText;
      if (!s0.watchPoints.length) s0.watchPoints = ctx.watchPoints.slice(0, 3);
      if (!s0.stopSignals.length) s0.stopSignals = ctx.stopSignals.slice(0, 3);
      if (!s0.observationText && s0.watchPoints.length) {
        s0.observationText = "관찰 포인트:\n- " + s0.watchPoints.join("\n- ");
        if (s0.stopSignals.length) {
          s0.observationText += "\n중단 신호:\n- " + s0.stopSignals.join("\n- ");
        }
      }
      if (!s0.resultSignalText && s0.stopSignals.length) s0.resultSignalText = "중단 신호:\n- " + s0.stopSignals.join("\n- ");
      if (!s0.processMemoText && ctx.startLine) {
        s0.processMemoText = "[실험 시작] " + ctx.startLine + "\n권장 포인트: " + ctx.testPoint;
      }
      return s0;
    }
    function renderPrefillBlocks() {
      if (!prefillBox) return;
      var r0 = curRecipe();
      var ctx = legacyContext(session, r0);
      prefillBox.style.display = "grid";
      prefillBox.innerHTML =
        "<article class='exp-brief-block'><h3>후보안 요약</h3><p><strong>" + esc(ctx.summaryName) + "</strong></p><p>목표 물성: " + esc(ctx.goalLabel) + "</p><p>핵심 추가 배합물질: " + esc(ctx.additiveText) + "</p><p>실험 시작 난이도: " + esc(ctx.difficulty) + "</p></article>"
        + "<article class='exp-brief-block'><h3>변경 포인트</h3><p>방향: " + esc(ctx.directionLabel) + "</p><p>" + esc(ctx.changeText) + "</p><p>1차 테스트 권장 포인트: " + esc(ctx.testPoint) + "</p>" + (ctx.startLine ? ("<p>실험 시작 문장: " + esc(ctx.startLine) + "</p>") : "") + "</article>"
        + "<article class='exp-brief-block'><h3>예상 장점</h3><p>예상 변화: " + esc(ctx.expectedText) + "</p><p>관찰 포인트: " + esc(ctx.watchPoints.join(" / ") || "-") + "</p><p>역할: " + esc(ctx.roleText) + "</p></article>"
        + "<article class='exp-brief-block'><h3>예상 리스크</h3><p>리스크: " + esc(ctx.riskText) + "</p><p>중단 신호: " + esc(ctx.stopSignals.join(" / ") || "-") + "</p><p>대체 물질: " + esc(ctx.alternatives) + "</p></article>";
    }
    function renderReproPanel() {
      if (!expReproTarget) return;
      var r0 = curRecipe();
      var pack = recipeReproPack(r0);
      session.reproStatus = pack.statusKey || "";
      session.oneKgBatchTable = (pack.rows || []).map(function (x) {
        return { name: x.name || "-", ratioText: x.ratioText || "-", grams: Number(x.grams || 0), note: x.note || "-" };
      });
      session.rawFormulaSummary = (pack.rawSummary || []).slice(0, 8);
      session.processSteps = (pack.processSteps || []).slice(0, 16);
      session.reproWarnings = (pack.warnings || []).slice(0, 12);
      expReproTarget.innerHTML = reproPackBlockHtmlFromPack(pack, { compact: false, context: "experiment-log" });
    }
    function sessionFromForm() {
      var r0 = curRecipe();
      var reproPack = recipeReproPack(r0);
      var s0 = expSessionNormalize({
        sessionId: session.sessionId,
        createdAt: session.createdAt,
        status: st.value || "planned",
        goalKey: session.goalKey || expSessionGoalKeyFromLabel(goalField.value || "", r0),
        goal: goalField.value || goalLabelFor(session, r0),
        goalLabel: goalField.value || goalLabelFor(session, r0),
        materialId: session.materialId || "",
        materialLabel: session.materialLabel || "",
        baseRecipeCode: sel.value || r0.code,
        recipeCode: sel.value || r0.code,
        variantType: session.variantType || "보수안",
        primaryPickTitle: titleField.value.trim() || expSessionTitle(session),
        actualFormulaText: formulaField.value.trim(),
        formula: formulaField.value.trim(),
        changePointsText: changeField.value.trim(),
        processMemoText: processField.value.trim(),
        process: processField.value.trim(),
        curing: session.curing || dataAdminExtractCuring((reproPack.processSteps || []).join(" | ")),
        batch: session.batch || ((reproPack.rows && reproPack.rows.length) ? "1000 g" : detectFormulaBasis(r0).label || "-"),
        observationText: observationField.value.trim(),
        resultSignalText: resultField.value.trim(),
        resultStatus: session.resultStatus || "",
        resultNotes: session.resultNotes || "",
        operator: session.operator || "",
        nextActionText: nextActionField.value.trim(),
        reExperimentFlag: reExpField.value || "",
        holdReasonText: holdField.value.trim(),
        watchPoints: uniqueShortLines((observationField.value || "").split(/\n|[|;]/), 3),
        stopSignals: uniqueShortLines((resultField.value || "").split(/\n|[|;]/), 3),
        coreAdditives: uniqueShortLines((coreField.value || "").split(/[|,]/), 4),
        reproStatus: reproPack.statusKey || "",
        oneKgBatchTable: (reproPack.rows || []).map(function (x) {
          return { name: x.name || "-", ratioText: x.ratioText || "-", grams: Number(x.grams || 0), note: x.note || "-" };
        }),
        rawFormulaSummary: (reproPack.rawSummary || []).slice(0, 8),
        processSteps: (reproPack.processSteps || []).slice(0, 16),
        reproWarnings: (reproPack.warnings || []).slice(0, 12),
        evaluation: evalField.value || "보완",
      });
      var hasProgress = [s0.actualFormulaText, s0.changePointsText, s0.processMemoText, s0.observationText, s0.nextActionText].some(function (x) { return !!x; });
      if (s0.status === "planned" && hasProgress) s0.status = "in_progress";
      return s0;
    }
    function renderSummary() {
      var r0 = curRecipe();
      var ctx = legacyContext(session, r0);
      var plan = additiveAdjustmentPlan(r0);
      goalField.value = ctx.goalLabel;
      coreField.value = ctx.additiveText;
      rt.querySelector("[data-exp-context]").innerHTML =
        '<p><strong>1안 이름:</strong> ' + esc(titleField.value || expSessionTitle(session)) + '</p>'
        + '<p><strong>기준 레시피:</strong> ' + esc(sel.value || r0.code || "-") + '</p>'
        + '<p><strong>관찰 포인트:</strong> ' + esc(uniqueShortLines((observationField.value || "").split(/\n|[|;]/), 3).join(" / ") || ctx.watchPoints.join(" / ") || "-") + '</p>'
        + '<p><strong>중단 신호:</strong> ' + esc(uniqueShortLines((resultField.value || "").split(/\n|[|;]/), 3).join(" / ") || ctx.stopSignals.join(" / ") || "-") + '</p>'
        + '<p><strong>현재 상태:</strong> ' + esc(expStatusLabel(st.value || "planned")) + '</p>'
        + '<hr><p><strong>추가 배합물질:</strong> ' + esc(ctx.additiveText) + '</p>'
        + '<p><strong>역할:</strong> ' + esc(ctx.roleText) + '</p>'
        + '<p><strong>예상 변화:</strong> ' + esc(ctx.expectedText) + '</p>'
        + '<p><strong>예상 리스크:</strong> ' + esc(ctx.riskText) + '</p>'
        + '<p><strong>대체 물질:</strong> ' + esc(ctx.alternatives) + '</p>'
        + '<p><strong>실험 시작 난이도:</strong> ' + esc(ctx.difficulty) + '</p>'
        + '<p><strong>핵심 추가 물질:</strong> ' + esc((plan.core || []).map(function (x) { return x.label; }).join(", ") || "-") + '</p>'
        + '<p><strong>늘려볼 후보:</strong> ' + esc((plan.increase || []).map(function (x) { return x.label; }).join(", ") || "-") + '</p>'
        + '<p><strong>보수 시작 후보:</strong> ' + esc((plan.cautious || []).map(function (x) { return x.label; }).join(", ") || "-") + '</p>';
      renderReproPanel();
      renderPrefillBlocks();
    }
    function renderRecentSessions() {
      if (!recentBox) return;
      var rows = expSessionsG();
      recentBox.innerHTML = rows.length
        ? rows.slice(0, 8).map(function (x) {
          var recipe = by(x.baseRecipeCode);
          var goalLabel = x.goalLabel || ((materialGoalDefByKey(x.goalKey || "") || {}).label || (recipe && recipe.targetProperty) || "-");
          var when = x.updatedAt ? new Date(x.updatedAt).toLocaleString("ko-KR", { hour12: false }) : "-";
          var isCurrent = x.sessionId === session.sessionId;
          return '<article class="list-link"><strong>' + esc(expSessionTitle(x)) + '</strong><span>기준 레시피: ' + esc(x.baseRecipeCode || "-") + " | 목표 물성: " + esc(goalLabel) + '</span><span class="additive-card-meta">상태: ' + esc(expStatusLabel(x.status)) + " | 최근 수정: " + esc(when) + '</span><div class="card-actions compact-actions"><button class="ghost-btn" type="button" data-session-load="' + esc(x.sessionId) + '"' + (isCurrent ? " disabled" : "") + '>' + (isCurrent ? "현재 세션" : "이어하기") + "</button></div></article>";
        }).join("")
        : '<div class="empty-row">저장된 세션이 없습니다.</div>';
    }
    function renderSessionTable() {
      if (!sessionTable) return;
      var rows = expSessionsG();
      sessionTable.innerHTML = rows.length
        ? rows.slice(0, 24).map(function (x) {
          var recipe = by(x.baseRecipeCode || x.recipeCode);
          var goalLabel = x.goal || x.goalLabel || ((materialGoalDefByKey(x.goalKey || "") || {}).label || (recipe && recipe.targetProperty) || "-");
          var created = x.createdAt ? new Date(x.createdAt).toLocaleString("ko-KR", { hour12: false }) : "-";
          var sessionId = x.sessionId || "-";
          var code = x.recipeCode || x.baseRecipeCode || "-";
          var actions = '<div class="admin-actions">'
            + '<button type="button" class="admin-mini-btn" data-session-load="' + esc(sessionId) + '">Open Session</button>'
            + '<button type="button" class="admin-mini-btn" data-exp-record-result="' + esc(sessionId) + '">Record Result</button>'
            + "</div>";
          return "<tr>"
            + "<td><strong>" + esc(sessionId) + "</strong></td>"
            + "<td>" + esc(code) + "</td>"
            + "<td>" + esc(goalLabel) + "</td>"
            + "<td>" + expStatusChip(x.status || "pending") + "</td>"
            + "<td>" + esc(created) + "</td>"
            + "<td>" + actions + "</td>"
            + "</tr>";
        }).join("")
        : "<tr><td colspan='6'>저장된 실험 세션이 없습니다.</td></tr>";
    }
    function renderHistory() {
      if (!historyBox) return;
      var sessions = expSessionsG();
      if (sessions.length) {
        historyBox.innerHTML = sessions.slice(0, 8).map(function (x) {
          return '<article class="log-card"><div class="log-head"><strong>' + esc(x.baseRecipeCode || "-") + "</strong>" + expStatusChip(x.status) + '</div><p><strong>실제 배합:</strong> ' + esc(x.actualFormulaText || "-") + '</p><p><strong>변경 포인트:</strong> ' + esc(tidyDisplayText(x.changePointsText || "", "-")) + '</p><p><strong>관찰 포인트:</strong> ' + esc(tidyDisplayText(x.observationText || "", "-")) + "</p></article>";
        }).join("");
        return;
      }
      var logs = logG();
      historyBox.innerHTML = logs.length ? logs.slice(0, 8).map(function (x) {
        return '<article class="log-card"><div class="log-head"><strong>' + esc(x.recipeCode || "-") + '</strong><span>' + esc(x.experimentDate || "-") + '</span></div><p><strong>실제 배합:</strong> ' + esc(x.actualFormulation || "-") + '</p><p><strong>변경 포인트:</strong> ' + esc(x.variantChangePoint || "-") + '</p><p><strong>관찰 포인트:</strong> ' + esc(x.observationMemo || "-") + "</p></article>";
      }).join("") : '<div class="empty-row">저장된 기록이 없습니다.</div>';
    }
    function updateUrl() {
      if (!session || !session.sessionId) return;
      var q = new URLSearchParams(location.search);
      q.set("sessionId", session.sessionId);
      if (session.baseRecipeCode) q.set("code", session.baseRecipeCode);
      history.replaceState({}, "", "./experiment-log.html?" + q.toString());
    }
    function applySession(nextSession) {
      session = hydrateSessionDefaults(expSessionNormalize(nextSession || session));
      if (!sel.querySelector('option[value="' + session.baseRecipeCode + '"]')) session.baseRecipeCode = init.code;
      sel.value = session.baseRecipeCode || init.code;
      st.value = session.status || "planned";
      titleField.value = session.primaryPickTitle || expSessionTitle(session);
      dateField.value = dateField.value || dateFromTs(session.updatedAt || session.createdAt);
      if (!dateField.value) dateField.value = dateFromTs(Date.now());
      formulaField.value = session.actualFormulaText || cleanFormulationDisplay(curRecipe().formulation1kg || "");
      changeField.value = session.changePointsText || "";
      processField.value = session.processMemoText || "";
      observationField.value = session.observationText || "";
      resultField.value = session.resultSignalText || "";
      nextActionField.value = session.nextActionText || "";
      reExpField.value = session.reExperimentFlag || "";
      holdField.value = session.holdReasonText || "";
      evalField.value = session.evaluation || "보완";
      renderSummary();
      renderRecentSessions();
      renderSessionTable();
      renderHistory();
      updateUrl();
    }
    function persistSession(goHome) {
      try {
        var row = sessionFromForm();
        row.updatedAt = Date.now();
        row.primaryPickTitle = titleField.value.trim() || expSessionTitle(row);
        session = expSessionUpsert(row);
        var logs = logG().filter(function (x) { return String(x.sessionId || "") !== session.sessionId; });
        logs.unshift({
          id: session.updatedAt,
          sessionId: session.sessionId,
          recipeCode: session.baseRecipeCode || "",
          experimentDate: dateField.value || todayIso(),
          actualFormulation: session.actualFormulaText || "",
          variantChangePoint: session.changePointsText || "",
          processMemo: session.processMemoText || "",
          evaluation: session.evaluation || "보완",
          observationMemo: session.observationText || "",
          resultSignalMemo: session.resultSignalText || "",
          nextActionMemo: session.nextActionText || "",
        });
        logS(logs);
        recS(session.baseRecipeCode);
        localStorage.removeItem(K.expPrefill);
        applySession(session);
        showBanner("success", goHome ? "세션을 저장하고 홈으로 이동합니다." : "실험 세션을 임시저장했습니다.");
        if (goHome) location.href = "./home.html";
      } catch (_e) {
        showBanner("error", "세션 저장에 실패했습니다. 입력값을 확인 후 다시 시도하세요.");
      }
    }
    function cloneSession() {
      var src = sessionFromForm();
      var cloned = expSessionClone(src);
      cloned.primaryPickTitle = (src.primaryPickTitle || expSessionTitle(src) || "실험 세션") + " (복제)";
      cloned.status = "planned";
      cloned.updatedAt = Date.now();
      session = expSessionUpsert(cloned);
      applySession(session);
      showBanner("success", "새 실험으로 복제했습니다. 상태는 계획으로 시작합니다.");
    }
    applySession(session);
    if (requestedSessionId && !expSessionById(requestedSessionId)) {
      showBanner("error", "요청한 세션이 없어 새 세션으로 시작했습니다.");
    }
    rt.addEventListener("click", function (ev) {
      var t = ev.target;
      if (!(t instanceof HTMLElement)) return;
      if (t.matches("[data-session-save-draft]")) { persistSession(false); return; }
      if (t.matches("[data-session-save-home]")) { persistSession(true); return; }
      if (t.matches("[data-session-clone]")) { cloneSession(); return; }
      if (t.matches("[data-session-open-recent]")) {
        if (recentWrap) recentWrap.open = true;
        if (recentBox) recentBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
        return;
      }
      var recordId = t.getAttribute("data-exp-record-result");
      if (recordId) {
        var rowForRecord = expSessionById(recordId);
        if (!rowForRecord) {
          showBanner("error", "기록 대상 세션을 찾을 수 없습니다.");
          return;
        }
        var resultRaw = prompt("결과를 입력하세요 (success/fail)", rowForRecord.resultStatus || "success");
        if (resultRaw == null) return;
        var resultStatus = String(resultRaw || "").trim().toLowerCase();
        if (resultStatus !== "success" && resultStatus !== "fail") {
          showBanner("error", "결과는 success 또는 fail만 입력 가능합니다.");
          return;
        }
        var note = prompt("실험 결과 메모를 입력하세요", rowForRecord.resultNotes || "");
        if (note == null) return;
        var operator = prompt("작업자명을 입력하세요", rowForRecord.operator || "");
        if (operator == null) return;
        var saved = recordExperimentResult(recordId, {
          result: resultStatus,
          notes: String(note || "").trim(),
          operator: String(operator || "").trim(),
        });
        if (!saved) {
          showBanner("error", "결과 기록 저장에 실패했습니다.");
          return;
        }
        if (session.sessionId === saved.sessionId) {
          applySession(saved);
        } else {
          renderSessionTable();
          renderRecentSessions();
          renderHistory();
        }
        showBanner("success", "결과를 기록했고 recipe quality 메타를 업데이트했습니다.");
        return;
      }
      var loadId = t.getAttribute("data-session-load");
      if (loadId) {
        var target = expSessionById(loadId);
        if (!target) {
          showBanner("error", "선택한 세션을 찾을 수 없습니다.");
          return;
        }
        applySession(target);
        showBanner("success", "저장된 세션을 불러왔습니다.");
      }
    });
    [titleField, st, formulaField, changeField, processField, observationField, resultField, nextActionField, reExpField, holdField, evalField].forEach(function (el) {
      var evt = el.tagName === "SELECT" ? "change" : "input";
      el.addEventListener(evt, function () {
        session = sessionFromForm();
        renderSummary();
      });
    });
    sel.addEventListener("change", function () {
      var r0 = curRecipe();
      if (!formulaField.value.trim()) formulaField.value = cleanFormulationDisplay(r0.formulation1kg || "");
      if (!changeField.value.trim()) {
        var plan = additiveAdjustmentPlan(r0);
        changeField.value = tidyDisplayText((plan.core || []).slice(0, 2).map(function (x) { return x.label; }).join(" / "), "변경 포인트 확인");
      }
      session = sessionFromForm();
      renderSummary();
    });
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      persistSession(false);
    });
    renderRecentSessions();
    renderHistory();
    renderExperimentLogs(expListRoot);
    bindExperimentLogs(expListRoot);
    renderSummary();
  }

  function common() {
    document.querySelectorAll("[data-nav]").forEach(function (a) {
      if ((a.getAttribute("href") || "").indexOf(pg()) >= 0) {
        a.classList.add("is-active");
        a.classList.add("nav-active");
      }
    });
    document.querySelectorAll("[data-logout]").forEach(function (b) {
      b.textContent = "로그아웃";
      b.addEventListener("click", function () { cl(); location.href = "./home.html"; });
    });
    bindRecipeDetailBridge();
    cmpS(cmpG());
  }

  function bootPages() {
    common();
    home();
    dataAdminPage();
    search();
    additiveStudio();
    results();
    detail();
    recipeDetailDeepPage();
    datasetCheckPage();
    recipeGraphPage();
    recipeEditorPage();
    compare();
    expSessionPage();
    var lf = parseInt(localStorage.getItem(K.lastFiltered) || "", 10);
    if (!Number.isFinite(lf)) lf = A.length;
    ctr(lf);
  }

  function appRootNode() {
    return document.getElementById("app-root");
  }

  function uiErrorScreen(err) {
    var stackText = (err && (err.stack || err.message)) ? String(err.stack || err.message) : String(err || "Unknown error");
    var safeStack = esc(stackText);
    var root = appRootNode();
    var shell = document.querySelector(".site-shell");
    if (shell) shell.style.display = "none";
    if (root) {
      root.innerHTML = "<div class='ui-error-screen'><h2>UI Initialization Failed</h2><pre>" + safeStack + "</pre></div>";
      return;
    }
    var fallback = document.querySelector(".page-wrapper");
    if (fallback) {
      fallback.innerHTML = "<div class='ui-error-screen'><h2>UI Initialization Failed</h2><pre>" + safeStack + "</pre></div>";
    }
  }

  function safeBootPages() {
    try {
      bootPages();
    } catch (err) {
      console.error("APP PAGE BOOT FAILED:", err);
      uiErrorScreen(err);
    }
  }

  function boot() {
    if (!auth()) return;
    var recipeReq = fetch(C.datasetUrl || "/assets/recipes.full.json")
      .then(function (res) { if (!res.ok) throw new Error("dataset"); return res.json(); });
    var materialReq = fetch(C.materialsDatasetUrl || "/assets/materials.full.json")
      .then(function (res) { if (!res.ok) throw new Error("materials"); return res.json(); })
      .catch(function () { return []; });
    var storeReq = persistentStoreLoadPromise();
    Promise.all([recipeReq, materialReq, storeReq])
      .then(function (payload) {
        var rows = payload[0];
        var materials = payload[1];
        var store = payload[2];
        persistentStoreApply(store);
        R_BASE = (Array.isArray(rows) ? rows : []).map(normalizeRow).filter(function (x) { return !!x.code; });
        M = (Array.isArray(materials) ? materials : []).map(normalizeMaterial).filter(function (x) { return !!x.materialId; });
        rebuildRuntimeRecipeCollections();
        window.recipeDataset = R.slice();
        window.runDatasetCheck = runDatasetCheck;
        window.renderDatasetCheck = renderDatasetCheck;
        window.runDatasetQualityGuard = runDatasetQualityGuard;
        window.renderDatasetGuard = renderDatasetGuard;
        window.runDatasetGuard = runDatasetGuard;
        safeBootPages();
      })
      .catch(function () {
        persistentStoreApply(persistentStoreSnapshotG());
        R_BASE = [];
        R = [];
        A = [];
        B = [];
        M = [];
        MM = {};
        MU = {};
        window.recipeDataset = [];
        window.runDatasetCheck = runDatasetCheck;
        window.renderDatasetCheck = renderDatasetCheck;
        window.runDatasetQualityGuard = runDatasetQualityGuard;
        window.renderDatasetGuard = renderDatasetGuard;
        window.runDatasetGuard = runDatasetGuard;
        safeBootPages();
      });
  }
  function renderExperimentList() {
    var root = document.getElementById("experiment-list")
      || document.querySelector("[data-experiment-list]")
      || document.querySelector(".experiment-list");
    if (!root) return;
    renderExperimentLogs(root);
    bindExperimentLogs(root);
  }
  window.renderExperimentList = renderExperimentList;
  window.renderResearchWorkflow = renderResearchWorkflow;
  window.renderRecipeGraph = renderRecipeGraph;
  window.buildRecipeGraph = buildRecipeGraph;
  window.saveRecipe = saveRecipe;
  window.renderEditorPreview = renderEditorPreview;
  window.generateAdditiveInsights = generateAdditiveInsights;
  window.suggestAdditivesByCluster = suggestAdditivesByCluster;
  window.renderAdditiveIntelligence = renderAdditiveIntelligence;
  window.calculateTopScore = calculateTopScore;
  window.renderTopRecipes = renderTopRecipes;
  window.buildTopRecipeList = buildTopRecipeList;
  window.openCompare = openCompare;
  window.createVariant = createVariant;
  window.logExperiment = logExperiment;
  window.getRecipeSuccessRate = getRecipeSuccessRate;
  window.updateLearning = updateLearning;
  window.runPredeployCheck = runPredeployCheck;
  window.renderPredeployReport = renderPredeployReport;
  function updateExpStatus(id, status) {
    var nextStatus = String(status || "in-progress");
    var rows = experimentLogsG();
    var item = rows.find(function (e) { return Number(e && e.id) === Number(id || 0); }) || null;
    updateExperimentLog(id, { status: nextStatus, __skipLearning: true });
    if (item) updateLearning(item.recipeCode || item.code || "", nextStatus, item.status);
    renderExperimentList();
  }
  window.updateExpStatus = updateExpStatus;

  function safeInit() {
    try {
      boot();
    } catch (err) {
      console.error("APP INIT FAILED:", err);
      uiErrorScreen(err);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", safeInit);
  else safeInit();

  window.addEventListener("error", function (e) {
    console.error("GLOBAL ERROR:", e && e.message, e && e.filename, e && e.lineno);
  });
})();
