/**
 * markdownRenderer.js
 * A lightweight, zero-dependency Markdown parser for rendering GitHub Release Notes safely.
 */

export const markdownRenderer = {
    render(text) {
        if (!text) return '';

        // Basic XSS Prevention - escape HTML brackets before processing markdown
        let safeText = text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');

        // 1. Headers (H1, H2, H3)
        safeText = safeText.replace(/^### (.*$)/gim, '<h4 style="margin-top: 1rem; margin-bottom: 0.5rem; color: var(--rn-text-primary);">$1</h4>');
        safeText = safeText.replace(/^## (.*$)/gim, '<h3 style="margin-top: 1rem; margin-bottom: 0.5rem; color: var(--rn-color-primary);">$1</h3>');
        safeText = safeText.replace(/^# (.*$)/gim, '<h2 style="margin-top: 1rem; margin-bottom: 0.5rem; color: var(--rn-color-primary);">$1</h2>');

        // 2. Bold
        safeText = safeText.replace(/\*\*(.*?)\*\*/gim, '<strong>$1</strong>');

        // 3. Italics
        safeText = safeText.replace(/\*(.*?)\*/gim, '<em>$1</em>');

        // 4. Links
        safeText = safeText.replace(/\[([^\]]+)\]\(([^)]+)\)/gim, '<a href="$2" target="_blank" rel="noopener noreferrer" style="color: var(--rn-color-primary); text-decoration: none;">$1</a>');

        // 5. Unordered Lists
        safeText = safeText.replace(/^\s*[-*+] (.*$)/gim, '<ul style="margin-top: 0.2rem; margin-bottom: 0.2rem; padding-left: 1.5rem;"><li>$1</li></ul>');
        safeText = safeText.replace(/<\/ul>\n<ul style="[^"]+">/gim, '\n'); // Merge adjacent lists (basic)

        // 6. Line breaks for paragraphs (preserve simple text formatting)
        // Convert consecutive newlines to paragraph tags, simple newlines to <br> if not in a block tag.
        safeText = safeText.replace(/\n{2,}/g, '</p><p style="margin-top:0.5rem; margin-bottom:0.5rem;">');
        safeText = `<p style="margin-top:0; margin-bottom:0.5rem;">${safeText}</p>`;
        
        // Cleanup empty paragraphs
        safeText = safeText.replace(/<p[^>]*>\s*<\/p>/g, '');

        return safeText;
    }
};
