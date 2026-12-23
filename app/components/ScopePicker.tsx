"use client";

import { useEffect } from "react";
import FormField from "./ui/FormField";
import Select from "./ui/Select";
import { Outlet, Property, ScopeType } from "../lib/api/types";
import { SCOPE_OPTIONS, SCOPE_LABEL } from "../lib/scopeText";

/**
 * "Where does this role apply?"  Whole business / one property / one outlet.
 * The second dropdown lists properties or outlets depending on the first, so the person can never
 * pick an outlet for a property by mistake.
 */
export default function ScopePicker({
  scopeType,
  scopeId,
  onChange,
  properties,
  outlets,
  error,
  label = "Where will they work?",
  allowedTypes,
}: {
  scopeType: ScopeType;
  scopeId: string;
  onChange: (type: ScopeType, id: string) => void;
  properties: Property[];
  outlets: Outlet[];
  error?: string | null;
  label?: string;
  /** Only these levels are offered (from what the server allows for the chosen role). One level = no dropdown for it. */
  allowedTypes?: ScopeType[];
}) {
  const list = scopeType === "property" ? properties : outlets;
  const noun = scopeType === "property" ? "property" : "outlet";
  const options = SCOPE_OPTIONS.filter((o) => !allowedTypes || allowedTypes.includes(o.value));
  const single = options.length === 1;
  const onlyOne = list.length === 1 ? list[0].id : "";
  useEffect(() => {
    if (allowedTypes && allowedTypes.length > 0 && !allowedTypes.includes(scopeType)) onChange(allowedTypes[0], "");
    else if (scopeType !== "tenant" && !scopeId && onlyOne) onChange(scopeType, onlyOne);
  }, [allowedTypes, scopeType, scopeId, onlyOne, onChange]);
  return (
    <div className="d-flex flex-column gap-3">
      {options.length === 0 ? (
        <div className="fv-hint" role="note">You cannot give this role anywhere. Choose a different role.</div>
      ) : single ? (
        scopeType === "tenant" && (
          <div style={{ fontSize: "0.86rem" }}>
            <span className="fw-semibold">{label}</span>{" "}
            <span style={{ color: "var(--text-secondary)" }}>{SCOPE_LABEL.tenant}: this role always covers the whole business.</span>
          </div>
        )
      ) : (
        <FormField label={label}>
          {(p) => (
            <Select
              {...p}
              value={scopeType}
              onValueChange={(v) => onChange(v as ScopeType, "")}
              options={options.map((o) => ({ value: o.value, label: o.label, description: o.description }))}
            />
          )}
        </FormField>
      )}
      {scopeType !== "tenant" && (
        <FormField label={scopeType === "property" ? "Which property?" : "Which outlet?"} required error={error}>
          {(p) => (
            <Select
              {...p}
              value={scopeId}
              onValueChange={(v) => onChange(scopeType, v)}
              placeholder={list.length ? `Choose a ${noun}` : `No ${noun} created yet`}
              disabled={list.length === 0}
              options={list.map((x) => ({ value: x.id, label: x.name }))}
            />
          )}
        </FormField>
      )}
    </div>
  );
}
