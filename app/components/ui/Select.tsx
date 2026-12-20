"use client";

import {
  Children,
  CSSProperties,
  ReactNode,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { FaCheck, FaChevronDown, FaSearch } from "react-icons/fa";
import { layers } from "../../lib/layers";

export interface SelectOption {
  value: string;
  label: string;
  /** Second line under the label (for example what a role can do). */
  description?: string;
  disabled?: boolean;
}

export interface SelectProps {
  value: string;
  /** Called with the new value. */
  onValueChange?: (value: string) => void;
  /** Same shape as a native select's onChange, so older code keeps working: `(e) => set(e.target.value)`. */
  onChange?: (e: { target: { value: string; name?: string } }) => void;
  /** Give options here, or as `<option>` children. */
  options?: SelectOption[];
  children?: ReactNode;
  placeholder?: string;
  disabled?: boolean;
  /** Search box inside the list. Default: shown automatically when there are more than 8 options. */
  searchable?: boolean;
  size?: "sm" | "md";
  className?: string;
  style?: CSSProperties;
  id?: string;
  name?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-required"?: boolean | "true" | "false";
}

function textOf(node: ReactNode): string {
  return Children.toArray(node)
    .map((c) => (typeof c === "string" || typeof c === "number" ? String(c) : ""))
    .join("");
}

function optionsFromChildren(children: ReactNode): SelectOption[] {
  const out: SelectOption[] = [];
  Children.toArray(children).forEach((child) => {
    if (!isValidElement(child)) return;
    const props = child.props as {
      value?: string | number;
      children?: ReactNode;
      disabled?: boolean;
      "data-description"?: string;
    };
    if (child.type === "option") {
      const label = textOf(props.children);
      out.push({ value: String(props.value ?? label), label, disabled: props.disabled, description: props["data-description"] });
    } else if (child.type === "optgroup" || (child.type as unknown) === Symbol.for("react.fragment")) {
      out.push(...optionsFromChildren(props.children));
    }
  });
  return out;
}

/**
 * Our own dropdown. Looks the same in every browser, works with keyboard and screen readers,
 * can show a description under each option and a search box, and is never cut off by a modal.
 *   <Select value={role} onValueChange={setRole} options={[{ value: "c", label: "Cashier", description: "Takes payments" }]} />
 * or with plain <option> children, like a normal select.
 */
export default function Select({
  value,
  onValueChange,
  onChange,
  options: optionsProp,
  children,
  placeholder = "Select...",
  disabled = false,
  searchable,
  size = "md",
  className = "",
  style,
  id,
  name,
  ...aria
}: SelectProps) {
  const autoId = useId();
  const listId = `${autoId}-list`;
  const options = useMemo(() => optionsProp ?? optionsFromChildren(children), [optionsProp, children]);
  const selected = options.find((o) => o.value === value);
  // An option with an empty value ("Select role") acts as the placeholder.
  const showAsPlaceholder = !selected || selected.value === "";
  const hasSearch = searchable ?? options.length > 8;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number; z: number } | null>(
    null
  );

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const tokenRef = useRef<symbol>(Symbol("select"));
  const typeahead = useRef({ text: "", at: 0 });

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => `${o.label} ${o.description ?? ""}`.toLowerCase().includes(q));
  }, [options, query]);

  const commit = useCallback(
    (v: string) => {
      onValueChange?.(v);
      onChange?.({ target: { value: v, name } });
    },
    [onValueChange, onChange, name]
  );

  const close = useCallback((refocus = true) => {
    setOpen(false);
    setQuery("");
    if (refocus) triggerRef.current?.focus();
  }, []);

  const place = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const flip = below < 220 && above > below;
    const width = Math.max(r.width, 200);
    const left = Math.min(Math.max(8, r.left), Math.max(8, window.innerWidth - width - 8));
    setPos({
      left,
      width,
      ...(flip ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }),
      maxHeight: Math.max(140, Math.min(340, flip ? above : below)),
      z: 1100 + layers.size() * 10,
    });
  }, []);

  const openList = useCallback(() => {
    if (disabled) return;
    const idx = Math.max(
      0,
      options.findIndex((o) => o.value === value)
    );
    setActive(idx);
    setQuery("");
    place();
    setOpen(true);
  }, [disabled, options, value, place]);

  // While open: be the top layer, handle the keyboard, close on outside click / scroll / resize.
  useEffect(() => {
    if (!open) return;
    const token = tokenRef.current;
    layers.push(token);

    const move = (from: number, dir: 1 | -1) => {
      if (visible.length === 0) return 0;
      let i = from;
      for (let n = 0; n < visible.length; n++) {
        i = (i + dir + visible.length) % visible.length;
        if (!visible[i].disabled) return i;
      }
      return from;
    };

    const onKey = (e: KeyboardEvent) => {
      if (!layers.isTop(token)) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActive((a) => move(a, 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActive((a) => move(a, -1));
      } else if (e.key === "Home") {
        e.preventDefault();
        setActive(move(-1, 1));
      } else if (e.key === "End") {
        e.preventDefault();
        setActive(move(visible.length, -1));
      } else if (e.key === "Enter" || (e.key === " " && !hasSearch)) {
        e.preventDefault();
        const o = visible[active];
        if (o && !o.disabled) {
          commit(o.value);
          close();
        }
      } else if (e.key === "Tab") {
        close(false);
      } else if (!hasSearch && e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        const now = Date.now();
        const t = typeahead.current;
        t.text = now - t.at > 700 ? e.key.toLowerCase() : t.text + e.key.toLowerCase();
        t.at = now;
        const hit = visible.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(t.text));
        if (hit >= 0) setActive(hit);
      }
    };
    const onPointer = (e: PointerEvent) => {
      const t = e.target as Node;
      if (popRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      close(false);
    };
    const openedAt = Date.now();
    const onMoveAway = (e: Event) => {
      if (e.target instanceof Node && popRef.current?.contains(e.target)) return;
      // The browser can still be finishing a scroll that brought the field into view.
      if (e.type === "scroll" && Date.now() - openedAt < 250) return;
      close(false);
    };

    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("scroll", onMoveAway, true);
    window.addEventListener("resize", onMoveAway);
    const focusId = setTimeout(() => searchRef.current?.focus(), 20);
    return () => {
      clearTimeout(focusId);
      layers.remove(token);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("scroll", onMoveAway, true);
      window.removeEventListener("resize", onMoveAway);
    };
  }, [open, visible, active, hasSearch, commit, close]);

  // Keep the highlighted option in view.
  useEffect(() => {
    if (!open) return;
    document.getElementById(`${autoId}-opt-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, autoId]);

  const activeId = open && visible[active] ? `${autoId}-opt-${active}` : undefined;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={activeId}
        disabled={disabled}
        className={`fv-select ${size === "sm" ? "fv-select-sm" : ""} ${className}`}
        style={style}
        onClick={() => (open ? close() : openList())}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            openList();
          }
        }}
        {...aria}
      >
        <span className={`fv-select-value ${showAsPlaceholder ? "is-placeholder" : ""}`}>
          {showAsPlaceholder ? selected?.label || placeholder : selected?.label}
        </span>
        <FaChevronDown size={11} className="fv-select-chevron" aria-hidden="true" />
      </button>

      {open &&
        pos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popRef}
            className="fv-select-pop"
            style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight, zIndex: pos.z }}
          >
            {hasSearch && (
              <div className="fv-select-search">
                <FaSearch size={11} aria-hidden="true" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(0);
                  }}
                  placeholder="Search..."
                  aria-label="Search options"
                  aria-controls={listId}
                  aria-activedescendant={activeId}
                  autoComplete="off"
                />
              </div>
            )}
            <ul id={listId} role="listbox" className="fv-select-list">
              {visible.length === 0 && <li className="fv-select-empty">Nothing found</li>}
              {visible.map((o, i) => (
                <li
                  key={o.value + i}
                  id={`${autoId}-opt-${i}`}
                  role="option"
                  aria-selected={o.value === value}
                  aria-disabled={o.disabled || undefined}
                  className={`fv-select-opt ${i === active ? "is-active" : ""} ${o.value === value ? "is-selected" : ""} ${
                    o.value === "" ? "is-empty-choice" : ""
                  }`}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (o.disabled) return;
                    commit(o.value);
                    close();
                  }}
                >
                  <span className="fv-select-opt-text">
                    <span className="fv-select-opt-label">{o.label}</span>
                    {o.description && <span className="fv-select-opt-desc">{o.description}</span>}
                  </span>
                  {o.value === value && o.value !== "" && <FaCheck size={11} aria-hidden="true" />}
                </li>
              ))}
            </ul>
          </div>,
          document.body
        )}
    </>
  );
}
