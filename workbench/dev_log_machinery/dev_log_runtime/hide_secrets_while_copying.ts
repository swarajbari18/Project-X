import { AsyncLocalStorage } from "async_hooks";

/**
 * DL30: no secret enters a line. Hiding happens while the copy is made.
 *
 * A field name is a secret name when its lowercased text, with `-` read as `_`, equals a name in
 * the profile's list or ends with `_` followed by one. A name the program lists in
 * `names_that_are_not_secrets` is not a secret name, by exact match only.
 *
 * A value that looks like a key is hidden whatever its field name: text starting `sk-`,
 * `sk_live_`, `sk_test_`, `rk_live_`, `pk_live_`, `ghp_`, `gho_`, `github_pat_`, `xoxb-` or
 * `xoxp-`; `AKIA` followed by 16 capital letters or digits; `AIza`; `eyJ` followed by two dots;
 * or an Authorization value starting `Bearer` or `Basic`.
 *
 * While a recording opens, the runtime collects the program's own secret values from `env` and
 * keeps them in memory for that recording only. Before a text is stored it is compared, as a
 * substring, with each value in four forms: the value, its URI encoding, standard base64 of its
 * UTF-8 bytes, and base64url of the same bytes without the trailing `=`.
 */

export type SecretHidingSettingsForOneRecording = {
  known_secret_field_names_for_redaction: string[];
  names_that_are_not_secrets: string[];
};

type SecretScope = {
  secret_field_names: string[];
  names_that_are_not_secrets: Set<string>;
  secret_values: Set<string>;
};

/**
 * The fault a gate row switches on to prove its check: hiding is the real one, with one law
 * broken on purpose. Only a gate row calls the switch; a watched run never does.
 */
export type HidingFaultForOneGateRow =
  | "none"
  | "let_the_failure_escape"
  | "match_safe_names_by_suffix";

let hiding_fault_for_the_gate_row: HidingFaultForOneGateRow = "none";

export function switch_the_hiding_fault_for_one_gate_row(fault: HidingFaultForOneGateRow): void {
  hiding_fault_for_the_gate_row = fault;
}

const secretScopeStorage = new AsyncLocalStorage<SecretScope>();

const KEY_SHAPE_STARTS = [
  "sk-",
  "sk_live_",
  "sk_test_",
  "rk_live_",
  "pk_live_",
  "ghp_",
  "gho_",
  "github_pat_",
  "xoxb-",
  "xoxp-",
];

function base64_of_utf8_text(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function base64url_without_trailing_equals(text: string): string {
  return base64_of_utf8_text(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function every_form_a_secret_value_may_travel_in(value: string): string[] {
  const forms = new Set<string>([value]);
  try {
    forms.add(encodeURIComponent(value));
  } catch {
    // A value that cannot be encoded has no encoded form.
  }
  try {
    const standard = base64_of_utf8_text(value);
    forms.add(standard);
    forms.add(standard.replace(/=+$/, ""));
    forms.add(base64url_without_trailing_equals(value));
  } catch {
    // A value that cannot be encoded has no base64 form.
  }
  return [...forms].filter((form) => form.length > 0);
}

function collect_secret_values_from_env(env: unknown, into: Set<string>): void {
  if (!env || typeof env !== "object") {
    return;
  }
  const keep = (value: unknown) => {
    if (typeof value === "string" && value.length >= 8) {
      for (const form of every_form_a_secret_value_may_travel_in(value)) {
        into.add(form);
      }
    }
  };
  for (const value of Object.values(env as Record<string, unknown>)) {
    keep(value);
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const prototype = Object.getPrototypeOf(value);
      if (prototype === Object.prototype || prototype === null) {
        for (const inner of Object.values(value as Record<string, unknown>)) {
          keep(inner);
        }
      }
    }
  }
}

/**
 * Opens one recording's secret scope: the profile's secret field names, the program's safe
 * names, and the secret values of its `env`. The scope is closed when `work` returns.
 */
export function run_with_secret_hiding_for_one_recording<T>(
  env: unknown,
  settings: SecretHidingSettingsForOneRecording,
  work: () => T,
): T {
  const secret_values = new Set<string>();
  collect_secret_values_from_env(env, secret_values);
  const scope: SecretScope = {
    secret_field_names: [...settings.known_secret_field_names_for_redaction],
    names_that_are_not_secrets: new Set(settings.names_that_are_not_secrets),
    secret_values,
  };
  return secretScopeStorage.run(scope, work);
}

function whether_the_field_name_is_a_secret_name(field_name: string): boolean {
  const scope = secretScopeStorage.getStore();
  if (!scope || !field_name) {
    return false;
  }
  if (hiding_fault_for_the_gate_row === "match_safe_names_by_suffix") {
    for (const safe_name of scope.names_that_are_not_secrets) {
      if (field_name.endsWith(safe_name)) {
        return false;
      }
    }
  } else if (scope.names_that_are_not_secrets.has(field_name)) {
    return false;
  }
  const normalized = field_name.toLowerCase().replace(/-/g, "_");
  return scope.secret_field_names.some(
    (secret_name) => normalized === secret_name || normalized.endsWith(`_${secret_name}`),
  );
}

function whether_the_text_looks_like_a_key(text: string, field_name: string): boolean {
  // A key shape is found anywhere in the text: a key inside a sentence is still a key.
  if (KEY_SHAPE_STARTS.some((start) => text.includes(start))) {
    return true;
  }
  if (/AKIA[A-Z0-9]{16}/.test(text)) {
    return true;
  }
  if (text.includes("AIza")) {
    return true;
  }
  if (/eyJ[^.]*\.[^.]*\.[^.]*/.test(text)) {
    return true;
  }
  if (
    field_name.toLowerCase() === "authorization" &&
    (text.startsWith("Bearer") || text.startsWith("Basic"))
  ) {
    return true;
  }
  return false;
}

function whether_the_text_holds_one_of_the_programs_secret_values(text: string): boolean {
  const scope = secretScopeStorage.getStore();
  if (!scope) {
    return false;
  }
  for (const secret of scope.secret_values) {
    if (secret && text.includes(secret)) {
      return true;
    }
  }
  return false;
}

function remember_a_value_hidden_here_as_a_secret_of_the_program(value: string): void {
  const scope = secretScopeStorage.getStore();
  if (!scope || !value) {
    return;
  }
  for (const form of every_form_a_secret_value_may_travel_in(value)) {
    scope.secret_values.add(form);
  }
}

/**
 * Hides one text before it is copied into a line. `field_name` is the name it is held under,
 * when it has one. Never throws: if hiding fails, the whole value is hidden.
 */
export function hide_secrets_while_copying(text: string, field_name = ""): string {
  try {
    if (whether_the_field_name_is_a_secret_name(field_name)) {
      remember_a_value_hidden_here_as_a_secret_of_the_program(text);
      return `[hidden: ${field_name}]`;
    }
    if (whether_the_text_looks_like_a_key(text, field_name)) {
      remember_a_value_hidden_here_as_a_secret_of_the_program(text);
      return "[hidden: looks like a key]";
    }
    if (whether_the_text_holds_one_of_the_programs_secret_values(text)) {
      return "[hidden: looks like a key]";
    }
    return text;
  } catch (error) {
    if (hiding_fault_for_the_gate_row === "let_the_failure_escape") {
      throw error;
    }
    return "[not shown: hiding failed]";
  }
}
