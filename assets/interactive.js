/* Small helpers that make a page's own HTML interactive. No dependencies, no build step.

   Every helper starts from markup that already reads well: with scripts off the reader gets
   all the text, in order. A helper adds the class "is-enhanced" to its root once it has
   taken over, and site.css folds content away only under that class and only on screen, so
   print keeps everything. Working examples of each are on /styleguide.html.

   TABS            <div class="tabs" data-tabs data-label="What the row of tabs is">
                     <section class="tab-panel"><h3 class="tab-title">Tab name</h3> ... </section>
                   Each panel's .tab-title becomes its tab. Left, Right, Home, End move between tabs.

   NODE MAP        <div class="nodemap" data-nodemap data-selected="api">
                     <div class="nodemap-map"><svg class="dg" role="group" aria-label="..."> ... </svg></div>
                     <div class="nodemap-details">
                       <section data-for="api"><h3>Name</h3> ... </section>
                   In the SVG:  <g class="node" data-id="api"> is a clickable node,
                                data-ids="api db" on an edge or label lights it for either node.
                   data-selected is optional: the node open at the start.
                   Enter or Space selects, arrow keys move between nodes, Escape clears.

   STEPPER         <div class="stepper" data-stepper>
                     <div class="stepper-map"><svg class="dg" role="img" aria-label="..."> ... </svg></div>   (optional)
                     <section class="stepper-scenario" data-scenario="normal"><h3>Normal run</h3>
                       <ol><li data-on="player api" data-fail="db"> ... </li></ol>
                     <section class="stepper-scenario" data-scenario="crash" data-kind="failure" data-start="3">
                   The first scenario is the default. data-kind="failure" turns a scenario's button
                   into "Inject a failure: <heading>". data-start is the step a scenario opens on.
                   On a step: data-on and data-fail list the data-id values in the SVG to light or
                   to mark failed. In the SVG: data-only="crash" shows an element in that scenario only.
                   Left and Right step when focus is on the controls.

   CHART           <figure class="chart" data-chart="name" data-label="What the chart shows">
                     <div class="chart-controls" hidden>
                       <label>Label <output></output>
                         <input type="range" name="k" min="1" max="10" step="1" value="4" data-unit=" days"></label>
                     <div class="chart-fallback"> what a reader without scripts gets </div>
                     <figcaption> ... </figcaption>
                   The page registers a pure function under the same name, anywhere in the page:
                     window.portfolioCharts = window.portfolioCharts || {};
                     window.portfolioCharts.name = function (params) { return model; };
                   params holds each slider's number by its name. model is
                     { series: [{ name, points: [[x, y], ...] }],      up to four lines
                       x: { min, max, ticks, label, unit },            all optional
                       y: { min, max, ticks, label, unit },
                       reference: { y, label },                        optional dashed line
                       readout: "One sentence that reads the chart." }

   FILTER TABLE    <div class="filter-table" data-filter-table data-label="Filter incidents" data-facet="Area">
                     <div class="filter-scroll"><table> ... </table></div>
                   Adds a search field over every row's text. data-facet is optional: the heading
                   of a column whose values become filter buttons.

   Markers in a node map or stepper: an edge with marker-end="url(#tip)" switches to #tip-on
   while lit and #tip-fail while failed, when markers with those ids exist. Ids are per page. */
(function () {
  "use strict";

  const all = (root, selector) => Array.from(root.querySelectorAll(selector));
  const words = (text) => (text || "").split(/\s+/).filter(Boolean);
  let serial = 0;
  const nextId = (prefix) => `${prefix}-${++serial}`;

  function make(tag, props, children) {
    const node = document.createElement(tag);
    Object.entries(props || {}).forEach(([key, value]) => {
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else node.setAttribute(key, value);
    });
    (children || []).forEach((child) => node.append(child));
    return node;
  }

  /* Lights or fails one SVG element, and points its arrowheads at the matching marker. */
  function paint(element, state) {
    element.classList.toggle("is-on", state === "on");
    element.classList.toggle("is-fail", state === "fail");
    ["marker-start", "marker-end"].forEach((attribute) => {
      const key = attribute === "marker-start" ? "markerStartBase" : "markerEndBase";
      if (!element.dataset[key]) {
        const found = /url\(#([^)]+)\)/.exec(element.getAttribute(attribute) || "");
        if (!found) return;
        element.dataset[key] = found[1];
      }
      const base = element.dataset[key];
      const wanted = state ? `${base}-${state}` : base;
      element.setAttribute(attribute, `url(#${document.getElementById(wanted) ? wanted : base})`);
    });
  }

  /* On a phone a drawing scrolls sideways inside its box. Brings the lit part into view by
     moving that box only, never the page. */
  function reveal(svg) {
    const box = svg.parentElement;
    const lit = svg.querySelector(".is-fail, .is-on");
    if (!lit || box.scrollWidth <= box.clientWidth) return;
    const frame = box.getBoundingClientRect();
    const target = lit.getBoundingClientRect();
    if (target.left >= frame.left && target.right <= frame.right) return;
    box.scrollLeft += target.left + target.width / 2 - (frame.left + frame.width / 2);
  }

  /* ── Tabs ─────────────────────────────────────────────────────────────────── */
  function tabs(root) {
    const panels = all(root, ":scope > .tab-panel");
    if (panels.length < 2) return;
    const list = make("div", { class: "tab-list", role: "tablist", "aria-label": root.dataset.label || "Views" });
    const buttons = panels.map((panel) => {
      const title = panel.querySelector(".tab-title");
      const id = nextId("tab");
      panel.id = panel.id || `${id}-panel`;
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", id);
      panel.tabIndex = 0;
      const button = make("button", { class: "tab", type: "button", role: "tab", id, "aria-controls": panel.id, text: title ? title.textContent : "Tab" });
      list.append(button);
      return button;
    });

    function show(index, focus) {
      panels.forEach((panel, at) => {
        panel.classList.toggle("is-active", at === index);
        buttons[at].setAttribute("aria-selected", String(at === index));
        buttons[at].tabIndex = at === index ? 0 : -1;
      });
      if (focus) buttons[index].focus();
    }

    buttons.forEach((button, at) => {
      button.addEventListener("click", () => show(at, false));
      button.addEventListener("keydown", (event) => {
        const last = buttons.length - 1;
        const to = { ArrowRight: at === last ? 0 : at + 1, ArrowLeft: at === 0 ? last : at - 1, Home: 0, End: last }[event.key];
        if (to === undefined) return;
        event.preventDefault();
        show(to, true);
      });
    });
    root.prepend(list);
    root.classList.add("is-enhanced");
    show(0, false);
  }

  /* ── Node map ─────────────────────────────────────────────────────────────── */
  function nodeMap(root) {
    const svg = root.querySelector("svg");
    const details = root.querySelector(".nodemap-details");
    if (!svg || !details) return;
    const nodes = all(svg, ".node[data-id]");
    const linked = all(svg, "[data-ids]");
    const sections = all(details, ":scope > section[data-for]");
    const sectionFor = (id) => sections.find((section) => section.dataset.for === id);
    if (!nodes.length || !sections.length) return;

    let ready = false;
    const hint = make("p", { class: "nodemap-hint", text: "Select a part of the drawing to read about it." });
    details.prepend(hint);
    details.setAttribute("aria-live", "polite");
    details.id = details.id || nextId("nodemap");

    function select(id) {
      const chosen = id && sectionFor(id) ? id : null;
      nodes.forEach((node) => {
        const on = node.dataset.id === chosen;
        paint(node, on ? "on" : "");
        node.setAttribute("aria-pressed", String(on));
      });
      linked.forEach((item) => paint(item, chosen && words(item.dataset.ids).includes(chosen) ? "on" : ""));
      sections.forEach((section) => section.classList.toggle("is-active", section.dataset.for === chosen));
      svg.classList.toggle("has-focus", Boolean(chosen));
      hint.hidden = Boolean(chosen);
      // Not on the first paint: a drawing should open at its left edge, not part-scrolled.
      if (ready) reveal(svg);
    }

    nodes.forEach((node, at) => {
      const section = sectionFor(node.dataset.id);
      const heading = section && section.querySelector("h2, h3, h4");
      node.setAttribute("role", "button");
      node.setAttribute("tabindex", "0");
      node.setAttribute("aria-controls", details.id);
      if (!node.hasAttribute("aria-label")) node.setAttribute("aria-label", heading ? heading.textContent : node.textContent.trim());
      node.addEventListener("click", () => select(node.dataset.id));
      node.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          select(node.dataset.id);
        } else if (event.key === "Escape") {
          select(null);
        } else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
          event.preventDefault();
          nodes[(at + 1) % nodes.length].focus();
        } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
          event.preventDefault();
          nodes[(at - 1 + nodes.length) % nodes.length].focus();
        }
      });
    });
    root.classList.add("is-enhanced");
    select(root.dataset.selected || null);
    ready = true;
  }

  /* ── Stepper ──────────────────────────────────────────────────────────────── */
  function stepper(root) {
    const scenarios = all(root, ":scope > .stepper-scenario").map((section) => {
      const heading = section.querySelector("h2, h3, h4");
      return {
        section,
        name: section.dataset.scenario || "",
        label: heading ? heading.textContent.trim() : section.dataset.scenario || "Scenario",
        failure: section.dataset.kind === "failure",
        start: Math.max(0, (parseInt(section.dataset.start, 10) || 1) - 1),
        steps: all(section, "ol > li"),
      };
    }).filter((scenario) => scenario.steps.length);
    if (!scenarios.length) return;

    const svg = root.querySelector(".stepper-map svg");
    const drawn = svg ? all(svg, "[data-id]") : [];
    const scoped = svg ? all(svg, "[data-only]") : [];
    const state = { scenario: 0, step: 0 };
    let ready = false;

    const previous = make("button", { class: "button", type: "button", text: "Previous" });
    const next = make("button", { class: "button primary", type: "button", text: "Next" });
    const count = make("span", {});
    const spoken = make("span", { class: "sr-only" });
    const status = make("p", { class: "stepper-status", role: "status" }, [count, spoken]);
    const bar = make("div", { class: "stepper-bar" }, [previous, next, status]);

    const switches = scenarios.map((scenario, at) => {
      const text = scenario.failure ? `Inject a failure: ${scenario.label}` : scenario.label;
      const button = make("button", { class: scenario.failure ? "button danger" : "button", type: "button", "aria-pressed": "false", text });
      button.addEventListener("click", () => {
        state.scenario = at;
        state.step = Math.min(scenario.start, scenario.steps.length - 1);
        render();
      });
      return button;
    });
    if (scenarios.length > 1) {
      bar.append(make("span", { class: "gap" }), make("div", { class: "filter-facets", role: "group", "aria-label": "Scenario" }, switches));
    }

    function render() {
      const current = scenarios[state.scenario];
      const step = current.steps[state.step];
      scenarios.forEach((scenario, at) => {
        scenario.section.classList.toggle("is-active", at === state.scenario);
        switches[at].setAttribute("aria-pressed", String(at === state.scenario));
      });
      current.steps.forEach((item, at) => {
        item.classList.toggle("is-done", at < state.step);
        item.classList.toggle("is-current", at === state.step);
        if (at === state.step) item.setAttribute("aria-current", "step");
        else item.removeAttribute("aria-current");
      });
      const on = words(step.dataset.on);
      const failed = words(step.dataset.fail);
      // toggleAttribute, because SVG elements have no hidden property.
      scoped.forEach((item) => item.toggleAttribute("hidden", !words(item.dataset.only).includes(current.name)));
      drawn.forEach((item) => paint(item, failed.includes(item.dataset.id) ? "fail" : on.includes(item.dataset.id) ? "on" : ""));
      if (svg) {
        svg.classList.toggle("has-focus", on.length + failed.length > 0);
        // Not on the first paint: a drawing should open at its left edge, not part-scrolled.
        if (ready) reveal(svg);
      }

      previous.setAttribute("aria-disabled", String(state.step === 0));
      next.setAttribute("aria-disabled", String(state.step === current.steps.length - 1));
      count.replaceChildren(
        "Step ", make("span", { class: "num", text: String(state.step + 1) }),
        " of ", make("span", { class: "num", text: String(current.steps.length) }),
      );
      spoken.textContent = `. ${current.label}. ${step.textContent.trim().replace(/\s+/g, " ")}`;
    }

    function move(by) {
      const last = scenarios[state.scenario].steps.length - 1;
      const to = Math.min(last, Math.max(0, state.step + by));
      if (to === state.step) return;
      state.step = to;
      render();
    }

    previous.addEventListener("click", () => move(-1));
    next.addEventListener("click", () => move(1));
    bar.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      move(event.key === "ArrowRight" ? 1 : -1);
    });

    scenarios[0].section.before(bar);
    root.classList.add("is-enhanced");
    render();
    ready = true;
  }

  /* ── Chart ────────────────────────────────────────────────────────────────── */
  const SERIES_COLOURS = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)"];
  const SVG_NS = "http://www.w3.org/2000/svg";

  /* Round steps (1, 2, 5 times a power of ten) that cover min to max in about five ticks. */
  function niceTicks(min, max) {
    const span = max - min || 1;
    const rough = span / 5;
    const power = Math.pow(10, Math.floor(Math.log10(rough)));
    const step = [1, 2, 5, 10].map((m) => m * power).find((candidate) => span / candidate <= 6);
    const ticks = [];
    for (let value = Math.ceil(min / step) * step; value <= max + step * 1e-9; value += step) ticks.push(Number(value.toPrecision(12)));
    return ticks;
  }

  const formatNumber = (value) => Number(value).toLocaleString("en-US", { maximumFractionDigits: 2 });

  /* Fills in whatever the model left out of an axis from the data itself. */
  function axis(given, values) {
    const spec = given || {};
    const min = spec.min !== undefined ? spec.min : Math.min(...values);
    let max = spec.max !== undefined ? spec.max : Math.max(...values);
    if (max === min) max = min + 1;
    return { min, max, ticks: spec.ticks || niceTicks(min, max), label: spec.label || "", unit: spec.unit || "" };
  }

  function svgNode(tag, attributes) {
    const node = document.createElementNS(SVG_NS, tag);
    Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  }

  function chart(root) {
    const model = (window.portfolioCharts || {})[root.dataset.chart];
    if (typeof model !== "function") return;
    const inputs = all(root, ".chart-controls input");
    const controls = root.querySelector(".chart-controls");
    const fallback = root.querySelector(".chart-fallback");

    const yName = make("p", { class: "chart-axis-name y" });
    const yLabels = make("div", { class: "chart-y", "aria-hidden": "true" });
    const picture = svgNode("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" });
    const ends = make("div", { "aria-hidden": "true" });
    const area = make("div", { class: "chart-area", role: "img", "aria-label": root.dataset.label || "Line chart" }, [picture, ends]);
    const xLabels = make("div", { class: "chart-x", "aria-hidden": "true" });
    const xName = make("p", { class: "chart-axis-name" });
    const plot = make("div", { class: "chart-plot" }, [yName, yLabels, area, xLabels, xName]);
    const key = make("ul", { class: "chart-key" });
    const readout = make("p", { class: "chart-readout", role: "status" });
    // The wrapper carries sr-only: the site's table rules would stretch a table that carried it.
    const table = make("table", {});
    const tableBox = make("div", { class: "sr-only" }, [table]);

    function draw() {
      const params = {};
      inputs.forEach((input) => {
        params[input.name] = Number(input.value);
        const output = input.closest("label") && input.closest("label").querySelector("output");
        if (output) output.textContent = formatNumber(input.value) + (input.dataset.unit || "");
        input.setAttribute("aria-valuetext", formatNumber(input.value) + (input.dataset.unit || ""));
      });
      const result = model(params) || {};
      const series = (result.series || []).slice(0, SERIES_COLOURS.length);
      const points = series.flatMap((line) => line.points);
      if (!points.length) return;
      const x = axis(result.x, points.map((point) => point[0]));
      const y = axis(result.y, points.map((point) => point[1]).concat(result.reference ? [result.reference.y] : []));
      const clamp = (value) => Math.min(100, Math.max(0, value));
      const left = (value) => clamp(((value - x.min) / (x.max - x.min)) * 100);
      const top = (value) => clamp(100 - ((value - y.min) / (y.max - y.min)) * 100);

      yName.textContent = y.label;
      yName.hidden = !y.label;
      xName.textContent = x.label;
      xName.hidden = !x.label;
      yLabels.replaceChildren(...y.ticks.map((tick) => make("span", { style: `top:${top(tick)}%`, text: formatNumber(tick) + y.unit })));
      xLabels.replaceChildren(...x.ticks.map((tick) => make("span", { style: `left:${left(tick)}%`, text: formatNumber(tick) + x.unit })));

      const shapes = y.ticks.map((tick) => svgNode("line", { class: "chart-grid", x1: 0, x2: 100, y1: top(tick), y2: top(tick), "vector-effect": "non-scaling-stroke" }));
      if (result.reference) {
        const at = top(result.reference.y);
        shapes.push(svgNode("line", { class: "chart-ref", x1: 0, x2: 100, y1: at, y2: at, "vector-effect": "non-scaling-stroke" }));
      }
      const dots = [];
      const keys = [];
      series.forEach((line, index) => {
        const colour = SERIES_COLOURS[index];
        const path = line.points.map((point, at) => `${at ? "L" : "M"}${left(point[0]).toFixed(2)},${top(point[1]).toFixed(2)}`).join(" ");
        shapes.push(svgNode("path", { class: "chart-line", d: path, style: `stroke:${colour}`, "vector-effect": "non-scaling-stroke" }));
        const end = line.points[line.points.length - 1];
        dots.push(make("span", { class: "chart-end", style: `left:${left(end[0])}%;top:${top(end[1])}%;background:${colour}` }));
        keys.push(make("li", {}, [make("i", { style: `border-color:${colour}` }), line.name || `Line ${index + 1}`]));
      });
      if (result.reference) keys.push(make("li", {}, [make("i", { class: "ref" }), result.reference.label || "Reference"]));
      // The first line is the subject, so it is painted last and sits on top where lines meet.
      picture.replaceChildren(...shapes.filter((shape) => !shape.matches(".chart-line")), ...shapes.filter((shape) => shape.matches(".chart-line")).reverse());
      ends.replaceChildren(...dots.reverse());
      key.replaceChildren(...keys);
      key.hidden = keys.length < 2;
      readout.textContent = result.readout || "";
      readout.hidden = !result.readout;

      // The same numbers as a table for screen readers, thinned to about a dozen rows.
      const longest = series.reduce((a, b) => (b.points.length > a.points.length ? b : a));
      const every = Math.max(1, Math.ceil(longest.points.length / 12));
      const head = make("tr", {}, [make("th", { scope: "col", text: x.label || "x" }), ...series.map((line, index) => make("th", { scope: "col", text: line.name || `Line ${index + 1}` }))]);
      const rows = longest.points.map((point, at) => at).filter((at) => at % every === 0 || at === longest.points.length - 1).map((at) =>
        make("tr", {}, [make("th", { scope: "row", text: formatNumber(longest.points[at][0]) + x.unit }), ...series.map((line) => make("td", { text: line.points[at] ? formatNumber(line.points[at][1]) + y.unit : "" }))]));
      table.replaceChildren(make("caption", { text: root.dataset.label || "Chart values" }), make("thead", {}, [head]), make("tbody", {}, rows));
    }

    inputs.forEach((input) => input.addEventListener("input", draw));
    const anchor = fallback || root.querySelector("figcaption");
    const built = [plot, key, readout, tableBox];
    if (anchor) anchor.before(...built);
    else root.append(...built);
    if (fallback) fallback.remove();
    if (controls) controls.hidden = false;
    root.classList.add("is-enhanced");
    draw();
  }

  /* ── Filterable table ─────────────────────────────────────────────────────── */
  function filterTable(root) {
    const table = root.querySelector("table");
    if (!table || !table.tBodies.length) return;
    const rows = Array.from(table.tBodies[0].rows);
    const headings = all(table, "thead th").map((cell) => cell.textContent.trim());
    const facetColumn = root.dataset.facet ? headings.indexOf(root.dataset.facet) : -1;
    const state = { text: "", facet: "" };

    const label = root.dataset.label || "Filter rows";
    const id = nextId("filter");
    const search = make("input", { type: "search", id, placeholder: label, autocomplete: "off" });
    const count = make("p", { class: "filter-count", role: "status" });
    const empty = make("p", { class: "filter-empty", text: "Nothing matches. Clear the filter to see every row." });
    const bar = make("div", { class: "filter-bar" }, [make("label", { class: "sr-only", for: id, text: label }), search]);

    let facetButtons = [];
    if (facetColumn >= 0) {
      const values = Array.from(new Set(rows.map((row) => row.cells[facetColumn].textContent.trim()))).sort();
      facetButtons = ["", ...values].map((value) => {
        const button = make("button", { class: "button", type: "button", "aria-pressed": String(value === ""), text: value || "All" });
        button.addEventListener("click", () => { state.facet = value; apply(); });
        button.dataset.value = value;
        return button;
      });
      bar.append(make("div", { class: "filter-facets", role: "group", "aria-label": `Filter by ${root.dataset.facet}` }, facetButtons));
    }
    bar.append(count);

    function apply() {
      const needle = state.text.trim().toLowerCase();
      let shown = 0;
      rows.forEach((row) => {
        const matches = (!needle || row.textContent.toLowerCase().includes(needle))
          && (!state.facet || row.cells[facetColumn].textContent.trim() === state.facet);
        row.hidden = !matches;
        if (matches) shown += 1;
      });
      facetButtons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.value === state.facet)));
      count.textContent = shown === rows.length ? `${rows.length} rows` : `${shown} of ${rows.length} rows`;
      empty.hidden = shown > 0;
    }

    search.addEventListener("input", () => { state.text = search.value; apply(); });
    root.prepend(bar);
    root.append(empty);
    root.classList.add("is-enhanced");
    apply();
  }

  /* A box that scrolls sideways has to be reachable by keyboard to be scrolled by it. */
  function scrollers() {
    all(document, ".table-wrap, .filter-scroll, .figure-body").forEach((box) => {
      if (box.scrollWidth <= box.clientWidth || box.hasAttribute("tabindex")) return;
      box.tabIndex = 0;
      box.setAttribute("role", "region");
      if (!box.hasAttribute("aria-label")) box.setAttribute("aria-label", "Scrolls sideways");
    });
  }

  /* One broken block must not take the rest of the page's helpers down with it. */
  function start() {
    [["[data-tabs]", tabs], ["[data-nodemap]", nodeMap], ["[data-stepper]", stepper], ["[data-chart]", chart], ["[data-filter-table]", filterTable]]
      .forEach(([selector, helper]) => all(document, selector).forEach((root) => {
        if (root.classList.contains("is-enhanced")) return;
        try { helper(root); } catch (error) { console.error(`interactive.js: ${selector}`, error); }
      }));
    scrollers();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
