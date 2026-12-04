import { useMemo } from 'react';
import katex from 'katex';

// Split text into plain segments and LaTeX segments ($$...$$, \[...\], \(...\), $...$)
const MATH_TOKEN_RE = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?:\\.|[^$\n])+?\$)/g;

function renderLatexSegment(rawToken) {
  let formula = rawToken;
  let displayMode = false;

  if (rawToken.startsWith('$$') && rawToken.endsWith('$$')) {
    formula = rawToken.slice(2, -2);
    displayMode = true;
  } else if (rawToken.startsWith('\\[') && rawToken.endsWith('\\]')) {
    formula = rawToken.slice(2, -2);
    displayMode = true;
  } else if (rawToken.startsWith('\\(') && rawToken.endsWith('\\)')) {
    formula = rawToken.slice(2, -2);
    displayMode = false;
  } else if (rawToken.startsWith('$') && rawToken.endsWith('$')) {
    formula = rawToken.slice(1, -1);
    displayMode = false;
  }

  try {
    return katex.renderToString(formula.trim(), {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
    });
  } catch {
    return null;
  }
}

export function MathText({ text, className = '', as: Component = 'span' }) {
  const parts = useMemo(() => {
    const str = String(text ?? '');
    if (!str) return [];

    const out = [];
    let lastIdx = 0;
    MATH_TOKEN_RE.lastIndex = 0;
    let m;

    while ((m = MATH_TOKEN_RE.exec(str)) !== null) {
      if (m.index > lastIdx) {
        out.push({ type: 'text', value: str.slice(lastIdx, m.index) });
      }
      const token = m[0];
      const html = renderLatexSegment(token);
      if (html) {
        out.push({ type: 'math', html, displayMode: token.startsWith('$$') || token.startsWith('\\[') });
      } else {
        out.push({ type: 'text', value: token });
      }
      lastIdx = MATH_TOKEN_RE.lastIndex;
    }

    if (lastIdx < str.length) {
      out.push({ type: 'text', value: str.slice(lastIdx) });
    }
    return out;
  }, [text]);

  if (!text && text !== 0) return null;

  return (
    <Component className={className}>
      {parts.map((part, idx) =>
        part.type === 'math' ? (
          <span
            key={idx}
            className={part.displayMode ? 'my-2 block overflow-x-auto text-center' : 'inline-block align-middle'}
            dangerouslySetInnerHTML={{ __html: part.html }}
          />
        ) : (
          <span key={idx}>{part.value}</span>
        )
      )}
    </Component>
  );
}

export function RichStudyContent({ content }) {
  const lines = String(content || '').split('\n');

  return (
    <div className="space-y-2 text-sm leading-relaxed text-[#0F172A]">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1" />;
        }
        if (/^\d+\.\s+/.test(line) && line.length < 120) {
          return (
            <h3 key={idx} className="pt-2 text-base font-semibold text-[#0F172A]">
              <MathText text={line} />
            </h3>
          );
        }
        if (line.startsWith('- ') || line.startsWith('• ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1E6BF1]" />
              <div className="min-w-0 flex-1">
                <MathText text={line.slice(2)} />
              </div>
            </div>
          );
        }
        return (
          <p key={idx}>
            <MathText text={line} />
          </p>
        );
      })}
    </div>
  );
}

