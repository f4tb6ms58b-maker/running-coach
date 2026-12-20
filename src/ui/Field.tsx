import { type ReactNode, useId } from "react";

interface Props {
  label: string;
  children: ReactNode;
  hint?: string;
  /** A set of buttons rather than one input: a labelled group, so tapping the label selects nothing. */
  group?: boolean;
}

export function Field({ label, children, hint, group }: Props) {
  const id = useId();
  if (group) {
    return (
      <div className="field" role="group" aria-labelledby={id}>
        <span className="field-label" id={id}>{label}</span>
        {children}
        {hint && <span className="field-hint">{hint}</span>}
      </div>
    );
  }
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}
