import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useId, useRef } from "react";
import { type ApiError, useSave } from "./api";
import { hearts } from "./hearts";
import { say, Toast } from "./toast";

/** The message bar. An open dialog shows its own copy, as it covers and blocks the page's. */
export function Notice() {
  const { mutate } = useSave();
  return (
    <Toast
      onUndo={(token) => mutate({ method: "POST", path: `/undo/${token}` }, {
        onSuccess: () => say("It's back"), onError: (error) => say(error.message),
      })}
    />
  );
}

export function Dialog(props: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        if (e.target === ref.current) {
          e.preventDefault();
          props.onClose();
        }
      }}
    >
      <header className="dialog-head">
        <h2 id={id}>{props.title}</h2>
        <button type="button" className="icon-button" aria-label="Close" onClick={props.onClose}>
          <X size={18} />
        </button>
      </header>
      {props.children}
      <Notice />
    </dialog>
  );
}

export function Form(props: {
  onSubmit: () => void;
  submit: string;
  busy: boolean;
  error?: ApiError | null;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        props.onSubmit();
      }}
    >
      {props.children}
      <ErrorText error={props.error} />
      <div className="form-actions">
        {props.extra}
        <button className="button primary" disabled={props.busy}>{props.submit}</button>
      </div>
    </form>
  );
}

export function Field(props: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{props.label}</span>
      {props.children}
      {props.hint && <small>{props.hint}</small>}
    </label>
  );
}

export const ErrorText = ({ error }: { error?: ApiError | null }) =>
  error ? <p className="error" role="alert">{error.message}</p> : null;

export function Check(props: { checked: boolean; label: string; disabled?: boolean; onChange: () => void }) {
  return (
    <input
      type="checkbox"
      className="check"
      aria-label={props.label}
      checked={props.checked}
      disabled={props.disabled}
      onChange={(e) => {
        if (e.target.checked && e.target.closest("li")) hearts(e.target);
        props.onChange();
      }}
    />
  );
}

export function Choice<T extends string>(props: {
  legend: string;
  value: T;
  options: { value: T; label: string; hint?: string }[];
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="choice">
      <legend>{props.legend}</legend>
      {props.options.map((o) => (
        <label key={o.value}>
          <input type="radio" name={name} checked={props.value === o.value} onChange={() => props.onChange(o.value)} />
          <span>{o.label}{o.hint && <small>{o.hint}</small>}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Deletes right away; the message that follows offers Undo. */
export function DeleteButton(props: { label?: string; busy?: boolean; onDelete: () => void }) {
  return (
    <button
      type="button"
      className="button danger"
      disabled={props.busy}
      onClick={props.onDelete}
    >
      {props.label ?? "Delete"}
    </button>
  );
}

/** Back and forward arrows around a title. The arrows never move, however long the title is. */
export function Stepper(props: { unit: string; lastReached?: boolean; onStep: (by: 1 | -1) => void; children: ReactNode }) {
  return (
    <div className="stepper">
      <button className="icon-button" aria-label={`Previous ${props.unit}`} onClick={() => props.onStep(-1)}><ChevronLeft /></button>
      {props.children}
      <button className="icon-button" aria-label={`Next ${props.unit}`} disabled={props.lastReached} onClick={() => props.onStep(1)}><ChevronRight /></button>
    </div>
  );
}
