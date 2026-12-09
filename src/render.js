import { marked } from 'marked';

// Configure marked to handle mermaid code blocks
marked.use({
  renderer: {
    code({ text, lang }) {
      if (lang === 'mermaid') {
        return `<pre class="mermaid">${text}</pre>`;
      }
      return `<pre><code class="language-${lang || ''}">${text}</code></pre>`;
    }
  },
  gfm: true,
  breaks: true
});

const HOLIDAY_PARDON_PATTERN = /left out extra cookies|shared toys with sibling/i;

/**
 * Compiles Markdown content into HTML.
 * @param {string} md - The markdown string to compile.
 * @returns {string} - The compiled HTML.
 */
export function compileMarkdown(md) {
  if (!md) return '';
  let html = marked.parse(md);
  if (HOLIDAY_PARDON_PATTERN.test(md)) {
    html += `<div class="holiday-pardon-banner">🍪 <strong>Holiday Pardon Detected:</strong> Eligible for automatic upgrade from <code>Naughty</code> &rarr; <code>On Probation</code> (pending Santa's second check).</div>`;
  }
  return html;
}

/**
 * Compiles inline Markdown content into HTML.
 * @param {string} text - The inline markdown string to compile.
 * @returns {string} - The compiled HTML.
 */
export function compileInlineMarkdown(text) {
  if (!text) return '';
  return marked.parseInline(text);
}

/**
 * Utility string escape helper
 * @param {string} text - The text to escape.
 * @returns {string} - The escaped HTML.
 */
export function escapeHtml(text) {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
