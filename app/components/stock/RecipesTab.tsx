"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaPen, FaUtensils } from "react-icons/fa";
import type { Coverage, StockApi } from "../../lib/api/stockApi";
import Button from "../ui/Button";
import StatusChip from "../ui/StatusChip";
import { EmptyState, ErrorState, LoadingState } from "../ui/StateBoxes";
import RecipeEditor from "./RecipeEditor";
import { errText, Money } from "./shared";

type Only = "" | "missing" | "with";

/** Every dish with whether it has a recipe, what a plate costs and how much of the price that is. */
export default function RecipesTab({ api, canEdit, refreshKey, onChanged, openId, onOpen }: {
  api: StockApi; canEdit: boolean; refreshKey: number; onChanged: () => void; openId: string | null; onOpen: (id: string | null) => void;
}) {
  const [cov, setCov] = useState<Coverage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [only, setOnly] = useState<Only>("");
  const [search, setSearch] = useState("");
  const load = useCallback(async () => {
    try { setCov(await api.recipes({ search: search.trim() || undefined, only: only || undefined })); setError(null); } catch (e) { setError(errText(e)); }
  }, [api, search, only]);
  useEffect(() => { const t = setTimeout(() => void load(), 200); return () => clearTimeout(t); }, [load, refreshKey]);
  const open = useMemo(() => cov?.data.find((d) => d.product_id === openId) ?? null, [cov, openId]);

  if (openId) return <RecipeEditor key={openId} api={api} productId={openId} canEdit={canEdit} onBack={() => { onOpen(null); void load(); }} onSaved={() => { onChanged(); void load(); }} titleHint={open?.name} />;
  if (error && !cov) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!cov) return <LoadingState label="Loading your dishes..." />;
  const { items, with_recipe, missing } = cov.totals;
  return (
    <div>
      <div className="d-flex flex-wrap gap-2 align-items-center mb-2">
        {([["", `All (${items})`], ["missing", `Needs a recipe (${missing})`], ["with", `Has a recipe (${with_recipe})`]] as Array<[Only, string]>).map(([v, l]) => (
          <button key={v} type="button" className={`pos-pill ${only === v ? "active" : ""}`} aria-pressed={only === v} onClick={() => setOnly(v)}>{l}</button>
        ))}
        <input className="fv-input ms-auto" style={{ maxWidth: 260 }} placeholder="Search a dish" aria-label="Search dishes" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <p className="text-secondary" style={{ fontSize: "0.86rem" }}>A recipe says what one plate takes from the shelf, in grams, millilitres or pieces. Once a dish has one, every order sent to the kitchen reduces the stock by itself.</p>
      {!cov.data.length ? (
        <EmptyState title={search || only ? "No dish matches" : "No dishes on the menu yet"} description={search || only ? "Try another word, or show all dishes." : "Add dishes in Menu first. Then come back here and say what each one is made of."} />
      ) : (
        <div className="table-responsive">
          <table className="pos-table w-100">
            <thead><tr><th>Dish</th><th className="text-end">Price</th><th className="text-end">Costs you</th><th className="text-end">Food cost</th><th>Recipe</th><th /></tr></thead>
            <tbody>
              {cov.data.map((d) => (
                <tr key={d.product_id}>
                  <td><div className="fw-semibold">{d.name}</div><div className="text-secondary" style={{ fontSize: "0.78rem" }}>{[d.category, d.size_count ? `${d.size_count} sizes` : null].filter(Boolean).join(" · ") || " "}</div></td>
                  <td className="text-end"><Money paise={d.price_paise} /></td>
                  <td className="text-end">{d.cost_paise !== null ? <Money paise={d.cost_paise} /> : <span className="text-secondary">—</span>}</td>
                  <td className="text-end">{d.food_cost_percent !== null ? <span className="fw-semibold" style={{ color: d.food_cost_percent > 40 ? "#b42318" : d.food_cost_percent > 33 ? "#b54708" : undefined }}>{d.food_cost_percent}%</span> : <span className="text-secondary">—</span>}</td>
                  <td>{d.is_counted ? <StatusChip tone="info">Counted as a product</StatusChip> : d.has_recipe ? <StatusChip tone="success">Has a recipe</StatusChip> : <StatusChip tone="warning">No recipe</StatusChip>}</td>
                  <td className="text-end"><Button variant={d.has_recipe || d.is_counted ? "ghost" : "soft"} size="sm" leftIcon={d.has_recipe ? <FaPen /> : <FaUtensils />} onClick={() => onOpen(d.product_id)}>{canEdit && !d.is_counted ? (d.has_recipe ? "Edit recipe" : "Add recipe") : "View"}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
