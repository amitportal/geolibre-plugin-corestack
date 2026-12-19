/**
 * Pure DOM & SVG element builders — zero HTML string injection (`innerHTML` is never used).
 */

const SVG_NS = "http://www.w3.org/2000/svg";

export type DomChild = Node | string | number | null | undefined | false;

export interface ElementProps {
  className?: string;
  id?: string;
  title?: string;
  text?: string;
  type?: string;
  value?: string;
  placeholder?: string;
  disabled?: boolean;
  checked?: boolean;
  min?: string | number;
  max?: string | number;
  step?: string | number;
  attrs?: Record<string, string | number | boolean | undefined>;
  style?: Partial<CSSStyleDeclaration>;
  onClick?: (event: MouseEvent) => void;
  onChange?: (event: Event) => void;
  onInput?: (event: Event) => void;
  onSubmit?: (event: SubmitEvent) => void;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: ElementProps,
  ...children: DomChild[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props) {
    if (props.className) node.className = props.className;
    if (props.id) node.id = props.id;
    if (props.title) node.title = props.title;
    if (props.text !== undefined) node.textContent = props.text;
    if (props.type !== undefined && "type" in node) {
      (node as HTMLInputElement).type = props.type;
    }
    if (props.value !== undefined && "value" in node) {
      (node as HTMLInputElement).value = props.value;
    }
    if (props.placeholder !== undefined && "placeholder" in node) {
      (node as HTMLInputElement).placeholder = props.placeholder;
    }
    if (props.disabled !== undefined && "disabled" in node) {
      (node as HTMLButtonElement).disabled = props.disabled;
    }
    if (props.checked !== undefined && "checked" in node) {
      (node as HTMLInputElement).checked = props.checked;
    }
    if (props.min !== undefined && "min" in node) {
      (node as HTMLInputElement).min = String(props.min);
    }
    if (props.max !== undefined && "max" in node) {
      (node as HTMLInputElement).max = String(props.max);
    }
    if (props.step !== undefined && "step" in node) {
      (node as HTMLInputElement).step = String(props.step);
    }
    if (props.attrs) {
      for (const [k, v] of Object.entries(props.attrs)) {
        if (v !== undefined && v !== false) {
          node.setAttribute(k, v === true ? "" : String(v));
        }
      }
    }
    if (props.style) {
      Object.assign(node.style, props.style);
    }
    if (props.onClick) node.addEventListener("click", props.onClick as EventListener);
    if (props.onChange) node.addEventListener("change", props.onChange);
    if (props.onInput) node.addEventListener("input", props.onInput);
    if (props.onSubmit) node.addEventListener("submit", props.onSubmit as EventListener);
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.append(typeof child === "string" || typeof child === "number" ? String(child) : child);
  }
  return node;
}

export function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string | number | undefined>,
  ...children: Array<SVGElement | string | null | undefined | false>
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined) node.setAttribute(k, String(v));
    }
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (typeof child === "string") {
      node.appendChild(document.createTextNode(child));
    } else {
      node.appendChild(child);
    }
  }
  return node;
}

export function clearEl(node: Element): void {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

export function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).then(
      () => true,
      () => false,
    );
  }
  return Promise.resolve(false);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function titleCaseSlug(slug: string): string {
  return slug
    .replace(/[_-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}
