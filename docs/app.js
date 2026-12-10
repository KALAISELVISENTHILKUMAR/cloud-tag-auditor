(function () {
"use strict";
const LIMIT = 4 * 1024 * 1024;
const REQUIRED = ["resource_id", "environment", "owner", "cost_center"];
// Match Python csv strict quoting, skipping blank records after the header.
function* records(text) {
  let row = [], field = "", state = 0, touched = false;
  const checked = () => {
    if (field.length > 131072 && Array.from(field).length > 131072) {
      throw new Error("A field exceeds 131072 characters.");
    }
    return field;
  };
  for (let i = 0; i < text.length; i++) {
    let c = text[i];
    if (c === "\r") {
      if (text[i + 1] === "\n") i++;
      c = "\n";
    }
    if (state === 2) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else state = 3;
      continue;
    }
    if (c === "\n") {
      yield touched ? [...row, checked()] : [];
      row = []; field = ""; state = 0; touched = false;
    } else if (c === ",") {
      row.push(checked()); field = ""; state = 0; touched = true;
    } else if (state === 3) {
      throw new Error("Unexpected character after a closing quote.");
    } else if (state === 0 && c === '"') {
      state = 2; touched = true;
    } else {
      field += c; state = 1; touched = true;
    }
  }
  if (state === 2) throw new Error("A quoted field is not closed.");
  if (touched) yield [...row, checked()];
}
// Python str.strip() includes U+0085 and information separators; JS trim() differs.
const strip = (s) => s.replace(/^[\t-\r\x1c-\x20\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+|[\t-\r\x1c-\x20\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+$/g, "");
function inspect(text) {
  if (text.length > LIMIT || new TextEncoder().encode(text).length > LIMIT) throw new Error("Inventory exceeds the 4 MiB limit.");
  const source = records(text.replace(/^\uFEFF/, ""));
  const columns = source.next().value || [];
  const positions = REQUIRED.map((key) => columns.indexOf(key));
  if (new Set(columns).size !== columns.length || positions.includes(-1)) {
    throw new Error("Expected unique headers including " + REQUIRED.join(", ") + ".");
  }
  const seen = new Set(), findings = [];
  let index = 1;
  for (const row of source) {
    if (row.length === 0) continue;
    index++;
    if (row.length !== columns.length) throw new Error("Row " + index + ": column count does not match header.");
    const resource = strip(row[positions[0]]);
    if (!resource || seen.has(resource)) throw new Error("Row " + index + ": resource_id must be nonempty and unique.");
    seen.add(resource);
    for (let i = 1; i < REQUIRED.length; i++) {
      if (!strip(row[positions[i]])) findings.push({resource, rule:"missing_tag", tag:REQUIRED[i]});
    }
  }
  if (seen.size === 0) throw new Error("Inventory has no resources.");
  return {resource_count:seen.size, finding_count:findings.length, findings};
}

if (typeof module === "object" && module.exports) { module.exports = {inspect}; return; }
const $ = (id) => document.getElementById(id);
const input = $("csv"), file = $("file"), result = $("result"), items = $("findings");
const summary = $("summary"), download = $("export");
const sample = "resource_id,environment,owner,cost_center\nbucket-001,dev,platform,CC100\nbucket-002,prod,,CC100\n";
let report = null, selection = 0;
function display(kind, title, note) {
  result.dataset.state = kind;
  $("status").textContent = title;
  summary.textContent = note;
  items.replaceChildren();
  $("findings-panel").hidden = true;
  download.disabled = true;
}
function audit() {
  report = null;
  try {
    report = inspect(input.value);
    const {resource_count, finding_count, findings} = report;
    display(finding_count ? "review" : "pass", finding_count ? "Review missing tags" : "All required tags are present",
      resource_count + (resource_count === 1 ? " resource" : " resources") + " checked · " +
      finding_count + (finding_count === 1 ? " missing tag" : " missing tags"));
    findings.slice(0, 100).forEach(({resource,tag}) => {
      const tr = document.createElement("tr");
      for (const value of [resource,tag]) {
        const cell = document.createElement("td");
        cell.textContent = value;
        tr.append(cell);
      }
      items.append(tr);
    });
    $("findings-panel").hidden = !finding_count;
    $("table-note").textContent = finding_count > 100 ? "Showing the first 100 missing tags. Download the full report below." : "One entry for each missing tag.";
    download.disabled = false;
  } catch (error) {
    display("error", "Could not audit this inventory", error.message);
  }
}
function reset() { report = null; display("idle", "Ready to audit", "Results will appear here after you run an audit."); }
$("audit").addEventListener("click", () => { selection++; file.value = ""; audit(); });
$("sample").addEventListener("click", () => { selection++; file.value = ""; input.value = sample; audit(); });
$("clear").addEventListener("click", () => { selection++; file.value = ""; input.value = ""; reset(); input.focus(); });
input.addEventListener("input", () => { selection++; file.value = ""; reset(); });
file.addEventListener("change", async () => {
  const ticket = ++selection, selected = file.files[0];
  if (!selected) return;
  input.value = "";
  report = null;
  display("idle", "Reading selected file", "The file stays in this browser tab.");
  try {
    if (selected.size > LIMIT) throw new Error("Inventory exceeds the 4 MiB limit.");
    const bytes = await selected.arrayBuffer();
    if (ticket !== selection) return;
    try { input.value = new TextDecoder("utf-8", {fatal:true,ignoreBOM:true}).decode(bytes); }
    catch { throw new Error("The selected file must be valid UTF-8."); }
    audit();
  } catch (error) {
    if (ticket === selection) display("error", "Could not open the inventory", error.message);
  }
});
download.addEventListener("click", () => {
  if (!report) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(report,null,2) + "\n"], {type:"application/json"}));
  const link = document.createElement("a");
  link.href = url; link.download = "cloud-tag-audit.json";
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
})();
