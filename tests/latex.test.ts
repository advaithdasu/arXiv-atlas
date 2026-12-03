import { describe, it, expect } from "vitest";
import { latexToHtml } from "../src/lib/latex";

describe("latexToHtml", () => {
  it("escapes < and > in math instead of producing tags", () => {
    const html = latexToHtml("Hardy inequalities for $1<p<2$");
    expect(html).toBe("Hardy inequalities for 1&lt;p&lt;2");
    expect(html).not.toContain("<p");
  });

  it("escapes raw HTML in titles", () => {
    expect(latexToHtml("<img src=x onerror=alert(1)>")).toBe(
      "&lt;img src=x onerror=alert(1)&gt;"
    );
  });

  it("escapes bare ampersands and handles \\&", () => {
    expect(latexToHtml("S&P500 and R\\&D")).toBe("S&amp;P500 and R&amp;D");
  });

  it("still renders sub/superscripts, accents and Greek", () => {
    expect(latexToHtml("MoS$_2$ and $x^{2}$")).toBe("MoS<sub>2</sub> and x<sup>2</sup>");
    expect(latexToHtml('Schr\\"odinger')).toBe("Schrödinger");
    expect(latexToHtml("$\\alpha$-decay")).toBe("α-decay");
  });
});
