import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import DashboardIcon from "./DashboardIcon";

const maxTitleLength = 200;

// A small modal that edits only a plan's name. It stays open with the typed name after a failure.
export default function PlanRenameDialog({ title, saving, errorKey, onSave, onClose }) {
  const { t } = useTranslation();
  const tx = (key, options) => t(`nutritionPlans.${key}`, options);
  const titleId = useId();
  const hintId = useId();
  const inputId = useId();
  const errorId = useId();
  const dialog = useRef(null);
  const input = useRef(null);
  const [value, setValue] = useState(title);
  const [empty, setEmpty] = useState(false);
  const error = empty ? "nameRequired" : errorKey;

  useEffect(() => {
    const previous = document.activeElement;
    input.current?.focus();
    input.current?.select();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);

  function onKeyDown(event) {
    if (event.key === "Escape" && !saving) {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...dialog.current.querySelectorAll("input, button")].filter((element) => !element.disabled);
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function submit(event) {
    event.preventDefault();
    const next = [...value.trim()].slice(0, maxTitleLength).join("").trim();
    if (!next) {
      setEmpty(true);
      input.current?.focus();
      return;
    }
    onSave(next);
  }

  return (
    // The backdrop is presentational: clicking outside is a mouse shortcut for the close
    // button and the Escape key, which keyboard and screen reader users already have.
    <div className="hl-dialog-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose();
    }}>
      <div ref={dialog} className="hl-dialog plan-rename-dialog" role="dialog" aria-modal="true"
        aria-labelledby={titleId} aria-describedby={hintId} onKeyDown={onKeyDown}>
        <header className="hl-dialog-header">
          <div>
            <h2 id={titleId}>{tx("renameTitle")}</h2>
            <p id={hintId}>{tx("renameHint")}</p>
          </div>
          <button type="button" className="hl-icon-btn hl-dialog-close" aria-label={tx("renameClose")}
            onClick={onClose} disabled={saving}>
            <DashboardIcon name="x" />
          </button>
        </header>
        <form className="hl-dialog-body" onSubmit={submit} noValidate aria-busy={saving}>
          <div className="form-group">
            <label className="form-label" htmlFor={inputId}>{tx("nameLabel")}</label>
            <input ref={input} id={inputId} className="form-input" value={value} maxLength={maxTitleLength}
              disabled={saving} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined}
              onChange={(event) => {
                setValue(event.target.value);
                setEmpty(false);
              }} />
            {error && <span id={errorId} className="error-message" role="alert">{tx(error)}</span>}
          </div>
          <div className="hl-dialog-footer">
            <button type="button" className="hl-btn hl-btn-secondary" disabled={saving} onClick={onClose}>
              {tx("renameCancel")}
            </button>
            <button type="submit" className="hl-btn hl-btn-primary" disabled={saving}>
              <DashboardIcon name="check" />{tx("renameSave")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
