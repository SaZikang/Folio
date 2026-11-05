"use client";

import { useId, useRef, useState, useEffect, type ReactNode } from "react";
import * as Select from "@radix-ui/react-select";
import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown, ChevronUp, Plus, Search } from "lucide-react";

export type Choice = {
  value: string;
  label: string;
  description?: string;
  icon?: ReactNode;
};
const emptyValue = "__folio_empty_choice__";

export function SelectField({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  name,
  disabled,
  className = "",
}: {
  label: string;
  options: Choice[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  name?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [local, setLocal] = useState(defaultValue ?? options[0]?.value ?? "");
  const [open, setOpen] = useState(false);
  const [container, setContainer] = useState<HTMLElement>();
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = value ?? local;
  const option = options.find((item) => item.value === selected);
  return (
    <>
      {name && (
        <input type="hidden" name={name} value={selected} disabled={disabled} />
      )}
      <Select.Root
        value={selected || emptyValue}
        open={open}
        disabled={disabled}
        onOpenChange={(next) => {
          if (next)
            setContainer(trigger.current?.closest("dialog") ?? undefined);
          setOpen(next);
        }}
        onValueChange={(next) => {
          const actual = next === emptyValue ? "" : next;
          setLocal(actual);
          onValueChange?.(actual);
        }}
      >
        <Select.Trigger
          ref={trigger}
          aria-label={label}
          className={`select-trigger ${className}`}
        >
          <span className="select-value">
            {option?.icon}
            <Select.Value>{option?.label || "Choose an option"}</Select.Value>
          </span>
          <Select.Icon>
            <ChevronDown size={16} />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal container={container}>
          <Select.Content
            position="popper"
            sideOffset={6}
            collisionPadding={12}
            className="select-menu"
            onEscapeKeyDown={(e) => e.stopPropagation()}
          >
            <Select.ScrollUpButton className="select-scroll">
              <ChevronUp size={15} />
            </Select.ScrollUpButton>
            <Select.Viewport className="select-viewport">
              {options.map((item) => (
                <Select.Item
                  key={item.value}
                  value={item.value || emptyValue}
                  textValue={item.label}
                  className="select-option"
                >
                  {item.icon && (
                    <span className="choice-icon">{item.icon}</span>
                  )}
                  <span className="choice-copy">
                    <Select.ItemText>{item.label}</Select.ItemText>
                    {item.description && <small>{item.description}</small>}
                  </span>
                  <Select.ItemIndicator className="choice-check">
                    <Check size={16} />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
            <Select.ScrollDownButton className="select-scroll">
              <ChevronDown size={15} />
            </Select.ScrollDownButton>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </>
  );
}

export function Combobox({
  label,
  value,
  onValueChange,
  options,
  onChoose,
  name,
  required,
  placeholder,
  filter = false,
  creatable = false,
  loading = false,
  error = "",
  hint,
  emptyMessage = "No matches found.",
  onRetry,
  searchIcon = false,
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: Choice[];
  onChoose?: (option: Choice) => void;
  name?: string;
  required?: boolean;
  placeholder?: string;
  filter?: boolean;
  creatable?: boolean;
  loading?: boolean;
  error?: string;
  hint?: string;
  emptyMessage?: string;
  onRetry?: () => void;
  searchIcon?: boolean;
}) {
  const id = useId();
  const anchor = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const choosing = useRef(false);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false),
    [active, setActive] = useState(-1),
    [filtering, setFiltering] = useState(false);
  const [container, setContainer] = useState<HTMLElement>();
  const filtered =
    filter && filtering
      ? options.filter((o) =>
          o.label.toLowerCase().includes(value.trim().toLowerCase()),
        )
      : options;
  const canCreate =
    creatable &&
    !!value.trim() &&
    !options.some((o) => o.value.toLowerCase() === value.trim().toLowerCase());
  const choices = canCreate
    ? [
        ...filtered,
        {
          value: value.trim(),
          label: value.trim(),
          description: "Create category",
          icon: <Plus size={16} />,
        },
      ]
    : filtered;
  function changeOpen(next: boolean) {
    if (next) setContainer(anchor.current?.closest("dialog") ?? undefined);
    setOpen(next);
    setActive(-1);
  }
  function choose(option: Choice) {
    onValueChange(option.value);
    onChoose?.(option);
    setFiltering(false);
    setOpen(false);
    setActive(-1);
    choosing.current = true;
    input.current?.focus();
    choosing.current = false;
  }
  useEffect(() => {
    list.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    <Popover.Root open={open} onOpenChange={changeOpen}>
      <Popover.Anchor asChild>
        <div
          ref={anchor}
          className={`combobox-field ${searchIcon ? "with-search-icon" : ""}`}
        >
          {searchIcon && (
            <Search
              size={17}
              aria-hidden="true"
              className="combobox-search-icon"
            />
          )}
          <input
            ref={input}
            aria-label={label}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={
              open && !loading && !error ? `${id}-list` : undefined
            }
            aria-activedescendant={
              open && !loading && !error && choices[active]
                ? `${id}-${active}`
                : undefined
            }
            aria-describedby={hint ? `${id}-hint` : undefined}
            autoComplete="off"
            spellCheck={false}
            name={name}
            required={required}
            placeholder={placeholder}
            value={value}
            onFocus={() => {
              if (!choosing.current) changeOpen(true);
            }}
            onChange={(e) => {
              onValueChange(e.target.value);
              setFiltering(true);
              changeOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                if (!open) changeOpen(true);
                setActive((i) =>
                  choices.length
                    ? i < 0
                      ? e.key === "ArrowDown"
                        ? 0
                        : choices.length - 1
                      : (i +
                          (e.key === "ArrowDown" ? 1 : -1) +
                          choices.length) %
                        choices.length
                    : -1,
                );
              } else if (e.key === "Enter" && open) {
                e.preventDefault();
                if (choices[active]) choose(choices[active]);
                else {
                  setOpen(false);
                  setActive(-1);
                }
              } else if (e.key === "Escape" && open) {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
                setActive(-1);
              } else if (e.key === "Tab") setOpen(false);
            }}
          />
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Show ${label.toLowerCase()} options`}
            className="combobox-chevron"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setFiltering(false);
              changeOpen(!open);
              input.current?.focus();
            }}
          >
            <ChevronDown size={16} />
          </button>
        </div>
      </Popover.Anchor>
      {hint && (
        <small className="field-hint" id={`${id}-hint`}>
          {hint}
        </small>
      )}
      <Popover.Portal container={container}>
        <Popover.Content
          role="presentation"
          className="combobox-menu"
          sideOffset={6}
          collisionPadding={12}
          align="start"
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
          }}
          onInteractOutside={(e) => {
            if (anchor.current?.contains(e.target as Node)) e.preventDefault();
          }}
        >
          {loading ? (
            <div
              className="suggestion-loading"
              role="status"
              aria-label="Searching"
            >
              <i />
              <i />
              <i />
              <span>Searching…</span>
            </div>
          ) : error ? (
            <div className="suggestion-message" role="alert">
              <p>{error}</p>
              {onRetry && (
                <button type="button" onClick={onRetry}>
                  Retry search
                </button>
              )}
            </div>
          ) : (
            <div
              ref={list}
              id={`${id}-list`}
              role="listbox"
              aria-label={`${label} suggestions`}
              className="combobox-options"
            >
              {choices.map((option, index) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={option.value === value}
                  id={`${id}-${index}`}
                  data-index={index}
                  data-active={index === active}
                  tabIndex={-1}
                  key={option.value}
                  className="select-option"
                  onMouseDown={(e) => e.preventDefault()}
                  onPointerMove={() => setActive(index)}
                  onClick={() => choose(option)}
                >
                  {option.icon && (
                    <span className="choice-icon">{option.icon}</span>
                  )}
                  <span className="choice-copy">
                    <span>{option.label}</span>
                    {option.description && <small>{option.description}</small>}
                  </span>
                  {option.value === value && (
                    <Check size={16} className="choice-check" />
                  )}
                </button>
              ))}
              {!choices.length && (
                <p className="suggestion-message">{emptyMessage}</p>
              )}
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function CategoryField({
  options,
  defaultValue = "Other",
  name = "category",
}: {
  options: string[];
  defaultValue?: string;
  name?: string;
}) {
  const [value, setValue] = useState(defaultValue);
  return (
    <Combobox
      label="Category"
      name={name}
      value={value}
      onValueChange={setValue}
      options={options.map((c) => ({ value: c, label: c }))}
      filter
      creatable
      required
      placeholder="Choose or create a category"
    />
  );
}

export function currencyChoices(currencies: string[]): Choice[] {
  const names = new Intl.DisplayNames(["en"], { type: "currency" });
  return currencies.map((c) => ({
    value: c,
    label: c,
    description: names.of(c) || c,
  }));
}
export const transactionChoices: Choice[] = [
  { value: "expense", label: "Expense", description: "Money going out" },
  { value: "income", label: "Income", description: "Money coming in" },
];
