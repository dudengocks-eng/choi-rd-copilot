import json
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
SOURCE_JSONL = ROOT / "recipe_master" / "CERAKO_recipe_master_merged_import.jsonl"
MATERIAL_SOURCE_JSONL = ROOT / "material_master" / "material_master_merged.jsonl"
TARGET_RECIPE_JSON = ROOT / "ui_mvp" / "assets" / "recipes.full.json"
TARGET_MATERIAL_JSON = ROOT / "ui_mvp" / "assets" / "materials.full.json"
PLACEHOLDER_FORMULATION_RAW = {"", "미기재", "-", "n/a", "na", "none"}
GENERIC_PROCESS_SOP = {
    "1) 원료 혼합 | 2) 경화",
    "1) 혼합 | 2) 성형 | 3) 양생",
}
PROMOTION_RICHNESS_MIN = 160
PROMOTION_FORM_LEN_MIN = 20
PROMOTION_PROCESS_LEN_MIN = 40
REFERENCE_RICHNESS_MIN = 60

FACET_DEFS = [
    ("byproduct", ["byproduct", "slag", "ash", "폐", "부산물", "residue"]),
    ("foaming", ["foaming", "blowing", "foam", "발포"]),
    ("activator", ["activator", "alkali", "alkaline", "수산화", "활성화"]),
    ("binder", ["binder", "cement", "결합재", "바인더"]),
    ("functional_inorganic", ["mineral", "inorganic", "silica", "alumina", "무기"]),
    ("bio_hybrid", ["bio", "cellulose", "chitosan", "lignin", "starch", "바이오"]),
    ("coating", ["coating", "silane", "resin", "코팅"]),
    ("hardness", ["hardness", "hardener", "경도"]),
    ("flame", ["flame", "fire", "retardant", "난연"]),
    ("fiber", ["fiber", "fibre", "reinforcement", "섬유", "보강재"]),
    ("surface_modifier", ["surface", "modifier", "treatment", "개질"]),
]


def as_text(value):
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    return str(value).strip()


def split_pipe(text):
    raw = as_text(text)
    if not raw:
        return []
    return [token.strip() for token in raw.split("|") if token.strip()]


def normalize_text(value):
    return " ".join(as_text(value).split())


def normalize_key(value):
    return re.sub(r"[^0-9a-z가-힣]+", "", as_text(value).lower())


def split_alias_like(text):
    raw = as_text(text)
    if not raw:
        return []
    parts = re.split(r"[|,;/\n]+", raw)
    out = []
    for part in parts:
        p = normalize_text(part)
        if not p:
            continue
        out.append(p)
        if "(" in p and ")" in p:
            for inner in re.split(r"[()]+", p):
                inner = normalize_text(inner)
                if inner:
                    out.append(inner)
    dedup = []
    seen = set()
    for item in out:
        if item in seen:
            continue
        seen.add(item)
        dedup.append(item)
    return dedup


def has_reproducible_1kg(formulation):
    lowered = normalize_text(formulation).lower()
    return bool(lowered) and "환산불가" not in lowered and "missing" not in lowered


def strict_reasons_for_a(row):
    reasons = []
    required = [
        ("title", "title"),
        ("target_product", "target_product"),
        ("target_property", "target_property"),
        ("key_ingredients", "key_ingredients"),
        ("ingredients_all", "ingredients_all"),
        ("process_sop", "process_sop"),
    ]
    for field, label in required:
        if not as_text(row.get(field)):
            reasons.append(label)

    formulation = as_text(row.get("formulation_1kg"))
    if not formulation:
        reasons.append("formulation_1kg")
    elif not has_reproducible_1kg(formulation):
        reasons.append("formulation_1kg_non_reproducible")

    if bool(row.get("missing_formulation")):
        reasons.append("missing_formulation_flag")
    return reasons


def classify_repro_tier(row, strict_reasons):
    if not strict_reasons:
        return "A", "strict_A"

    title_ok = bool(as_text(row.get("title")))
    source_ok = bool(as_text(row.get("source")))
    ingredient_ok = bool(as_text(row.get("key_ingredients")) or as_text(row.get("ingredients_all")))

    process_sop = normalize_text(row.get("process_sop"))
    formulation_raw = normalize_text(row.get("formulation_raw"))
    formulation_1kg = as_text(row.get("formulation_1kg"))

    process_ok = (
        bool(process_sop)
        and process_sop not in GENERIC_PROCESS_SOP
        and len(process_sop) >= PROMOTION_PROCESS_LEN_MIN
    )
    formula_ok = has_reproducible_1kg(formulation_1kg) or (
        bool(formulation_raw)
        and formulation_raw.lower() not in PLACEHOLDER_FORMULATION_RAW
        and len(formulation_raw) >= PROMOTION_FORM_LEN_MIN
    )
    richness = len(formulation_raw) + len(process_sop)

    if title_ok and source_ok and ingredient_ok and process_ok and formula_ok and richness >= PROMOTION_RICHNESS_MIN:
        return "A", "promoted_B1"
    if title_ok and source_ok and ingredient_ok and (process_ok or formula_ok) and richness >= REFERENCE_RICHNESS_MIN:
        return "B2", "reference_partial"
    return "B3", "insufficient_partial"


def to_facets(search_blob):
    lowered = search_blob.lower()
    facets = []
    for key, keywords in FACET_DEFS:
        if any(kw.lower() in lowered for kw in keywords):
            facets.append(key)
    return sorted(set(facets))


def load_material_master():
    materials = []
    alias_index = {}
    material_map = {}
    substring_keys = []

    with MATERIAL_SOURCE_JSONL.open("r", encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            item = json.loads(line)
            material = {
                "materialId": as_text(item.get("material_id")),
                "materialKey": as_text(item.get("material_key")),
                "standardName": as_text(item.get("standard_name")),
                "standardNameVariants": as_text(item.get("standard_name_variants")),
                "aliases": as_text(item.get("aliases")),
                "categoryTags": as_text(item.get("category_tags")),
                "roles": as_text(item.get("roles")),
                "physchemSummary": as_text(item.get("physchem_summary")),
                "formulationRange": as_text(item.get("formulation_range")),
                "effectsRisks": as_text(item.get("effects_risks")),
                "processSensitivity": as_text(item.get("process_sensitivity")),
                "validationTests": as_text(item.get("validation_tests")),
                "sources": as_text(item.get("sources")),
                "sourceFiles": as_text(item.get("source_files")),
                "sourceCount": int(item.get("source_count") or 0),
                "rowCount": int(item.get("row_count") or 0),
            }
            if not material["materialId"] or not material["standardName"]:
                continue

            search_blob = " ".join(
                [
                    material["standardName"],
                    material["standardNameVariants"],
                    material["aliases"],
                    material["categoryTags"],
                    material["roles"],
                    material["physchemSummary"],
                    material["effectsRisks"],
                    material["formulationRange"],
                ]
            )
            material["facets"] = to_facets(search_blob)
            material["searchBlob"] = search_blob.lower()

            tokens = []
            tokens.extend(split_alias_like(material["standardName"]))
            tokens.extend(split_alias_like(material["standardNameVariants"]))
            tokens.extend(split_alias_like(material["aliases"]))
            tokens.extend(split_alias_like(material["materialKey"]))

            alias_keys = []
            for token in tokens:
                nk = normalize_key(token)
                if len(nk) >= 2:
                    alias_keys.append(nk)
            material["aliasKeys"] = sorted(set(alias_keys))

            materials.append(material)
            material_map[material["materialId"]] = material
            for key in material["aliasKeys"]:
                alias_index.setdefault(key, set()).add(material["materialId"])

    for key in alias_index.keys():
        if len(key) >= 4:
            substring_keys.append(key)

    for material in materials:
        # raw alias keys are internal matching keys; keep only user-facing fields in exported json
        material.pop("searchBlob", None)
        material.pop("aliasKeys", None)

    return materials, material_map, alias_index, sorted(set(substring_keys))


def material_link_from_recipe(item, material_map, alias_index, substring_keys):
    parts = []
    parts.extend(split_alias_like(item.get("key_ingredients")))
    parts.extend(split_alias_like(item.get("ingredients_all")))
    parts.extend(split_alias_like(item.get("formulation_raw")))

    norm_blob = normalize_key(" ".join(parts))
    linked = set()

    for part in parts:
        nk = normalize_key(part)
        if nk in alias_index:
            linked.update(alias_index[nk])

    for key in substring_keys:
        if key in norm_blob:
            linked.update(alias_index.get(key, set()))

    hits = []
    facets = set()
    for material_id in sorted(linked):
        m = material_map.get(material_id)
        if not m:
            continue
        hits.append(
            {
                "materialId": m["materialId"],
                "standardName": m["standardName"],
                "aliases": m["aliases"],
                "categoryTags": m["categoryTags"],
                "roles": m["roles"],
            }
        )
        for facet in m.get("facets", []):
            facets.add(facet)
    return hits, sorted(facets)


def main():
    materials, material_map, alias_index, substring_keys = load_material_master()
    rows = []
    count_strict_a = 0
    count_promoted_b1 = 0
    count_b2 = 0
    count_b3 = 0
    recipes_with_material_link = 0
    total_material_hits = 0

    with SOURCE_JSONL.open("r", encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            item = json.loads(line)
            row = {
                "code": as_text(item.get("recipe_code_std")),
                "codeRaw": as_text(item.get("recipe_code_raw")),
                "notebookId": as_text(item.get("notebook_id")),
                "category": as_text(item.get("primary_category")),
                "title": as_text(item.get("title")),
                "targetProduct": as_text(item.get("target_product")),
                "targetProperty": as_text(item.get("target_property")),
                "application": as_text(item.get("application")),
                "outcome": as_text(item.get("outcome")),
                "outcomeReason": as_text(item.get("outcome_reason")),
                "evidenceType": as_text(item.get("evidence_type")),
                "keyIngredientsRaw": as_text(item.get("key_ingredients")),
                "ingredientsRaw": as_text(item.get("ingredients_all")),
                "formulation1kg": as_text(item.get("formulation_1kg")),
                "formulationRaw": as_text(item.get("formulation_raw")),
                "processSopRaw": as_text(item.get("process_sop")),
                "curingCondition": as_text(item.get("curing_condition")),
                "propertiesQuant": as_text(item.get("properties_quant")),
                "propertiesQual": as_text(item.get("properties_qual")),
                "risks": as_text(item.get("risks")),
                "applicableProductsRaw": as_text(item.get("applicable_products")),
                "source": as_text(item.get("source")),
                "missingFormulation": bool(item.get("missing_formulation")),
                "sourceFile": as_text(item.get("source_file")),
                "rowInFile": item.get("row_in_file"),
            }
            row["keyIngredients"] = split_pipe(row["keyIngredientsRaw"])
            row["ingredients"] = split_pipe(row["ingredientsRaw"])
            row["sopSteps"] = split_pipe(row["processSopRaw"])
            row["applicableProducts"] = split_pipe(row["applicableProductsRaw"])
            row["searchable"] = bool(row["code"])

            strict_reasons = strict_reasons_for_a(item)
            strict_is_complete = len(strict_reasons) == 0
            quality_tier, quality_reason = classify_repro_tier(item, strict_reasons)

            row["strictIsComplete"] = strict_is_complete
            row["strictReasons"] = strict_reasons
            row["isComplete"] = quality_tier == "A"
            row["tier"] = "A" if quality_tier == "A" else "B"
            row["qualityTier"] = quality_tier
            row["qualityReason"] = quality_reason
            row["promotedToA"] = quality_reason == "promoted_B1"
            row["partialReasons"] = strict_reasons if quality_tier != "A" else []

            material_hits, material_facets = material_link_from_recipe(item, material_map, alias_index, substring_keys)
            row["materialHits"] = material_hits
            row["materialFacets"] = material_facets
            row["materialHitCount"] = len(material_hits)
            row["materialLinked"] = bool(material_hits)

            if row["materialLinked"]:
                recipes_with_material_link += 1
                total_material_hits += len(material_hits)

            if strict_is_complete:
                count_strict_a += 1
            elif row["promotedToA"]:
                count_promoted_b1 += 1
            elif quality_tier == "B2":
                count_b2 += 1
            else:
                count_b3 += 1
            rows.append(row)

    TARGET_RECIPE_JSON.parent.mkdir(parents=True, exist_ok=True)
    with TARGET_RECIPE_JSON.open("w", encoding="utf-8") as handle:
        json.dump(rows, handle, ensure_ascii=False, separators=(",", ":"))

    with TARGET_MATERIAL_JSON.open("w", encoding="utf-8") as handle:
        json.dump(materials, handle, ensure_ascii=False, separators=(",", ":"))

    total = len(rows)
    searchable = sum(1 for row in rows if row["searchable"])
    complete = sum(1 for row in rows if row["searchable"] and row["tier"] == "A")
    partial = sum(1 for row in rows if row["searchable"] and row["tier"] == "B")
    print(f"wrote {TARGET_RECIPE_JSON}")
    print(f"wrote {TARGET_MATERIAL_JSON}")
    print(f"total={total}, searchable={searchable}, complete_A={complete}, partial_B={partial}")
    print(
        "strict_A={strict_a}, promoted_B1={b1}, B2={b2}, B3={b3}".format(
            strict_a=count_strict_a, b1=count_promoted_b1, b2=count_b2, b3=count_b3
        )
    )
    print(
        "material_linked_recipes={linked}, material_unlinked_recipes={unlinked}, total_material_hits={hits}".format(
            linked=recipes_with_material_link,
            unlinked=max(0, searchable - recipes_with_material_link),
            hits=total_material_hits,
        )
    )


if __name__ == "__main__":
    main()
