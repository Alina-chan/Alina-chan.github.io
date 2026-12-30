// Draws the Mermaid blocks in the page, in the colours site.css defines.
// GitHub draws the same blocks itself, so the Markdown stays the only source.
// The colours are read from the page's custom properties when the diagram is drawn, so the
// palette lives in one place.
(function () {
  if (!window.mermaid) return;

  const tokens = getComputedStyle(document.documentElement);
  const token = (name) => tokens.getPropertyValue(name).trim();

  const blocks = [...document.querySelectorAll("code.language-mermaid")].map((code) => {
    const figure = document.createElement("div");
    figure.className = "diagram";
    // A node of class "core" is the highlighted one. Its colours come from the tokens, whatever
    // the diagram's own classDef names, because Mermaid writes those inline where CSS cannot reach.
    figure.textContent = code.textContent.replace(/^(\s*classDef\s+core\s).*$/m, `$1fill:${token("--selected")},stroke:${token("--brand-text")},color:${token("--fg")}`);
    (code.closest("pre") || code).replaceWith(figure);
    return figure;
  });

  window.mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "base",
    themeVariables: {
      // System fonts only: Mermaid sizes each box from its text as it draws, and a web font
      // that arrives afterwards is wider and gets clipped.
      fontFamily: token("--font-diagram"),
      fontSize: "15px",
      background: token("--base"),
      primaryColor: token("--raised"),
      primaryTextColor: token("--fg"),
      primaryBorderColor: token("--line-field"),
      secondaryColor: token("--raised"),
      tertiaryColor: token("--raised"),
      lineColor: token("--fg-3"),
      textColor: token("--fg-2"),
      clusterBkg: token("--raised"),
      clusterBorder: token("--line-field"),
      titleColor: token("--fg"),
      edgeLabelBackground: token("--base"),
      // Sequence diagrams
      actorBkg: token("--raised"),
      actorBorder: token("--line-field"),
      actorTextColor: token("--fg"),
      actorLineColor: token("--line-strong"),
      signalColor: token("--fg-3"),
      signalTextColor: token("--fg-2"),
      labelBoxBkgColor: token("--overlay"),
      labelBoxBorderColor: token("--line-field"),
      labelTextColor: token("--fg"),
      loopTextColor: token("--fg-2"),
      noteBkgColor: token("--selected"),
      noteBorderColor: token("--brand-text"),
      noteTextColor: token("--fg"),
      activationBkgColor: token("--selected"),
      activationBorderColor: token("--brand-text"),
    },
  });
  window.mermaid.run({ nodes: blocks }).then(() => {
    // On a narrow screen, keep the text readable and let the diagram scroll sideways instead of shrinking.
    document.querySelectorAll(".diagram svg").forEach((svg) => {
      const naturalWidth = parseFloat(svg.style.maxWidth);
      if (naturalWidth) svg.style.minWidth = `${Math.min(naturalWidth, 680)}px`;
    });
  });
})();
