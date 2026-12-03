const ACCENT_MAP: Record<string, Record<string, string>> = {
  "'": { a: "á", e: "é", i: "í", o: "ó", u: "ú", A: "Á", E: "É", I: "Í", O: "Ó", U: "Ú" },
  "`": { a: "à", e: "è", i: "ì", o: "ò", u: "ù", A: "À", E: "È", I: "Ì", O: "Ò", U: "Ù" },
  "^": { a: "â", e: "ê", i: "î", o: "ô", u: "û", A: "Â", E: "Ê", I: "Î", O: "Ô", U: "Û" },
  '"': { a: "ä", e: "ë", i: "ï", o: "ö", u: "ü", A: "Ä", E: "Ë", I: "Ï", O: "Ö", U: "Ü" },
  "~": { a: "ã", n: "ñ", o: "õ", A: "Ã", N: "Ñ", O: "Õ" },
  c: { c: "ç", C: "Ç" },
};

/**
 * Convert a LaTeX-encoded title string to sanitized HTML.
 * Handles: subscripts, superscripts, accented characters, common macros,
 * and strips remaining braces / unknown commands.
 */
export function latexToHtml(raw: string): string {
  // Escape HTML first: the result is injected with dangerouslySetInnerHTML, and
  // titles contain raw math like "$1<p<2$" that would otherwise parse as tags.
  let s = raw.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  // LaTeX accents: \'{e}, \'e, \`{e}, \`e, etc.
  s = s.replace(/\\([`'^"~c])\{([a-zA-Z])\}/g, (_m, accent: string, ch: string) => {
    return ACCENT_MAP[accent]?.[ch] ?? ch;
  });
  s = s.replace(/\\([`'^"~c])([a-zA-Z])/g, (_m, accent: string, ch: string) => {
    return ACCENT_MAP[accent]?.[ch] ?? ch;
  });

  // Common LaTeX symbols
  s = s.replace(/\\&amp;/g, "&amp;");
  s = s.replace(/\\%/g, "%");
  s = s.replace(/\\#/g, "#");
  s = s.replace(/\\\$/g, "$");

  // Greek letters and common macros
  const greekMap: Record<string, string> = {
    alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε",
    zeta: "ζ", eta: "η", theta: "θ", iota: "ι", kappa: "κ",
    lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π",
    rho: "ρ", sigma: "σ", tau: "τ", upsilon: "υ", phi: "φ",
    chi: "χ", psi: "ψ", omega: "ω",
    Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ",
    Pi: "Π", Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
    infty: "∞", times: "×", cdot: "·", cdots: "⋯", ldots: "…",
    leq: "≤", geq: "≥", neq: "≠", approx: "≈", sim: "∼",
    pm: "±", mp: "∓", ell: "ℓ", hbar: "ℏ", nabla: "∇",
    partial: "∂", forall: "∀", exists: "∃", emptyset: "∅",
    subset: "⊂", supset: "⊃", cup: "∪", cap: "∩",
    rightarrow: "→", leftarrow: "←", Rightarrow: "⇒", Leftarrow: "⇐",
    leftrightarrow: "↔", mapsto: "↦",
    star: "⋆", circ: "∘", bullet: "•", dagger: "†",
  };

  // \mathbb, \mathfrak, \mathcal — just show the letter
  s = s.replace(/\\math(?:bb|frak|cal|rm|sf|bf|it)\{([^}]*)\}/g, "$1");

  // \text{...}, \mathrm{...}, etc — just show content
  s = s.replace(/\\(?:text|textrm|textit|textbf|operatorname|operatornamewithlimits)\{([^}]*)\}/g, "$1");

  // \widetilde{X} → X̃, \overline{X} → X̄, \hat{X} → X̂
  s = s.replace(/\\widetilde\{([^}]*)\}/g, "$1\u0303");
  s = s.replace(/\\overline\{([^}]*)\}/g, "$1\u0304");
  s = s.replace(/\\hat\{([^}]*)\}/g, "$1\u0302");
  s = s.replace(/\\bar\{([^}]*)\}/g, "$1\u0304");
  s = s.replace(/\\tilde\{([^}]*)\}/g, "$1\u0303");
  s = s.replace(/\\vec\{([^}]*)\}/g, "$1\u20D7");

  // Replace Greek/symbol macros
  for (const [cmd, ch] of Object.entries(greekMap)) {
    s = s.replace(new RegExp(`\\\\${cmd}(?![a-zA-Z])`, "g"), ch);
  }

  // Strip $ delimiters (inline math)
  s = s.replace(/\$/g, "");

  // Subscripts: _{...} or _X
  s = s.replace(/_\{([^}]*)\}/g, "<sub>$1</sub>");
  s = s.replace(/_([a-zA-Z0-9])/g, "<sub>$1</sub>");

  // Superscripts: ^{...} or ^X
  s = s.replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>");
  s = s.replace(/\^([a-zA-Z0-9])/g, "<sup>$1</sup>");

  // Strip remaining \command sequences
  s = s.replace(/\\[a-zA-Z]+/g, "");

  // Strip remaining braces
  s = s.replace(/[{}]/g, "");

  // Collapse multiple spaces
  s = s.replace(/\s{2,}/g, " ").trim();

  return s;
}
