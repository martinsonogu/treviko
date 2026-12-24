"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import type { Food, Recipe, Nutrients } from "@/lib/nutrition/schema";
import { displayNutrient } from "@/lib/nutrition/calculations";
type Meal = { recipe: Recipe; nutrition: { perServing: Nutrients; sourceMode: string } };
type Plan = {
  id: string;
  title: string;
  meal_plan_items: { recipe_id: string; day: number; meal_number: number; servings: number }[];
};
export default function NutritionExplorer() {
  const [foods, setFoods] = useState<Food[]>([]);
  const [foodMode, setFoodMode] = useState("");
  const [query, setQuery] = useState("");
  const [live, setLive] = useState(false);
  const [cuisine, setCuisine] = useState("");
  const [ingredients, setIngredients] = useState("");
  const [minutes, setMinutes] = useState("");
  const [protein, setProtein] = useState("any");
  const [meals, setMeals] = useState<Meal[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function api(path: string, method = "GET", body?: unknown) {
    const response = await fetch(path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
    const value = await response.json();
    if (!response.ok) throw new Error(value.error?.message || "This request failed.");
    return value.data;
  }
  useEffect(() => {
    let active = true;
    Promise.all([api("/api/v1/foods"), api("/api/v1/meal-plans")])
      .then(([foodData, planData]) => {
        if (active) {
          setFoods(foodData.foods);
          setFoodMode(foodData.mode);
          setPlans(planData);
        }
      })
      .catch((cause) => {
        if (active) setError(cause.message);
      });
    return () => {
      active = false;
    };
  }, []);
  async function search(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api(
        `/api/v1/foods?q=${encodeURIComponent(query)}${live ? "&source=live" : ""}`,
      );
      setFoods(result.foods);
      setFoodMode(result.mode);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Food search failed.");
    } finally {
      setBusy(false);
    }
  }
  async function recommend(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api("/api/v1/nutrition/recommendations", "POST", {
        cuisine: cuisine || undefined,
        ingredients: ingredients
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        maxPreparationMinutes: minutes ? Number(minutes) : undefined,
        proteinPreference: protein,
        count: 3,
      });
      setMeals(result.meals);
      setNotice(`${result.message} ${result.pricing} ${result.allergyNotice}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Recommendations failed.");
    } finally {
      setBusy(false);
    }
  }
  async function save(meal: Meal) {
    setBusy(true);
    setError("");
    try {
      await api("/api/v1/meal-plans", "POST", {
        title: meal.recipe.name,
        items: [{ recipeId: meal.recipe.id, servings: 1, day: 1, mealNumber: 1 }],
      });
      setPlans(await api("/api/v1/meal-plans"));
      setNotice("Meal plan saved to your account.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  }
  async function remove(id: string) {
    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/meal-plans/${id}`, "DELETE");
      setPlans((current) => current.filter((p) => p.id !== id));
      setNotice("Meal plan deleted.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Delete failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      <p className="notice">
        Your saved preferences guide meal filtering.{" "}
        <Link className="textbutton" href="/profile">
          Edit preferences →
        </Link>{" "}
        Check labels and cross-contact risks; no recipe is guaranteed allergen-safe.
      </p>
      <section className="card cardbody stack">
        <h2>Explore food data</h2>
        <form className="stack" onSubmit={search}>
          <label className="field">
            Search foods
            <input
              maxLength={100}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rice, lentils or beans"
            />
          </label>
          <label>
            <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} />
            Search USDA live
          </label>
          <button className="button" disabled={busy}>
            Search
          </button>
        </form>
        <p className="muted">
          {foodMode === "fixture"
            ? "Development fixture · traceable USDA snapshots, not live verified data."
            : "USDA source records · amounts per 100 g, not personal targets."}
        </p>
        <div className="cards">
          {foods.map((food) => (
            <article key={food.id} className="tile">
              <h3>{food.name}</h3>
              <p>
                {food.preparation} ·{" "}
                {food.source === "development_fixture"
                  ? "Development snapshot"
                  : "USDA source values"}
              </p>
              <dl className="reviewList">
                <dt>Energy / 100 g</dt>
                <dd>{displayNutrient(food.per100g.energyKcal, "kcal")}</dd>
                <dt>Protein</dt>
                <dd>{displayNutrient(food.per100g.proteinG, "g")}</dd>
                <dt>Carbohydrate</dt>
                <dd>{displayNutrient(food.per100g.carbohydrateG, "g")}</dd>
                <dt>Fat</dt>
                <dd>{displayNutrient(food.per100g.fatG, "g")}</dd>
              </dl>
              <a href={food.sourceUrl} target="_blank" rel="noreferrer" className="textbutton">
                USDA record {food.sourceId} ↗
              </a>
              <small className="muted">{food.license} · missing values are unknown.</small>
            </article>
          ))}
        </div>
        {!busy && !foods.length && (
          <p className="muted">No source foods found. Try a different search.</p>
        )}
      </section>
      <section className="card cardbody stack">
        <h2>Meals that fit your preferences</h2>
        <p className="muted">
          Choose a cuisine if you like. Serving totals are calculated from the listed ingredients.
        </p>
        <form className="stack" onSubmit={recommend}>
          <div className="filterGrid">
            <label className="field">
              Cuisine (optional)
              <input
                maxLength={80}
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value)}
                placeholder="Nigerian, Indian, Mediterranean…"
              />
            </label>
            <label className="field">
              Preparation time limit (minutes)
              <input
                type="number"
                min={1}
                max={1440}
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
            </label>
            <label className="field">
              Ingredients you want to use
              <input
                maxLength={1000}
                value={ingredients}
                onChange={(e) => setIngredients(e.target.value)}
                placeholder="Rice, beans"
              />
            </label>
            <label className="field">
              Protein preference
              <select value={protein} onChange={(e) => setProtein(e.target.value)}>
                <option value="any">No ranking preference</option>
                <option value="higher">Rank by calculated protein</option>
              </select>
            </label>
          </div>
          <button className="button" disabled={busy}>
            {busy ? "Working…" : "Find meal ideas →"}
          </button>
        </form>
      </section>
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
      <div className="cards">
        {meals.map((meal) => (
          <article className="card cardbody" key={meal.recipe.id}>
            <p className="eyebrow">
              {meal.recipe.developmentFixture ? "DEVELOPMENT RECIPE" : "RECIPE"} ·{" "}
              {meal.recipe.cuisine}
            </p>
            <h2>{meal.recipe.name}</h2>
            <p>
              Calculated per serving:{" "}
              {displayNutrient(meal.nutrition.perServing.energyKcal, "kcal")} ·{" "}
              {displayNutrient(meal.nutrition.perServing.proteinG, "g protein")}
            </p>
            <p className="muted">
              {meal.recipe.preparationMinutes} minutes · source mode: {meal.nutrition.sourceMode} ·
              added seasonings are not included.
            </p>
            <ul>
              {meal.recipe.instructions.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
            <button
              className="button"
              disabled={busy}
              onClick={() => {
                void save(meal);
              }}
            >
              Save as a meal plan
            </button>
          </article>
        ))}
      </div>
      <section className="card cardbody">
        <h2>Saved meal plans</h2>
        {!plans.length && <p className="muted">No plans saved yet.</p>}
        {plans.map((plan) => (
          <article key={plan.id} className="savedPlan">
            <h3>{plan.title}</h3>
            <ul>
              {plan.meal_plan_items.map((item) => (
                <li key={`${item.day}:${item.meal_number}`}>
                  Day {item.day}, meal {item.meal_number}: {item.recipe_id.replaceAll("-", " ")} ·{" "}
                  {item.servings} serving(s)
                </li>
              ))}
            </ul>
            <button
              className="textbutton"
              disabled={busy}
              onClick={() => {
                void remove(plan.id);
              }}
            >
              Delete plan
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}
