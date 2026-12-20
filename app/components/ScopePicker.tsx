"use client";

import FormField from "./ui/FormField";
import Select from "./ui/Select";
import { Outlet, Property, ScopeType } from "../lib/api/types";
import { SCOPE_OPTIONS } from "../lib/scopeText";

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
}: {
  scopeType: ScopeType;
  scopeId: string;
  onChange: (type: ScopeType, id: string) => void;
  properties: Property[];
  outlets: Outlet[];
  error?: string | null;
  label?: string;
}) {
  const list = scopeType === "property" ? properties : outlets;
  const noun = scopeType === "property" ? "property" : "outlet";
  return (
    <div className="d-flex flex-column gap-3">
      <FormField label={label}>
        {(p) => (
          <Select
            {...p}
            value={scopeType}
            onValueChange={(v) => onChange(v as ScopeType, "")}
            options={SCOPE_OPTIONS.map((o) => ({ value: o.value, label: o.label, description: o.description }))}
          />
        )}
      </FormField>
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
