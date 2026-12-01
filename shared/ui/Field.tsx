import { cloneElement, type ReactElement } from "react";

export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactElement<{ id?: string; "aria-describedby"?: string }>;
}) {
  const id = children.props.id;
  const control =
    error && id
      ? cloneElement(children, { "aria-describedby": `${id}-error` })
      : children;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {control}
      {error && (
        <span
          id={id ? `${id}-error` : undefined}
          className="field-error"
          role="alert"
        >
          {error}
        </span>
      )}
    </div>
  );
}
