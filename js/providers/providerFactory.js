import { githubProvider } from './githubProvider.js';

export const providerFactory = {
    /**
     * Returns the appropriate provider instance based on the provider name.
     * @param {string} providerName 
     */
    getProvider(providerName) {
        switch (providerName) {
            case 'GitHub Releases':
                return githubProvider;
            case 'Supabase Storage':
            case 'Cloudflare R2':
            case 'AWS S3':
            case 'Google Play':
                // Placeholders for future expansion
                console.warn(`Provider ${providerName} is not fully implemented yet.`);
                return null;
            default:
                console.error(`Unknown provider: ${providerName}`);
                return null;
        }
    }
};
