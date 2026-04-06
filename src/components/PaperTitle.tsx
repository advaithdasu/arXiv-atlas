import { useMemo } from "react";
import { latexToHtml } from "../lib/latex";

export default function PaperTitle({ title }: { title: string }) {
  const html = useMemo(() => latexToHtml(title), [title]);
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}
