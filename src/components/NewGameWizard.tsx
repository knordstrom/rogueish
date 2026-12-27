import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ABILITY_IDS, ABILITY_INFO } from "../content/abilities";
import type { AbilityId } from "../content/abilities";
import { ADVANCEMENT } from "../content/advancement";
import { CALLINGS, CALLING_IDS } from "../content/callings";
import type { CallingId } from "../content/callings";
import { SKILLS } from "../content/skills";
import {
  autoSpendRemaining,
  callingPool,
  creationStartValues,
  validateAbilityAllocation,
  validateCharacterName,
} from "../engine/creation";
import type { CharacterCreationInput } from "../engine/creation";
import { parseSeedInput } from "../ui/seed";
import { useDialogFocus } from "../ui/useDialogFocus";

type NewGameWizardProps = {
  onCreate: (creation: CharacterCreationInput, seed?: number) => void;
  onCancel: () => void;
};

type WizardStep = 1 | 2 | 3 | 4;

function abilityName(ability: AbilityId): string {
  return ABILITY_INFO[ability].name;
}

export function NewGameWizard({ onCreate, onCancel }: NewGameWizardProps) {
  const [step, setStep] = useState<WizardStep>(1);
  const [name, setName] = useState("");
  const [calling, setCalling] = useState<CallingId | null>(null);
  const [abilities, setAbilities] = useState<Record<AbilityId, number> | null>(null);
  const [seedInput, setSeedInput] = useState("");
  const seedRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const focusNextAfterSpend = useRef(false);
  const dialogRef = useDialogFocus<HTMLDivElement>({
    initialFocusSelector: step === 4 ? "#wizard-seed" : "#wizard-name",
    onEscape: onCancel,
  });
  const nameValidation = validateCharacterName(name);
  const nameError = name.length > 0 && !nameValidation.ok;
  const seedValidation = parseSeedInput(seedInput);
  const seedSummary = seedValidation.ok
    ? seedValidation.seed === null
      ? "Random"
      : String(seedValidation.seed)
    : "Invalid";

  useEffect(() => {
    if (step === 4) {
      seedRef.current?.focus();
    }
  }, [step]);

  const remaining = useMemo(() => {
    if (!calling || !abilities) {
      return 0;
    }

    return (
      callingPool(calling) -
      ABILITY_IDS.reduce(
        (sum, ability) =>
          sum + abilities[ability] - ADVANCEMENT.classes.callings[calling]!.baseline[ability],
        0,
      )
    );
  }, [abilities, calling]);

  // Spend remaining disables the control that was just activated. Keep focus on the
  // wizard's primary action instead of letting the focus trap recover to Cancel.
  useLayoutEffect(() => {
    if (focusNextAfterSpend.current && remaining === 0) {
      focusNextAfterSpend.current = false;
      nextRef.current?.focus();
    }
  }, [remaining]);

  const chooseCalling = (nextCalling: CallingId) => {
    setCalling(nextCalling);

    if (nextCalling !== calling) {
      setAbilities(creationStartValues(nextCalling));
    }
  };

  const adjustAbility = (ability: AbilityId, delta: number) => {
    if (!calling || !abilities) {
      return;
    }

    const baseline = ADVANCEMENT.classes.callings[calling]!.baseline[ability];
    const value = abilities[ability] + delta;

    if (value < baseline || value > ADVANCEMENT.abilities.creationCap) {
      return;
    }

    const next = { ...abilities, [ability]: value };
    const spent =
      callingPool(calling) -
      ABILITY_IDS.reduce(
        (sum, id) => sum + next[id] - ADVANCEMENT.classes.callings[calling]!.baseline[id],
        0,
      );

    if (spent < 0 || spent > callingPool(calling)) {
      return;
    }

    setAbilities(next);
  };

  const canContinue =
    step === 1
      ? nameValidation.ok
      : step === 2
        ? calling !== null
        : step === 3
          ? calling !== null && abilities !== null && remaining === 0
          : calling !== null &&
            abilities !== null &&
            validateAbilityAllocation(calling, abilities).length === 0 &&
            seedValidation.ok;

  const next = () => {
    if (!canContinue) {
      return;
    }

    if (step === 1) {
      setStep(2);
      return;
    }

    if (step === 2) {
      setStep(3);
      return;
    }

    if (step === 3) {
      setStep(4);
    }
  };

  const back = () => {
    setStep((current) => (current > 1 ? ((current - 1) as WizardStep) : current));
  };

  const create = () => {
    if (!canContinue || !calling || !abilities || !nameValidation.ok || !seedValidation.ok) {
      return;
    }

    onCreate({ name: nameValidation.value, calling, abilities }, seedValidation.seed ?? undefined);
  };

  return (
    <div
      ref={dialogRef}
      className="overlay wizard-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wizard-heading"
      aria-describedby="wizard-description"
      tabIndex={-1}
    >
      <form
        className="overlay-panel wizard-panel"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();

          if (step < 4) {
            next();
          } else {
            create();
          }
        }}
      >
        <header className="overlay-header">
          <div>
            <p className="overlay-kicker">Step {step} of 4</p>
            <h2 id="wizard-heading">New game</h2>
            <p id="wizard-description" className="overlay-copy">
              Name your character, choose a calling, spend creation points, and optionally set a
              world seed before the first turn.
            </p>
          </div>
          <button type="button" className="overlay-close" onClick={onCancel}>
            Cancel
          </button>
        </header>

        {step === 1 ? (
          <section className="wizard-step" aria-labelledby="wizard-name-heading">
            <h3 id="wizard-name-heading">Name</h3>
            <label className="wizard-field" htmlFor="wizard-name">
              Character name
            </label>
            <input
              id="wizard-name"
              className="wizard-input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-describedby={
                nameError ? "wizard-name-hint wizard-name-error" : "wizard-name-hint"
              }
              aria-invalid={nameError}
              maxLength={40}
              placeholder="Wanderer"
            />
            <p id="wizard-name-hint" className="wizard-hint">
              Up to 32 letters, numbers, spaces, apostrophes, periods, underscores, or hyphens.
            </p>
            {nameError ? (
              <p id="wizard-name-error" className="wizard-error" role="alert">
                {nameValidation.error}
              </p>
            ) : null}
          </section>
        ) : null}

        {step === 2 ? (
          <section className="wizard-step" aria-labelledby="wizard-calling-heading">
            <h3 id="wizard-calling-heading">Calling</h3>
            <ul className="calling-list">
              {CALLING_IDS.map((id) => {
                const info = CALLINGS[id];
                const selected = calling === id;

                return (
                  <li key={id}>
                    <button
                      type="button"
                      className={`calling-card${selected ? " calling-card--selected" : ""}`}
                      aria-label={info.name}
                      aria-pressed={selected}
                      onClick={() => chooseCalling(id)}
                    >
                      <strong>{info.name}</strong>
                      <span>{info.description}</span>
                      <span className="calling-favored">
                        Favors: {info.favoredSkills.map((skill) => SKILLS[skill].name).join(", ")} ·{" "}
                        {info.favoredAbilities.map(abilityName).join(", ")}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {step === 3 && calling && abilities ? (
          <section className="wizard-step" aria-labelledby="wizard-abilities-heading">
            <h3 id="wizard-abilities-heading">Abilities</h3>
            <p className="wizard-copy">
              {CALLINGS[calling].name} starts with these baselines. Distribute{" "}
              {callingPool(calling)} points, up to {ADVANCEMENT.abilities.creationCap} per ability.
            </p>
            <div className="wizard-pool">
              <strong>
                {remaining} of {callingPool(calling)} points remaining
              </strong>
              <button
                type="button"
                className="pack-button pack-button--small"
                disabled={remaining === 0}
                onClick={() => {
                  focusNextAfterSpend.current = true;
                  setAbilities(autoSpendRemaining(calling, abilities));
                }}
              >
                Spend remaining
              </button>
            </div>
            <ul className="wizard-ability-list">
              {ABILITY_IDS.map((ability) => {
                const value = abilities[ability];
                const baseline = ADVANCEMENT.classes.callings[calling]!.baseline[ability];

                return (
                  <li key={ability} className="wizard-ability-row">
                    <span>{ABILITY_INFO[ability].name}</span>
                    <span className="wizard-ability-value">
                      {value}
                      <small> (base {baseline})</small>
                    </span>
                    <span className="wizard-ability-controls">
                      <button
                        type="button"
                        className="pack-button pack-button--small"
                        aria-label={`Decrease ${abilityName(ability)}`}
                        disabled={value <= baseline}
                        onClick={() => adjustAbility(ability, -1)}
                      >
                        −
                      </button>
                      <button
                        type="button"
                        className="pack-button pack-button--small"
                        aria-label={`Increase ${abilityName(ability)}`}
                        disabled={value >= ADVANCEMENT.abilities.creationCap || remaining <= 0}
                        onClick={() => adjustAbility(ability, 1)}
                      >
                        +
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {step === 4 && calling && abilities && nameValidation.ok ? (
          <section className="wizard-step" aria-labelledby="wizard-review-heading">
            <h3 id="wizard-review-heading">Review</h3>
            <dl className="wizard-review">
              <div>
                <dt>Name</dt>
                <dd>{nameValidation.value}</dd>
              </div>
              <div>
                <dt>Calling</dt>
                <dd>{CALLINGS[calling].name}</dd>
              </div>
              <div>
                <dt>Class</dt>
                <dd>Novice stage 1</dd>
              </div>
              <div>
                <dt>Favored skills</dt>
                <dd>
                  {CALLINGS[calling].favoredSkills.map((skill) => SKILLS[skill].name).join(", ")}
                </dd>
              </div>
              <div>
                <dt>World seed</dt>
                <dd>{seedSummary}</dd>
              </div>
            </dl>
            <ul className="wizard-review-abilities">
              {ABILITY_IDS.map((ability) => (
                <li key={ability}>
                  <span>{ABILITY_INFO[ability].name}</span>
                  <strong>{abilities[ability]}</strong>
                </li>
              ))}
            </ul>
            <label className="wizard-field" htmlFor="wizard-seed">
              World seed (optional)
            </label>
            <input
              ref={seedRef}
              id="wizard-seed"
              className="wizard-input"
              value={seedInput}
              onChange={(event) => setSeedInput(event.target.value)}
              aria-describedby={
                seedValidation.ok ? "wizard-seed-hint" : "wizard-seed-hint wizard-seed-error"
              }
              aria-invalid={!seedValidation.ok}
              inputMode="numeric"
              autoComplete="off"
              placeholder="Random"
            />
            <p id="wizard-seed-hint" className="wizard-hint">
              Leave this blank to use a random seed (the default). The seed controls world
              generation: the town, cave, sites, monsters, and loot. Enter digits only, from 0 to
              4294967295; spaces around the number are ignored.
            </p>
            {seedValidation.ok ? null : (
              <p id="wizard-seed-error" className="wizard-error" role="alert">
                {seedValidation.error}
              </p>
            )}
          </section>
        ) : null}

        <footer className="wizard-footer">
          {step > 1 ? (
            <button type="button" className="pack-button" onClick={back}>
              Back
            </button>
          ) : null}
          {step < 4 ? (
            <button
              ref={nextRef}
              type="submit"
              className="pack-button pack-button--primary"
              disabled={!canContinue}
            >
              Next
            </button>
          ) : (
            <button
              type="submit"
              className="pack-button pack-button--primary"
              disabled={!canContinue}
            >
              Start run
            </button>
          )}
        </footer>
      </form>
    </div>
  );
}
