import { describe, it, expect } from 'vitest';
import { compileMarkdown, compileInlineMarkdown, escapeHtml } from './render.js';

describe('Rendering Engine', () => {
  describe('compileMarkdown', () => {
    it('should render basic headers', () => {
      expect(compileMarkdown('# Header 1')).toContain('<h1>Header 1</h1>');
      expect(compileMarkdown('## Header 2')).toContain('<h2>Header 2</h2>');
    });

    it('should render lists', () => {
      const output = compileMarkdown('- Item 1\n- Item 2');
      expect(output).toContain('<ul>');
      expect(output).toContain('<li>Item 1</li>');
      expect(output).toContain('<li>Item 2</li>');
    });

    it('should render bold and italic text', () => {
      const output = compileMarkdown('**bold** and *italic*');
      expect(output).toContain('<strong>bold</strong>');
      expect(output).toContain('<em>italic</em>');
    });

    it('should transform mermaid code blocks', () => {
      const md = '```mermaid\ngraph TD;\nA-->B;\n```';
      const output = compileMarkdown(md);
      expect(output).toContain('<pre class="mermaid">graph TD;\nA-->B;</pre>');
    });

    it('should handle empty input', () => {
      expect(compileMarkdown('')).toBe('');
      expect(compileMarkdown(null)).toBe('');
    });

    it('should render Holiday Pardon easter egg banner for cookie or sharing deeds', () => {
      const output = compileMarkdown('Barnaby left out extra cookies by the hearth.');
      expect(output).toContain('holiday-pardon-banner');
      expect(output).toContain('Holiday Pardon Detected');
    });
  });

  describe('compileInlineMarkdown', () => {
    it('should render inline bold', () => {
      expect(compileInlineMarkdown('**bold**')).toContain('<strong>bold</strong>');
    });

    it('should render inline code', () => {
      expect(compileInlineMarkdown('`code`')).toContain('<code>code</code>');
    });
  });

  describe('escapeHtml', () => {
    it('should escape special characters', () => {
      expect(escapeHtml('<script>alert("xss")</script>'))
        .toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
      expect(escapeHtml('Check & Mate')).toBe('Check &amp; Mate');
    });
  });
});
