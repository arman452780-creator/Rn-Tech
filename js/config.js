// Supabase Configuration
// Replace these with your actual Supabase URL and Anon Key
// On Vercel, you can use build-time replacement or just update this file
const CONFIG = {
    SUPABASE_URL: 'https://ukqhjqytfsuxycunwrfc.supabase.co',
    SUPABASE_ANON_KEY: 'sb_publishable_iie9veVYH4e8anXowQ_LsQ_RWfVyLLf',
    
    // App Configuration Fallbacks (Dynamic values loaded from DB)
    APP_VERSION: "v1.0.0",
    APP_SIZE: "N/A",
    APP_LAST_UPDATED: "Loading...",
    APP_ANDROID_REQ: "8.0+",
    APP_DOWNLOADS_COUNT: "Loading...",
    
    // Provider Configuration
    ACTIVE_PROVIDER: 'GitHub Releases',
    
    // GitHub API Configuration
    GITHUB: {
        OWNER: 'arman452780-creator', // Default fallback, but configurable
        REPO: 'RNTECH-App',
        PAT: '' // Optional: Personal Access Token for higher rate limits
    }
};

export default CONFIG;
