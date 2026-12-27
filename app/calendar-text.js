// The event description: plain text, one line per line, with <b>, <i> and a leading <c> (centered line) as the only marks.
// It is always drawn piece by piece as text, never as HTML, so nothing typed or pasted can run on the store.

// "<c><b>Hello</b> all" -> [{ center: true, runs: [{ text: "Hello", b: true, i: false }, ...] }]
export function parseText(text) {
  return String(text || "").replace(/\r\n?/g, "\n").split("\n").map((line) => {
    const center = line.startsWith("<c>");
    let b = false, i = false;
    const runs = [];
    for (const part of (center ? line.slice(3) : line).split(/(<\/?[bi]>)/)) {
      if (part === "<b>") b = true;
      else if (part === "</b>") b = false;
      else if (part === "<i>") i = true;
      else if (part === "</i>") i = false;
      else if (part) runs.push({ text: part, b, i });
    }
    return { center, runs };
  });
}

export function plainText(text) {
  return parseText(text).map((l) => l.runs.map((r) => r.text).join("")).join("\n");
}

// Draws the text inside `box`, one <div> per line.
export function drawText(box, text) {
  box.replaceChildren(...parseText(text).map(({ center, runs }) => {
    const line = document.createElement("div");
    if (center) line.style.textAlign = "center";
    for (const r of runs) {
      let node = document.createTextNode(r.text);
      for (const tag of [r.b && "b", r.i && "i"]) if (tag) { const w = document.createElement(tag); w.append(node); node = w; }
      line.append(node);
    }
    if (!runs.length) line.append(document.createElement("br"));
    return line;
  }));
}

// Reads the editing box back into that text.
export function readText(box) {
  const lines = [];
  let cur = null;
  const open = (center) => { cur = { center, runs: [] }; lines.push(cur); };
  const walk = (node, s) => {
    if (node.nodeType === 3) {
      const t = node.data.replace(/\u00a0/g, " ").replace(/[\n\t]/g, " ");
      if (!t) return;
      if (!cur) open(s.center);
      cur.runs.push({ ...s, t });
    } else if (node.nodeName === "BR") {
      if (!cur) open(s.center);
      cur = null;
    } else if (node.nodeType === 1) {
      const block = /^(DIV|P|LI|UL|OL|H[1-6]|BLOCKQUOTE)$/.test(node.nodeName), st = node.style || {};
      const next = {
        b: s.b || /^(B|STRONG)$/.test(node.nodeName) || /^(bold|[6-9]00)$/.test(st.fontWeight || ""),
        i: s.i || /^(I|EM)$/.test(node.nodeName) || st.fontStyle === "italic",
        center: st.textAlign ? st.textAlign === "center" : s.center,
      };
      if (block) cur = null;
      for (const kid of node.childNodes) walk(kid, next);
      if (block) cur = null;
    }
  };
  for (const kid of box.childNodes) walk(kid, { b: false, i: false, center: false });
  return lines.map((l) => (l.center ? "<c>" : "") + l.runs.map((r) => (r.b ? "<b>" : "") + (r.i ? "<i>" : "") + r.t + (r.i ? "</i>" : "") + (r.b ? "</b>" : "")).join("").replace(/<\/i><\/b><b><i>|<\/b><b>(?!<i>)/g, "")).join("\n").replace(/\s+$/, "");
}
