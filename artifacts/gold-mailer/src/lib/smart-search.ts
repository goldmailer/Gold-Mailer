export interface SmartSkillItem {
  id: number;
  name: string;
  slug: string;
  categoryId: number;
  categoryName: string;
}

const SKILL_ALIASES: Record<string, string[]> = {
  "web design": ["website design", "site design", "webpage design", "webdesigner", "webdesign", "website designer", "landing page design", "responsive design"],
  "website design": ["web design", "site design", "webdesign", "webpage design", "website designer"],
  "web development": ["website development", "web dev", "webdev", "web developer", "frontend", "backend", "full stack", "site development"],
  "website development": ["web development", "web dev", "webdev", "web developer"],
  "web hosting": ["hosting", "cpanel", "vps", "server setup", "domain setup"],
  "ui design": ["user interface design", "ui/ux", "ui ux", "interface design"],
  "ux design": ["user experience design", "ui/ux", "ui ux", "usability"],
  "ui/ux design": ["ui design", "ux design", "uiux", "user interface", "user experience", "product design"],
  "graphic design": ["graphics", "graphic designer", "visual design", "poster", "flyer"],
  "logo design": ["logo", "brand mark", "logo maker", "branding", "identity"],
  "wordpress": ["wp", "word press", "elementor", "woocommerce"],
  "html": ["html5", "markup"],
  "html5": ["html", "markup"],
  "css": ["css3", "styling", "tailwind"],
  "css3": ["css", "styling"],
  "javascript": ["js", "es6", "ecmascript"],
  "typescript": ["ts"],
  "react": ["reactjs", "react.js", "frontend"],
  "next.js": ["nextjs", "next js", "react"],
  "node.js": ["nodejs", "node js", "express"],
  "php": ["laravel", "wordpress"],
  "seo": ["search engine optimization", "search ranking", "google ranking"],
  "video editing": ["video editor", "edit video", "reels", "tiktok", "youtube editing", "premiere", "capcut"],
  "photo editing": ["photo editor", "retouching", "photoshop", "image editing", "background removal"],
  "photoshop": ["adobe photoshop", "ps", "photo editing", "image editing"],
  "adobe photoshop": ["photoshop", "ps", "photo editing"],
  "figma": ["ui design", "ux design", "prototyping", "wireframing"],
  "copywriting": ["copy writer", "sales copy", "ad copy", "writing"],
  "data entry": ["typing", "spreadsheet", "excel", "copy paste", "admin"],
  "virtual assistant": ["va", "admin assistant", "personal assistant"],
  "social media management": ["smm", "social media", "instagram", "tiktok", "facebook"],
  "e-commerce development": ["ecommerce", "online store", "shopify", "woocommerce"],
  "mobile app development": ["app dev", "android", "ios", "flutter", "react native"],
};

const TOOL_ALIASES: Record<string, string[]> = {
  "adobe photoshop": ["photoshop", "ps", "photo", "image editor"],
  "photoshop": ["adobe photoshop", "ps", "photo"],
  "adobe illustrator": ["illustrator", "ai", "vector"],
  "adobe premiere pro": ["premiere", "pr", "video"],
  "adobe after effects": ["after effects", "ae", "motion"],
  "adobe lightroom": ["lightroom", "lr", "photo retouching"],
  "adobe indesign": ["indesign", "id", "print"],
  "figma": ["fig", "ui", "ux", "prototype"],
  "canva": ["design", "graphics"],
  "capcut": ["cap cut", "video", "reels", "tiktok"],
  "davinci resolve": ["davinci", "video", "color grading"],
  "final cut pro": ["final cut", "fcp", "video"],
  "vs code": ["vscode", "visual studio code", "code editor"],
  "wordpress": ["wp", "word press"],
  "microsoft excel": ["excel", "xls", "spreadsheet"],
  "google sheets": ["sheets", "gsheets", "spreadsheet"],
  "google workspace": ["gsuite", "gmail", "docs", "drive"],
  "microsoft powerpoint": ["powerpoint", "ppt", "slides"],
  "google analytics": ["ga4", "analytics"],
  "google search console": ["gsc", "search console"],
  "meta business suite": ["facebook business", "meta ads", "instagram"],
  "semrush": ["seo"],
  "ahrefs": ["seo"],
};

export function normalizeQuery(str: string): string {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s/-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function compact(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function getAliases(name: string, extraMap: Record<string, string[]>): string[] {
  const key = name.toLowerCase().trim();
  const base = extraMap[key] || [];
  return base.map((a) => normalizeQuery(a));
}

export function getSmartMatchScore(
  rawQuery: string,
  name: string,
  categoryName = "",
  aliasMap: Record<string, string[]> = SKILL_ALIASES
): number | null {
  const q = normalizeQuery(rawQuery);
  if (!q) return 0;

  const qCompact = compact(q);
  const qTokens = q.split(/\s+/).filter(Boolean);
  const normName = normalizeQuery(name);
  const nameCompact = compact(name);
  const nameWords = normName.split(/[\s/-]+/).filter(Boolean);
  const normCat = normalizeQuery(categoryName);
  const aliases = getAliases(name, aliasMap);
  const aliasCompacts = aliases.map((a) => compact(a));

  // 0: Exact name match
  if (normName === q || (qCompact.length >= 2 && nameCompact === qCompact)) {
    return 0;
  }
  // 1: Name starts with query
  if (normName.startsWith(q)) {
    return 1;
  }
  // 2: Exact alias match
  if (aliases.some((a) => a === q || (qCompact.length >= 2 && compact(a) === qCompact))) {
    return 2;
  }
  // 3: Compact name starts with compact query (e.g. "webdesign" -> "Web Design", "webdes" -> "Web Design")
  if (qCompact.length >= 2 && nameCompact.startsWith(qCompact)) {
    return 3;
  }
  // 4: Every token matches the start of a word in the name (e.g. "web des" -> "Web Design")
  if (
    qTokens.length > 0 &&
    qTokens.every((tok) => nameWords.some((w) => w.startsWith(tok)))
  ) {
    return 4;
  }
  // 5: Name contains full query phrase or compact substring
  if (normName.includes(q) || (qCompact.length >= 3 && nameCompact.includes(qCompact))) {
    return 5;
  }
  // 6: Every token appears somewhere inside the name
  if (qTokens.length > 0 && qTokens.every((tok) => normName.includes(tok))) {
    return 6;
  }
  // 7: Alias starts with or contains query / compact query
  if (
    aliases.some((a) => a.startsWith(q)) ||
    (qCompact.length >= 3 && aliasCompacts.some((ac) => ac.startsWith(qCompact)))
  ) {
    return 7;
  }
  if (
    aliases.some((a) => a.includes(q)) ||
    (qCompact.length >= 3 && aliasCompacts.some((ac) => ac.includes(qCompact)))
  ) {
    return 8;
  }
  // 9: Tokens spread across name + aliases (only allow category match if query matches a word in name or alias)
  const nameAndAliases = [normName, ...aliases].join(" ");
  const nameAndAliasesCompact = compact(nameAndAliases);
  if (
    qTokens.length > 0 &&
    qTokens.every(
      (tok) =>
        nameAndAliases.includes(tok) ||
        (tok.length >= 3 && nameAndAliasesCompact.includes(compact(tok)))
    )
  ) {
    return 9;
  }
  // 10: Single-word exact/prefix match in name or alias when category also matches
  if (
    normCat &&
    qTokens.length >= 2 &&
    qTokens.some((tok) => nameWords.some((w) => w.startsWith(tok))) &&
    qTokens.every(
      (tok) =>
        nameAndAliases.includes(tok) ||
        normCat.split(/[\s,/-]+/).some((cw) => cw.startsWith(tok))
    )
  ) {
    return 10;
  }

  return null;
}

export function smartFilterSkills(
  skills: SmartSkillItem[],
  query: string,
  selectedIds: Set<number>,
  limit = 20
): SmartSkillItem[] {
  const q = normalizeQuery(query);
  if (!q) return [];

  const scored: Array<{ skill: SmartSkillItem; score: number }> = [];
  for (const skill of skills) {
    if (selectedIds.has(Number(skill.id))) continue;
    const score = getSmartMatchScore(q, skill.name, skill.categoryName, SKILL_ALIASES);
    if (score !== null) {
      scored.push({ skill, score });
    }
  }

  scored.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    const lenDiff = a.skill.name.length - b.skill.name.length;
    if (lenDiff !== 0) return lenDiff;
    return a.skill.name.localeCompare(b.skill.name);
  });

  return scored.slice(0, limit).map((x) => x.skill);
}

export function smartFilterStrings(
  items: string[],
  query: string,
  selectedLower: Set<string>,
  isTools = false,
  limit = 12
): string[] {
  const q = normalizeQuery(query);
  if (!q) return [];

  const aliasMap = isTools ? TOOL_ALIASES : SKILL_ALIASES;
  const scored: Array<{ item: string; score: number }> = [];
  for (const item of items) {
    if (selectedLower.has(item.trim().toLowerCase())) continue;
    const score = getSmartMatchScore(q, item, "", aliasMap);
    if (score !== null) {
      scored.push({ item, score });
    }
  }

  scored.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    const lenDiff = a.item.length - b.item.length;
    if (lenDiff !== 0) return lenDiff;
    return a.item.localeCompare(b.item);
  });

  return scored.slice(0, limit).map((x) => x.item);
}

function slugifyLocal(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || "skill"
  );
}

const FALLBACK_CATEGORY_SKILLS: Array<{ categoryId: number; categoryName: string; skills: string[] }> = [
  {
    categoryId: 1,
    categoryName: "Websites, IT & Software",
    skills: [
      "Web Design", "Website Design", "Web Development", "Website Development", "Web Hosting",
      "HTML", "HTML5", "CSS", "CSS3", "Sass", "Tailwind CSS", "Bootstrap", "JavaScript", "TypeScript",
      "React", "Next.js", "Vue.js", "Nuxt.js", "Angular", "Svelte", "Node.js", "Express.js", "NestJS",
      "PHP", "Laravel", "Symfony", "CodeIgniter", "Python", "Django", "Flask", "FastAPI", "Java", "C#",
      "C++", "Ruby", "Ruby on Rails", "Go", "Rust", "GraphQL", "REST API", "WebSockets", "WordPress",
      "WooCommerce", "Shopify", "Magento", "Webflow", "Wix", "Squarespace", "Drupal", "Elementor",
      "Bubble.io", "Framer", "MySQL", "PostgreSQL", "MongoDB", "Redis", "SQLite", "Firebase", "Supabase",
      "AWS", "Google Cloud", "Azure", "Docker", "Kubernetes", "CI/CD", "Git", "GitHub", "Linux",
      "Cloudflare", "Cybersecurity", "Penetration Testing", "QA Testing", "Selenium", "Playwright",
      "Machine Learning", "AI Agents", "Web Scraping", "Chrome Extension", "Automation", "Zapier",
      "Make.com", "API Integration", "SaaS Development", "Full Stack Development", "Frontend Development",
      "Backend Development", "Responsive Design", "Landing Page Design", "E-commerce Development",
      "Speed Optimization", "Bug Fixing", "Domain Setup", "cPanel", "SSL Setup",
    ],
  },
  {
    categoryId: 2,
    categoryName: "Mobile Apps & Computing",
    skills: [
      "Android", "iOS", "Swift", "Kotlin", "Flutter", "React Native", "Expo", "Mobile App Development",
      "Mobile App Design", "App UI Design", "App Testing", "PWA", "Unity", "Unreal Engine", "Game Development",
      "FlutterFlow", "Firebase Mobile", "Push Notifications", "App Store Optimization",
    ],
  },
  {
    categoryId: 3,
    categoryName: "Design, Media & Architecture",
    skills: [
      "Graphic Design", "Logo Design", "UI Design", "UX Design", "UI/UX Design", "Brand Identity",
      "Brand Guidelines", "Figma", "Photoshop", "Adobe Photoshop", "Photo Editing", "Illustrator",
      "Adobe Illustrator", "Canva", "InDesign", "CorelDRAW", "Wireframing", "Prototyping", "Banner Design",
      "Flyer Design", "Poster Design", "Brochure Design", "Business Card Design", "Social Media Design",
      "Thumbnail Design", "YouTube Thumbnail Design", "Packaging Design", "Book Cover Design",
      "T-Shirt Design", "Infographic Design", "Presentation Design", "Pitch Deck Design", "Icon Design",
      "Illustration", "Vector Illustration", "Character Design", "Background Removal", "Color Grading",
      "Video Editing", "Video Production", "Premiere Pro", "After Effects", "Motion Graphics",
      "DaVinci Resolve", "Final Cut Pro", "CapCut", "YouTube Video Editing", "Reels Editing",
      "TikTok Editing", "Short-Form Video", "Audio Editing", "Podcast Editing", "Sound Design",
      "Voice Over", "Music Production", "2D Animation", "3D Animation", "3D Modeling", "3D Rendering",
      "Logo Animation", "Blender", "AutoCAD", "Interior Design", "Architecture", "Product Design",
      "Typography", "Subtitles & Captions", "Explainer Video",
    ],
  },
  {
    categoryId: 4,
    categoryName: "Writing & Content",
    skills: [
      "Copywriting", "Content Writing", "Article Writing", "Blog Writing", "SEO Writing", "Ghostwriting",
      "Technical Writing", "Creative Writing", "Proofreading", "Editing", "Copy Editing", "eBook Writing",
      "Scriptwriting", "YouTube Scriptwriting", "Sales Copy", "Email Copywriting", "Landing Page Copy",
      "Product Descriptions", "UX Writing", "Resume Writing", "CV Writing", "Cover Letter", "Grant Writing",
      "Business Plan Writing", "Case Study", "Press Release", "Newsletter Writing", "Ad Copy",
      "Social Media Copy", "Transcription", "Translation",
    ],
  },
  {
    categoryId: 5,
    categoryName: "Data Entry & Admin",
    skills: [
      "Data Entry", "Excel", "Microsoft Excel", "Google Sheets", "Microsoft Word", "Microsoft Office",
      "PDF Conversion", "Data Processing", "Data Cleaning", "Data Mining", "Data Analysis", "Web Research",
      "Internet Research", "Lead Generation", "List Building", "CRM Management", "Salesforce", "HubSpot",
      "Airtable", "Notion", "Asana", "Trello", "ClickUp", "Virtual Assistant", "Executive Assistant",
      "Admin Support", "Calendar Management", "Email Management", "Customer Support", "Customer Service",
      "Live Chat Support", "Order Processing", "Product Listing", "Shopify Product Upload",
      "Power BI", "Tableau", "SQL", "Dashboard Reporting", "Typing",
    ],
  },
  {
    categoryId: 6,
    categoryName: "Sales & Marketing",
    skills: [
      "SEO", "On-Page SEO", "Off-Page SEO", "Technical SEO", "Local SEO", "Link Building", "Keyword Research",
      "Google Analytics", "GA4", "Google Ads", "PPC Advertising", "Facebook Ads", "Instagram Ads",
      "Meta Ads Manager", "TikTok Ads", "LinkedIn Ads", "Social Media Marketing", "Social Media Management",
      "Instagram Growth", "TikTok Growth", "YouTube Growth", "Community Management", "Discord Management",
      "Telegram Management", "Influencer Marketing", "Affiliate Marketing", "Email Marketing", "Mailchimp",
      "Klaviyo", "Cold Email", "SMS Marketing", "WhatsApp Marketing", "Digital Marketing", "Content Marketing",
      "Marketing Strategy", "Growth Hacking", "Conversion Rate Optimization", "Sales Funnel", "Market Research",
      "E-commerce Marketing", "Brand Strategy",
    ],
  },
  {
    categoryId: 7,
    categoryName: "Business, Accounting & Legal",
    skills: [
      "Accounting", "Bookkeeping", "QuickBooks", "Xero", "Tax Preparation", "Payroll", "Financial Analysis",
      "Financial Modeling", "Business Consulting", "Project Management", "Operations Management",
      "Human Resources", "Recruiting", "Legal Consulting", "Contract Drafting", "Privacy Policy",
      "Terms of Service", "GDPR Compliance", "Online Tutoring", "Coaching", "Course Creation",
    ],
  },
];

let builtFallbackCache: SmartSkillItem[] | null = null;

export function getFallbackSkillsCatalog(): SmartSkillItem[] {
  if (builtFallbackCache) return builtFallbackCache;
  const seen = new Set<string>();
  const out: SmartSkillItem[] = [];
  let nextId = -1;
  for (const cat of FALLBACK_CATEGORY_SKILLS) {
    for (const rawName of cat.skills) {
      const name = rawName.trim();
      const key = name.toLowerCase();
      if (!name || seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: nextId--,
        name,
        slug: slugifyLocal(name),
        categoryId: cat.categoryId,
        categoryName: cat.categoryName,
      });
    }
  }
  builtFallbackCache = out;
  return out;
}

export function mergeWithFallbackSkills(apiSkills: SmartSkillItem[]): SmartSkillItem[] {
  const map = new Map<string, SmartSkillItem>();
  for (const s of apiSkills) {
    if (!s?.name) continue;
    map.set(s.name.trim().toLowerCase(), s);
  }
  for (const fb of getFallbackSkillsCatalog()) {
    const key = fb.name.trim().toLowerCase();
    if (!map.has(key)) {
      map.set(key, fb);
    }
  }
  return Array.from(map.values());
}

export function makeCustomSkillItem(name: string): SmartSkillItem {
  const clean = name.trim().replace(/\s+/g, " ");
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = ((hash << 5) - hash + clean.charCodeAt(i)) | 0;
  }
  const negId = -10000 - (Math.abs(hash) % 900000);
  return {
    id: negId,
    name: clean,
    slug: slugifyLocal(clean),
    categoryId: 0,
    categoryName: "Custom",
  };
}
