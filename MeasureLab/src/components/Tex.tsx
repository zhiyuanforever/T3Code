import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

/** LaTeX 公式渲染（KaTeX）。block=true 为独立公式块 */
export function Tex({ children, block = false, className }: { children: string; block?: boolean; className?: string }) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(children, { displayMode: block, throwOnError: false, strict: 'ignore', output: 'html' });
    } catch {
      return children;
    }
  }, [children, block]);
  const Tag = block ? 'div' : 'span';
  return <Tag className={`tex ${block ? 'tex-block' : ''} ${className ?? ''}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
