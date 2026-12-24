import type { Locale } from "./locales";
import { loadLocalizer } from "./catalog";

let translated = (value: string) => value;

// Used by the arena scoreboard and the frame loop, which draw outside React.
export const displayText = (value: string) => translated(value);
let observer: MutationObserver | undefined;
let generation = 0;
const originalText = new WeakMap<Text, string>();
const renderedText = new WeakMap<Text, string>();
const originalAttributes = new WeakMap<Element, Map<string, string>>();
const renderedAttributes = new WeakMap<Element, Map<string, string>>();
const translatedAttributes = [
  "placeholder", "title", "aria-label", "aria-description", "aria-valuetext", "alt", "label",
] as const;
const skip = "[data-no-translate], [translate=no], script, style, textarea, [contenteditable=true]";

function translateTextNode(node: Text) {
  const parent = node.parentElement;
  if (!parent || parent.closest(skip)) return;
  if (!originalText.has(node) || node.data !== renderedText.get(node)) originalText.set(node, node.data);
  const source = originalText.get(node)!;
  const next = translated(source);
  if (node.data !== next) node.data = next;
  renderedText.set(node, next);
}

function translateElement(element: Element) {
  if (element.closest(skip)) return;
  if (element.tagName === "OPTION" && !element.hasAttribute("value"))
    element.setAttribute("value", (element as HTMLOptionElement).value);
  if (!originalAttributes.has(element) && !translatedAttributes.some(name => element.hasAttribute(name))) return;
  let originals = originalAttributes.get(element);
  let rendered = renderedAttributes.get(element);
  if (!originals || !rendered) {
    originals = new Map();
    rendered = new Map();
    originalAttributes.set(element, originals);
    renderedAttributes.set(element, rendered);
  }
  for (const name of translatedAttributes) {
    const current = element.getAttribute(name);
    if (current === null) {
      originals.delete(name);
      rendered.delete(name);
      continue;
    }
    // React may replace the attribute (e.g. after a language switch): the new
    // value becomes the source instead of the stale first-seen original.
    if (current !== rendered.get(name))
      originals.set(name, current);
    const source = originals.get(name);
    if (source !== undefined) {
      const next = translated(source);
      if (current !== next) element.setAttribute(name, next);
      rendered.set(name, next);
    }
  }
}

function translateTree(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) translateTextNode(root as Text);
  if (root.nodeType === Node.ELEMENT_NODE) {
    translateElement(root as Element);
    const walker = document.createTreeWalker(root, 1 | 4);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      if (node.nodeType === Node.TEXT_NODE) translateTextNode(node as Text);
      else translateElement(node as Element);
    }
  }
}

const observerOptions: MutationObserverInit = {
  subtree: true,
  childList: true,
  characterData: true,
  attributes: true,
  attributeFilter: [...translatedAttributes],
};

function observeChanges(apply: () => void) {
  observer?.disconnect();
  try {
    apply();
  } finally {
    observer?.observe(document.body, observerOptions);
  }
}

export async function setDocumentLocale(next: Locale) {
  const request = ++generation;
  const localize = await loadLocalizer(next);
  if (request !== generation) return;
  translated = localize;
  document.documentElement.lang = next;
  document.documentElement.dir = "ltr";
  observeChanges(() => translateTree(document.body));
}

export function installDomLocalization() {
  observer?.disconnect();
  observer = new MutationObserver(mutations => observeChanges(() => {
    for (const mutation of mutations) {
      if (!mutation.target.isConnected) continue;
      mutation.addedNodes.forEach(node => { if (node.isConnected) translateTree(node); });
      if (mutation.type === "characterData") translateTextNode(mutation.target as Text);
      if (mutation.type === "attributes") translateElement(mutation.target as Element);
    }
  }));
  observer.observe(document.body, observerOptions);
}
