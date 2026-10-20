import React from "react";
import useCaseInsensitiveTranslation from "../../../hooks/useCaseInsensitiveTranslation";
import { WIZARD_STEPS, STEP } from "../importMappingUtils";

const WizardStepper = ({ current, onJump, maxReached }) => {
  const { t } = useCaseInsensitiveTranslation();
  const visible = WIZARD_STEPS.filter((s) => s.id !== STEP.RESULT || current === STEP.RESULT);
  return (
    <ol className="im-stepper">
      {visible.map((step, index) => {
        const active = step.id === current;
        const done = maxReached && WIZARD_STEPS.findIndex((s) => s.id === step.id) <
          WIZARD_STEPS.findIndex((s) => s.id === current);
        const clickable =
          typeof onJump === "function" &&
          maxReached &&
          WIZARD_STEPS.findIndex((s) => s.id === step.id) <=
            WIZARD_STEPS.findIndex((s) => s.id === maxReached);
        return (
          <li
            key={step.id}
            className={`im-stepper__item ${active ? "is-active" : ""} ${done ? "is-done" : ""}`}
          >
            <button
              type="button"
              className="im-stepper__btn"
              disabled={!clickable || active}
              onClick={() => onJump(step.id)}
            >
              <span className="im-stepper__num">{index + 1}</span>
              <span className="im-stepper__label">{t(step.label)}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
};

export default WizardStepper;
