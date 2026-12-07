import React, { useEffect, useRef, useState } from "react";
import { readingError, slots } from "../shared/journal";
import { api } from "./api";

export function Editor({ initial, today, onClose, onSave }) {
  const dialog = useRef(null);
  const [form, setForm] = useState(initial);
  const [remove, setRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  function change(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
    setError("");
  }
  async function submit(e) {
    e.preventDefault();
    const payload = {
      ...form,
      value: form.value === "" ? "" : Number(form.value),
    };
    const issue = !remove && readingError(payload, today);
    if (issue) {
      setError(issue);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const path = "/readings" + (initial.id ? "/" + initial.id : "");
      await api(
        path,
        remove ? "DELETE" : initial.id ? "PUT" : "POST",
        remove ? undefined : payload,
      );
      onSave(
        remove ? initial.day : form.day,
        remove ? "Reading deleted." : "Reading saved.",
      );
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="editor-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <form onSubmit={submit} noValidate>
        <h2 id="editor-title">
          {remove
            ? "Delete reading?"
            : initial.id
              ? "Edit reading"
              : "Add reading"}
        </h2>
        {remove ? (
          <p>
            Delete the {slots[initial.slot]} reading of {initial.value} mg/dl on{" "}
            {initial.day}?
          </p>
        ) : (
          <>
            <label>
              Date
              <input
                type="date"
                name="day"
                value={form.day}
                onChange={change}
                max={today}
                required
              />
            </label>
            <label>
              Time slot
              <select name="slot" value={form.slot} onChange={change}>
                {Object.entries(slots).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Glucose value (mg/dl)
              <input
                name="value"
                type="number"
                inputMode="numeric"
                value={form.value}
                onChange={change}
                min="40"
                max="600"
                step="1"
                required
              />
            </label>
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button disabled={busy} type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : remove ? "Delete reading" : "Save reading"}
          </button>
        </div>
        {initial.id && !remove && (
          <button
            type="button"
            className="link danger"
            disabled={busy}
            onClick={() => {
              setRemove(true);
              setError("");
            }}
          >
            Delete reading
          </button>
        )}
      </form>
    </dialog>
  );
}
