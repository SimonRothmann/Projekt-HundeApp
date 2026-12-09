/**
 * Ein winziger XML-DOM nur für gpx.test.ts: Die Tests laufen in Node, wo es weder DOMParser noch
 * XMLSerializer gibt, und eine DOM-Bibliothek kommt dafür nicht ins Projekt. Kann genau, was gpx.ts
 * braucht (Elemente, Attribute, Text, direkte Kinder, Suche nach Namen, Entitäten) - kein Ersatz für einen
 * echten Parser.
 */
export class FakeElement {
  children: FakeElement[] = [];
  private attribute = new Map<string, string>();
  text = "";
  constructor(
    public localName: string,
    public qname = localName,
  ) {}
  get textContent(): string {
    return this.children.length > 0 ? this.children.map((c) => c.textContent).join("") : this.text;
  }
  set textContent(v: string) {
    this.text = v;
  }
  setAttribute(n: string, v: string) {
    this.attribute.set(n, v);
  }
  getAttribute(n: string): string | null {
    return this.attribute.get(n) ?? null;
  }
  appendChild(c: FakeElement) {
    this.children.push(c);
    return c;
  }
  getElementsByTagNameNS(_ns: string, name: string): FakeElement[] {
    return this.children.flatMap((c) => [...(c.localName === name ? [c] : []), ...c.getElementsByTagNameNS(_ns, name)]);
  }
  getElementsByTagName(name: string): FakeElement[] {
    return this.getElementsByTagNameNS("*", name);
  }
  serialisieren(): string {
    const attribute = [...this.attribute].map(([n, v]) => ` ${n}="${entitaeten(v)}"`).join("");
    const inhalt = this.children.length > 0 ? this.children.map((c) => c.serialisieren()).join("") : entitaeten(this.text);
    return `<${this.qname}${attribute}>${inhalt}</${this.qname}>`;
  }
}

const entitaeten = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const entitaetenZurueck = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

export class FakeDocument {
  constructor(public documentElement: FakeElement | null) {}
  implementation = {
    createDocument: (_ns: string, name: string) => new FakeDocument(new FakeElement(name)),
  };
  createElementNS(_ns: string, name: string) {
    return new FakeElement(name);
  }
  getElementsByTagName(name: string): FakeElement[] {
    return this.documentElement ? [...(this.documentElement.localName === name ? [this.documentElement] : []), ...this.documentElement.getElementsByTagName(name)] : [];
  }
}

export class FakeDOMParser {
  parseFromString(text: string): FakeDocument {
    const token = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
    const stapel: FakeElement[] = [];
    let wurzel: FakeElement | null = null;
    for (const m of text.matchAll(token)) {
      const [, schluss, name, attribute, selbst, inhalt] = m;
      if (inhalt !== undefined) {
        if (stapel.length > 0) stapel[stapel.length - 1].text += entitaetenZurueck(inhalt);
        else if (inhalt.trim()) return fehler();
      } else if (name && schluss) {
        if (stapel.pop()?.qname !== name) return fehler();
      } else if (name) {
        const el = new FakeElement(name.split(":").pop() as string, name);
        for (const a of (attribute ?? "").matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) el.setAttribute(a[1], entitaetenZurueck(a[2] ?? a[3]));
        if (stapel.length > 0) stapel[stapel.length - 1].appendChild(el);
        else if (wurzel) return fehler();
        else wurzel = el;
        if (!selbst) stapel.push(el);
      }
    }
    return wurzel && stapel.length === 0 ? new FakeDocument(wurzel) : fehler();
  }
}

// Wie die Browser: Ein Fehler liefert ein Dokument mit parsererror, keinen Wurf.
function fehler(): FakeDocument {
  return new FakeDocument(new FakeElement("parsererror"));
}

export class FakeXMLSerializer {
  serializeToString(doc: FakeDocument): string {
    return doc.documentElement?.serialisieren() ?? "";
  }
}
