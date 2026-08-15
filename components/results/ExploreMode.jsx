'use client';

import { useEffect, useState } from 'react';
import { labelForDimension } from '@/lib/priorityFit';

const COMMUTE_MODES = ['walk', 'bike', 'drive', 'transit'];

function labelFor(key, dims) {
  return labelForDimension(key, dims ?? {});
}

function priorityWeight(priorities, dimensionKey, dims) {
  const label = labelFor(dimensionKey, dims).toLowerCase();
  const match = (priorities ?? []).find((p) => (p.dimension || '').toLowerCase().includes(label.split(' ')[0]));
  return match?.weight ?? dims?.[dimensionKey]?.weight ?? 3;
}

export default function ExploreMode({ comparisonId, baseProfile, baseDims, onResult, onExitPreview }) {
  const [open, setOpen] = useState(false);
  const [overrides, setOverrides] = useState({});
  const [weights, setWeights] = useState({});
  const [busy, setBusy] = useState(false);
  const [scenarios, setScenarios] = useState([]);
  const [scenarioName, setScenarioName] = useState('');
  const [active, setActive] = useState(false);

  const dimensionKeys = Object.keys(baseDims ?? {});

  useEffect(() => {
    if (open && scenarios.length === 0) {
      fetch(`/api/comparisons/${comparisonId}/scenarios`)
        .then((r) => r.json())
        .then((d) => setScenarios(d.scenarios ?? []));
    }
  }, [open, comparisonId, scenarios.length]);

  function currentOverrides(extraWeights) {
    const w = extraWeights ?? weights;
    const priorities = dimensionKeys.map((key) => ({
      dimension: labelFor(key, baseDims),
      weight: w[key] ?? priorityWeight(baseProfile?.priorities, key, baseDims),
    }));
    return { ...overrides, priorities };
  }

  async function applyPreview(nextOverrides) {
    setBusy(true);
    try {
      const res = await fetch(`/api/comparisons/${comparisonId}/scenarios/preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ overrides: nextOverrides }),
      });
      const data = await res.json();
      if (res.ok) {
        onResult(data);
        setActive(true);
      }
    } finally {
      setBusy(false);
    }
  }

  function updateOverride(field, value) {
    setOverrides((prev) => ({ ...prev, [field]: value }));
  }

  function updateWeight(key, value) {
    setWeights((prev) => ({ ...prev, [key]: value }));
  }

  function handleReset() {
    setOverrides({});
    setWeights({});
    setActive(false);
    onExitPreview();
  }

  async function handleSaveScenario() {
    if (!scenarioName.trim()) return;
    const res = await fetch(`/api/comparisons/${comparisonId}/scenarios`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: scenarioName.trim(), overrides: currentOverrides() }),
    });
    const data = await res.json();
    if (res.ok) {
      setScenarios((prev) => [...prev, data.scenario]);
      setScenarioName('');
    }
  }

  async function handleLoadScenario(scenario) {
    setOverrides(scenario.overrides ?? {});
    const w = {};
    for (const p of scenario.overrides?.priorities ?? []) {
      const key = dimensionKeys.find((k) => labelFor(k, baseDims) === p.dimension);
      if (key) w[key] = p.weight;
    }
    setWeights(w);
    await applyPreview(scenario.overrides ?? {});
  }

  async function handleDeleteScenario(scenarioId) {
    await fetch(`/api/comparisons/${comparisonId}/scenarios/${scenarioId}`, { method: 'DELETE' });
    setScenarios((prev) => prev.filter((s) => s.id !== scenarioId));
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="text-sm font-semibold border-2 border-ink px-3.5 py-1.5 rounded-full hover:bg-cream"
      >
        Explore Mode
      </button>
    );
  }

  return (
    <div className="bg-cream-raised border-2 border-ink rounded-2xl p-4 space-y-4 w-full md:w-[420px]">
      <div className="flex items-center justify-between">
        <p className="font-display font-bold">Explore Mode</p>
        <button onClick={() => setOpen(false)} className="text-xs text-ink/60 hover:underline">Close</button>
      </div>
      {active && (
        <div className="bg-zest/25 border-2 border-ink rounded-xl px-3 py-2 text-sm flex items-center justify-between text-ink">
          <span>Viewing a what-if scenario — not saved, and your real comparison is unchanged.</span>
          <button onClick={handleReset} className="text-xs underline flex-shrink-0 ml-2 text-ink">Reset</button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          Total monthly housing budget
          <input
            type="number"
            className="w-full border-2 border-ink bg-cream rounded-lg px-2.5 py-1.5 mt-0.5 text-sm focus:outline-none focus:border-signal"
            placeholder={baseProfile?.monthly_budget ?? 'no limit set'}
            onChange={(e) => updateOverride('monthly_budget', e.target.value ? Number(e.target.value) : null)}
          />
        </label>
        <label className="text-sm">
          Move-in cash budget
          <input
            type="number"
            className="w-full border-2 border-ink bg-cream rounded-lg px-2.5 py-1.5 mt-0.5 text-sm focus:outline-none focus:border-signal"
            placeholder={baseProfile?.movein_budget ?? 'no limit set'}
            onChange={(e) => updateOverride('movein_budget', e.target.value ? Number(e.target.value) : null)}
          />
        </label>
        <label className="text-sm">
          Commute mode
          <select
            className="w-full border-2 border-ink bg-cream rounded-lg px-2.5 py-1.5 mt-0.5 text-sm focus:outline-none focus:border-signal"
            defaultValue=""
            onChange={(e) => updateOverride('commute_mode', e.target.value || undefined)}
          >
            <option value="">Keep current ({baseProfile?.commute_mode ?? 'unset'})</option>
            {COMMUTE_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <div className="flex gap-4 items-end">
          <label className="text-sm flex items-center gap-1.5">
            <input type="checkbox" defaultChecked={baseProfile?.has_pet}
              onChange={(e) => updateOverride('has_pet', e.target.checked)} />
            Has a pet
          </label>
          <label className="text-sm flex items-center gap-1.5">
            <input type="checkbox" defaultChecked={baseProfile?.needs_parking}
              onChange={(e) => updateOverride('needs_parking', e.target.checked)} />
            Needs parking
          </label>
        </div>
      </div>

      {dimensionKeys.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-wide text-ink/60 font-bold mb-2">Priority weights</p>
          <div className="space-y-2">
            {dimensionKeys.map((key) => (
              <div key={key} className="flex items-center gap-2">
                <span className="text-xs w-36 flex-shrink-0">{labelFor(key, baseDims)}</span>
                <input
                  type="range" min="1" max="5" step="1"
                  defaultValue={priorityWeight(baseProfile?.priorities, key, baseDims)}
                  onChange={(e) => updateWeight(key, Number(e.target.value))}
                  className="flex-1"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={() => applyPreview(currentOverrides())}
          disabled={busy}
          className="bg-zest text-ink border-2 border-ink font-bold text-sm px-4 py-2 rounded-full hover:opacity-90 disabled:opacity-50"
        >
          {busy ? 'Calculating...' : 'Preview This Scenario'}
        </button>
        {active && (
          <>
            <input
              className="border-2 border-ink bg-cream rounded-lg px-2.5 py-1.5 text-sm focus:outline-none focus:border-signal"
              placeholder="Scenario name"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
            />
            <button onClick={handleSaveScenario} className="text-sm font-semibold border-2 border-ink px-3.5 py-2 rounded-full hover:bg-cream">
              Save Scenario
            </button>
          </>
        )}
      </div>

      {scenarios.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-wide text-ink/60 font-bold mb-2">Saved scenarios</p>
          <div className="space-y-1">
            {scenarios.map((s) => (
              <div key={s.id} className="flex items-center justify-between text-sm">
                <button onClick={() => handleLoadScenario(s)} className="hover:underline text-left">{s.name}</button>
                <button onClick={() => handleDeleteScenario(s.id)} className="text-xs text-coral hover:underline">Remove</button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
