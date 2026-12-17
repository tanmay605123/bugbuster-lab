export const PROVIDER_GUIDES = {
  OpenAI: {
    name: 'OpenAI',
    rotateUrl: 'https://platform.openai.com/api-keys',
    rotateLabel: 'Open OpenAI API keys page',
    logsTip: 'Check Organization → Usage & Billing in the OpenAI Dashboard for unexpected token spikes or unknown models.',
  },
  Anthropic: {
    name: 'Anthropic',
    rotateUrl: 'https://console.anthropic.com/settings/keys',
    rotateLabel: 'Open Anthropic Console keys',
    logsTip: 'Review Console → Usage and Cost for sudden API calls outside your active apps.',
  },
  AWS: {
    name: 'AWS',
    rotateUrl: 'https://console.aws.amazon.com/iamv2/home#/security_credentials',
    rotateLabel: 'Open AWS IAM Security Credentials',
    logsTip: 'Open AWS CloudTrail Event History and AWS Cost Explorer to check for unknown EC2 launches or IAM changes.',
  },
  'Google Cloud': {
    name: 'Google Cloud',
    rotateUrl: 'https://console.cloud.google.com/apis/credentials',
    rotateLabel: 'Open Google Cloud Credentials',
    logsTip: 'Review APIs & Services → Metrics and Cloud Billing Reports for unauthorized quota usage.',
  },
  Firebase: {
    name: 'Firebase',
    rotateUrl: 'https://console.firebase.google.com/',
    rotateLabel: 'Open Firebase Console',
    logsTip: 'Inspect Firebase Authentication logs, Firestore reads, and Admin SDK service account activity.',
  },
  Stripe: {
    name: 'Stripe',
    rotateUrl: 'https://dashboard.stripe.com/apikeys',
    rotateLabel: 'Open Stripe API keys page',
    logsTip: 'Inspect Developers → Logs and Events for unknown charges, refunds, or payout edits.',
  },
  GitHub: {
    name: 'GitHub',
    rotateUrl: 'https://github.com/settings/tokens',
    rotateLabel: 'Open GitHub Personal Access Tokens',
    logsTip: 'Check Settings → Security log for unrecognized repo clones, PAT events, or SSH key additions.',
  },
  'MongoDB Atlas': {
    name: 'MongoDB Atlas',
    rotateUrl: 'https://cloud.mongodb.com/',
    rotateLabel: 'Open MongoDB Atlas Database Access',
    logsTip: 'Check Database Access & Network Access IP lists, and inspect cluster activity metrics.',
  },
  Supabase: {
    name: 'Supabase',
    rotateUrl: 'https://supabase.com/dashboard',
    rotateLabel: 'Open Supabase Project Settings',
    logsTip: 'Check Project Settings → API & Auth Logs for unexpected service-role queries or row exports.',
  },
  Twilio: {
    name: 'Twilio',
    rotateUrl: 'https://console.twilio.com/',
    rotateLabel: 'Open Twilio Console Keys',
    logsTip: 'Inspect Monitor → Logs → Calls & Messaging for unauthorized SMS/voice traffic spikes.',
  },
  SendGrid: {
    name: 'SendGrid',
    rotateUrl: 'https://app.sendgrid.com/settings/api_keys',
    rotateLabel: 'Open SendGrid API Keys',
    logsTip: 'Inspect Activity Feed and Stats for phishing bounces or bulk outbound volume spikes.',
  },
  Cloudinary: {
    name: 'Cloudinary',
    rotateUrl: 'https://console.cloudinary.com/settings/security',
    rotateLabel: 'Open Cloudinary Security Settings',
    logsTip: 'Check Reports & Analytics → Usage for unexpected bandwidth or transformation credits used.',
  },
  Generic: {
    name: 'Provider Dashboard',
    rotateUrl: 'https://docs.github.com/en/code-security/secret-scanning/about-secret-scanning',
    rotateLabel: 'View key rotation checklist',
    logsTip: 'Sign in to the service that issued this key, generate a replacement credential, revoke the leaked one, and inspect audit logs.',
  },
};

export function getProviderGuide(provider) {
  return PROVIDER_GUIDES[provider] || PROVIDER_GUIDES.Generic;
}

export const ENV_REPLACEMENT_EXAMPLES = {
  Node: {
    removed: "const API_KEY = 'REDACTED_HARDCODED_VALUE';",
    added: 'const API_KEY = process.env.SERVICE_API_KEY;\nif (!API_KEY) throw new Error("Missing SERVICE_API_KEY env var");',
    note: 'Load `.env` locally with `node --env-file=.env` or `dotenv`, and set `SERVICE_API_KEY` in hosting settings.',
  },
  Python: {
    removed: 'API_KEY = "REDACTED_HARDCODED_VALUE"',
    added: 'import os\nAPI_KEY = os.environ["SERVICE_API_KEY"]',
    note: 'Use `python-dotenv` locally and keep `.env` listed in `.gitignore`.',
  },
  Java: {
    removed: 'String apiKey = "REDACTED_HARDCODED_VALUE";',
    added: 'String apiKey = System.getenv("SERVICE_API_KEY");',
    note: 'Configure the environment variable in your runtime container or CI secrets.',
  },
  PHP: {
    removed: '$apiKey = "REDACTED_HARDCODED_VALUE";',
    added: '$apiKey = getenv("SERVICE_API_KEY") ?: $_ENV["SERVICE_API_KEY"];',
    note: 'Store runtime secrets outside `public_html` in server environment variables.',
  },
  'Frontend (Vite)': {
    removed: 'const SECRET = "REDACTED_HARDCODED_VALUE";',
    added: '// Move sensitive secrets to your backend API route!\nconst publicConfig = import.meta.env.VITE_PUBLIC_CLIENT_ID;',
    note: 'Warning: All `VITE_*` browser variables are bundled publicly! Never put private API keys in frontend Vite code — proxy requests through your backend instead.',
  },
};

export function buildGitHistoryCommands(filePath = '.env') {
  const safePath = String(filePath || '.env').replace(/["'`;$|&]/g, '');
  return {
    filterRepo: `# Recommended: remove ${safePath} from all git commits\npip install git-filter-repo\ngit filter-repo --invert-paths --path "${safePath}"\ngit push --force --all\ngit push --force --tags`,
    bfg: `# Alternative using BFG Repo-Cleaner\nbfg --delete-files "${safePath.split('/').pop() || '.env'}"\ngit reflog expire --expire=now --all && git gc --prune=now --aggressive\ngit push --force`,
  };
}

export const GITLEAKS_PRECOMMIT_SNIPPET = `# .pre-commit-config.yaml
repos:
  - repo: https://github.com/gitleaks/gitleaks
    rev: v8.21.2
    hooks:
      - id: gitleaks`;

export function buildNotifyOwnerTemplate(repo = 'repository', username = 'maintainer') {
  return `Hi @${username},\n\nI noticed a possible exposed credential pattern in the public repository \`${repo}\` while running a passive check with BugBuster Lab.\n\nNo exploit or secret extraction was performed. Recommended next steps:\n1. Rotate/revoke any affected key immediately in your provider dashboard.\n2. Remove it from git history using \`git filter-repo\`.\n3. Add \`.env\` to \`.gitignore\` and enable GitHub Push Protection.\n\nHope this helps keep your project safe!`;
}
