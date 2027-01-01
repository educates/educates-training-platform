// A forgiving HTML parser, enough to read a website's page for its brand: it
// builds a tree of elements and text from the markup as served, following
// the tokenization rules of the WHATWG HTML standard
// (https://html.spec.whatwg.org/multipage/parsing.html) for tags,
// attributes, comments, raw text and character references, without its
// tree construction's error recovery. An end tag closes the nearest open
// element of its name, and one that matches none is ignored; a void element
// never has children; inside svg and math a tag ending in "/>" closes
// itself, as foreign content does.

// An element of the parsed markup, and a run of its text: the nodes of the
// tree the parser builds, named apart from the browser's DOM, which the
// parser doesn't build.
export interface MarkupElement {
  kind: "element";
  // The tag name, in lowercase.
  name: string;
  // The value of each attribute, by its name in lowercase.
  attributes: Map<string, string>;
  children: MarkupNode[];
  parent: MarkupElement | undefined;
}

export interface MarkupText {
  kind: "text";
  value: string;
}

export type MarkupNode = MarkupElement | MarkupText;

// The elements that never have contents or an end tag.
const voidElements = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr",
]);

// The elements whose contents are text up to their own end tag, as the
// parser reads them outside foreign content.
const rawTextElements = new Set(["script", "style", "textarea", "title", "xmp", "iframe", "noembed", "noframes"]);

// The raw text elements whose text may hold character references.
const escapableRawTextElements = new Set(["textarea", "title"]);

// The named character references a page's text and addresses commonly hold.
// Others stay as the markup wrote them.
const namedReferences: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
  copy: "©",
  reg: "®",
  trade: "™",
  ndash: "–",
  mdash: "\u2014",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  middot: "·",
  bull: "•",
  laquo: "«",
  raquo: "»",
  times: "×",
};

// Decodes the character references in `text`: numeric ones, and the named
// ones above, each ended by a semicolon.
function decodeReferences(text: string): string {
  return text.replace(/&(#[0-9]+|#[xX][0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);/g, (reference, body: string) => {
    if (body.startsWith("#")) {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code)
        : "\ufffd";
    }
    return namedReferences[body] ?? reference;
  });
}

function element(name: string, parent: MarkupElement | undefined): MarkupElement {
  return { kind: "element", name, attributes: new Map(), children: [], parent };
}

// Parses `html` into a document: an element named "#document" holding the
// page's elements and text.
export function parseHtml(html: string): MarkupElement {
  const document = element("#document", undefined);
  let current = document;
  let at = 0;
  // How many svg or math elements are open around the current one.
  let foreignDepth = 0;

  const appendText = (value: string) => {
    if (value === "") return;
    const last = current.children.at(-1);
    if (last?.kind === "text") last.value += value;
    else current.children.push({ kind: "text", value });
  };

  const close = (name: string) => {
    for (let open: MarkupElement | undefined = current; open && open !== document; open = open.parent) {
      if (open.name === name) {
        for (let closing: MarkupElement | undefined = current; closing !== open.parent; closing = closing!.parent) {
          if (closing!.name === "svg" || closing!.name === "math") foreignDepth -= 1;
        }
        current = open.parent!;
        return;
      }
    }
  };

  while (at < html.length) {
    const open = html.indexOf("<", at);
    if (open === -1) {
      appendText(decodeReferences(html.slice(at)));
      break;
    }
    appendText(decodeReferences(html.slice(at, open)));
    at = open;

    if (html.startsWith("<!--", at)) {
      const end = html.indexOf("-->", at + 4);
      at = end === -1 ? html.length : end + 3;
      continue;
    }
    if (html.startsWith("<!", at) || html.startsWith("<?", at)) {
      const end = html.indexOf(">", at);
      at = end === -1 ? html.length : end + 1;
      continue;
    }

    const endTag = /^<\/([a-zA-Z][^\s/>]*)[^>]*>/.exec(html.slice(at, at + 256));
    if (endTag) {
      close(endTag[1].toLowerCase());
      at += endTag[0].length;
      continue;
    }

    if (!/^<[a-zA-Z]/.test(html.slice(at, at + 2))) {
      appendText("<");
      at += 1;
      continue;
    }

    const tag = readStartTag(html, at);
    at = tag.end;
    const { name } = tag;
    const node = element(name, current);
    node.attributes = tag.attributes;
    current.children.push(node);

    if (voidElements.has(name) && foreignDepth === 0) continue;
    if (tag.selfClosing && (foreignDepth > 0 || name === "svg" || name === "math")) continue;

    if (foreignDepth === 0 && rawTextElements.has(name)) {
      const closing = new RegExp(`</${name}[\\s/>]`, "i");
      const match = closing.exec(html.slice(at));
      const end = match ? at + match.index : html.length;
      const text = html.slice(at, end);
      if (text !== "") {
        node.children.push({ kind: "text", value: escapableRawTextElements.has(name) ? decodeReferences(text) : text });
      }
      const tagEnd = match ? html.indexOf(">", end) : -1;
      at = tagEnd === -1 ? html.length : tagEnd + 1;
      continue;
    }

    if (name === "svg" || name === "math") foreignDepth += 1;
    current = node;
  }
  return document;
}

// Reads the start tag at `at`: its name, its attributes, whether it ends in
// "/>", and where it ends.
function readStartTag(
  html: string,
  at: number,
): { name: string; attributes: MarkupElement["attributes"]; selfClosing: boolean; end: number } {
  const nameMatch = /^<([^\s/>]+)/.exec(html.slice(at, at + 256))!;
  const name = nameMatch[1].toLowerCase();
  const attributes: MarkupElement["attributes"] = new Map();
  let position = at + nameMatch[0].length;
  let selfClosing = false;
  while (position < html.length) {
    while (/[\s/]/.test(html[position] ?? "")) {
      if (html[position] === "/" && html[position + 1] === ">") selfClosing = true;
      position += 1;
    }
    if (position >= html.length || html[position] === ">") {
      position += 1;
      break;
    }
    const attributeName = /^[^\s/>=]+|^=[^\s/>=]*/.exec(html.slice(position))![0];
    position += attributeName.length;
    while (/\s/.test(html[position] ?? "")) position += 1;
    let value = "";
    if (html[position] === "=") {
      position += 1;
      while (/\s/.test(html[position] ?? "")) position += 1;
      const quote = html[position];
      if (quote === '"' || quote === "'") {
        const end = html.indexOf(quote, position + 1);
        value = html.slice(position + 1, end === -1 ? html.length : end);
        position = end === -1 ? html.length : end + 1;
      } else {
        const unquoted = /^[^\s>]*/.exec(html.slice(position))![0];
        value = unquoted;
        position += unquoted.length;
      }
    }
    const key = attributeName.toLowerCase();
    if (!attributes.has(key)) attributes.set(key, decodeReferences(value));
  }
  return { name, attributes, selfClosing, end: position };
}

// The value of `node`'s attribute `name`, or undefined when it has none.
export function attribute(node: MarkupElement, name: string): string | undefined {
  return node.attributes.get(name);
}

// The elements under `root`, in document order.
export function* descendants(root: MarkupElement): Generator<MarkupElement> {
  for (const child of root.children) {
    if (child.kind === "element") {
      yield child;
      yield* descendants(child);
    }
  }
}

// The elements under `root` named `name`, in document order.
export function elementsNamed(root: MarkupElement, name: string): MarkupElement[] {
  return [...descendants(root)].filter((node) => node.name === name);
}

// Collapses runs of whitespace into a space, and trims.
export function collapse(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

// The class names of `node`.
export function classesOf(node: MarkupElement): string[] {
  return (attribute(node, "class") ?? "").split(/\s+/).filter(Boolean);
}
