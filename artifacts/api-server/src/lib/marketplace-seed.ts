export interface SeedCategory {
  name: string;
  slug: string;
  description: string;
  icon: string;
  sortOrder: number;
  skills: string[];
}

export const MARKETPLACE_SEED_CATEGORIES: SeedCategory[] = [
  {
    name: "Websites, IT & Software",
    slug: "websites-it-software",
    description: "Web development, backend APIs, cloud infrastructure, cybersecurity, databases, and DevOps.",
    icon: "Code2",
    sortOrder: 1,
    skills: [
      "PHP", "JavaScript", "TypeScript", "Python", "Java", "C#", "C++", "C Programming", "Ruby", "Go",
      "Rust", "Perl", "Scala", "Elixir", "HTML", "HTML5", "CSS", "CSS3", "Sass", "Tailwind CSS",
      "Bootstrap", "React", "Next.js", "Vue.js", "Nuxt.js", "Angular", "Svelte", "Node.js", "Express.js", "NestJS",
      "Django", "Flask", "FastAPI", "Laravel", "Symfony", "CodeIgniter", "Ruby on Rails", "ASP.NET", "Spring Boot", "GraphQL",
      "REST API", "WebSockets", "WordPress", "WooCommerce", "Shopify", "Magento", "Webflow", "Wix", "Squarespace", "Drupal",
      "Joomla", "Bubble.io", "Framer", "Elementor", "MySQL", "PostgreSQL", "MongoDB", "Redis", "SQLite", "SQL Server",
      "Oracle Database", "Firebase", "Supabase", "Prisma", "Drizzle ORM", "ElasticSearch", "AWS", "Google Cloud", "Azure", "Docker",
      "Kubernetes", "Terraform", "CI/CD", "Git", "GitHub Actions", "Linux", "Ubuntu", "Nginx", "Apache", "Cloudflare",
      "Cybersecurity", "Penetration Testing", "Ethical Hacking", "OWASP", "Network Security", "Blockchain", "Solidity", "Web3", "Smart Contracts", "QA Testing",
      "Selenium", "Playwright", "Cypress", "Unit Testing", "Machine Learning", "Deep Learning", "AI Agents", "LLM Integration", "Data Science", "Computer Vision",
      "Natural Language Processing", "Web Scraping", "Chrome Extension", "Automation", "Zapier", "Make.com", "API Integration", "SaaS Development", "Web Design", "Website Design", "Web Development", "Website Development", "Web Hosting", "Frontend Development", "Backend Development", "Full Stack Development", "Responsive Design", "Landing Page Design", "E-commerce Development",
    ],
  },
  {
    name: "Mobile Apps & Computing",
    slug: "mobile-apps-computing",
    description: "iOS, Android, cross-platform mobile apps, wearables, and game development.",
    icon: "Smartphone",
    sortOrder: 2,
    skills: [
      "Android", "iOS", "iPhone", "iPad", "Swift", "SwiftUI", "Objective-C", "Kotlin", "Jetpack Compose", "Flutter",
      "Dart", "React Native", "Expo", "Ionic", "Xamarin", ".NET MAUI", "Mobile App Development", "Mobile App Design", "App Store Optimization", "Google Play Publishing",
      "Firebase Mobile", "Push Notifications", "In-App Purchases", "AR/VR", "ARKit", "ARCore", "Unity", "Unreal Engine", "Godot", "Game Development",
      "2D Game Art", "3D Game Art", "Wear OS", "Apple Watch", "Bluetooth LE", "NFC Integration", "Geolocation", "Offline Sync", "PWA", "Desktop App",
      "Electron", "Tauri", "macOS", "Windows App", "App Testing", "App Bug Fixing", "Cordova", "PhoneGap", "Capacitor", "FlutterFlow",
    ],
  },
  {
    name: "Design, Media & Architecture",
    slug: "design-media-architecture",
    description: "Graphic design, branding, UI/UX, video production, 3D modeling, animation, and architecture.",
    icon: "Palette",
    sortOrder: 3,
    skills: [
      "Logo Design", "Logo Animation", "Graphic Design", "Photoshop", "Adobe Photoshop", "Photo Editing", "Photography", "Illustrator", "Vector Illustration", "Figma", "UI Design", "UX Design", "UI/UX Design",
      "Web Design", "Website Design", "App UI Design", "Wireframing", "Prototyping", "Canva", "InDesign", "CorelDRAW", "Affinity Designer", "Brand Identity", "Brand Guidelines",
      "Business Card Design", "Flyer Design", "Brochure Design", "Poster Design", "Banner Design", "Social Media Design", "Thumbnail Design", "Packaging Design", "Label Design", "Book Cover Design",
      "T-Shirt Design", "Merchandise Design", "Print Design", "Infographic Design", "Presentation Design", "PowerPoint", "Pitch Deck", "Icon Design", "Illustration", "Character Design",
      "Caricature", "Comic Art", "NFT Art", "Video Editing", "Video Production", "Premiere Pro", "After Effects", "Motion Graphics", "DaVinci Resolve", "Final Cut Pro",
      "CapCut", "YouTube Editing", "Short-Form Video", "Reels Editing", "TikTok Editing", "Color Grading", "Audio Editing", "Sound Design", "Podcast Editing", "Voice Over",
      "Music Production", "2D Animation", "3D Animation", "3D Modeling", "3D Rendering", "Blender", "Cinema 4D", "Maya", "3ds Max", "ZBrush",
      "AutoCAD", "Revit", "SketchUp", "Architecture", "Interior Design", "Landscape Design", "Floor Plan", "CAD/CAM", "Product Design", "Industrial Design",
      "Fashion Design", "Pattern Making", "Subtitles & Captions", "Whiteboard Animation", "Explainer Video", "Corporate Video", "Drone Photography", "Wedding Editing", "Typography", "Editorial Design",
    ],
  },
  {
    name: "Writing & Content",
    slug: "writing-content",
    description: "Copywriting, blog articles, SEO content, technical writing, editing, and ghostwriting.",
    icon: "PenTool",
    sortOrder: 4,
    skills: [
      "Copywriting", "Content Writing", "Article Writing", "Blog Writing", "SEO Writing", "Ghostwriting", "Technical Writing", "Creative Writing", "Academic Writing", "Research Writing",
      "Proofreading", "Editing", "Copy Editing", "Line Editing", "Book Writing", "eBook Writing", "Fiction Writing", "Screenwriting", "Scriptwriting", "YouTube Script",
      "Podcast Script", "Speech Writing", "Press Release", "Newsletter Writing", "Email Copywriting", "Sales Copy", "Landing Page Copy", "Product Descriptions", "UX Writing", "Microcopy",
      "Grant Writing", "Proposal Writing", "Business Plan Writing", "Case Study", "White Paper", "Resume Writing", "CV Writing", "Cover Letter", "LinkedIn Profile Writing", "SOP Writing",
      "Legal Writing", "Medical Writing", "Travel Writing", "Sports Writing", "Finance Writing", "Health Writing", "Food Writing", "Fashion Writing", "Reviews Writing", "Wiki Writing",
      "Journalism", "Storytelling", "Slogan Writing", "Brand Naming", "Tagline Writing", "Transcription", "Caption Writing", "Social Media Copy", "Ad Copy", "Content Strategy",
    ],
  },
  {
    name: "Data Entry & Admin",
    slug: "data-entry-admin",
    description: "Virtual assistance, spreadsheets, CRM management, data processing, and customer support.",
    icon: "Table2",
    sortOrder: 5,
    skills: [
      "Data Entry", "Excel", "Google Sheets", "Microsoft Word", "Microsoft Office", "PDF Conversion", "Data Processing", "Data Cleansing", "Data Mining", "Web Research",
      "Internet Research", "Lead Generation", "List Building", "CRM Management", "Salesforce", "HubSpot", "Zoho CRM", "Airtable", "Notion", "Asana",
      "Trello", "Monday.com", "ClickUp", "Virtual Assistant", "Executive Assistant", "Personal Assistant", "Admin Support", "Calendar Management", "Email Management", "Inbox Management",
      "Travel Planning", "Customer Service", "Customer Support", "Live Chat Support", "Helpdesk", "Zendesk", "Intercom", "Technical Support", "Phone Support", "Cold Calling",
      "Order Processing", "Inventory Management", "Data Annotation", "Image Tagging", "Audio Transcription", "Video Transcription", "Typing", "Copy Typing", "Book Formatting", "Catalog Entry",
      "Shopify Product Upload", "WordPress Data Entry", "eBay Listing", "Amazon Listing", "VBA Macros", "Google Apps Script", "Power BI", "Tableau", "Looker Studio", "SQL Queries",
    ],
  },
  {
    name: "Sales & Marketing",
    slug: "sales-marketing",
    description: "SEO, paid ads, social media marketing, email campaigns, branding, and growth strategy.",
    icon: "TrendingUp",
    sortOrder: 6,
    skills: [
      "SEO", "On-Page SEO", "Off-Page SEO", "Technical SEO", "Local SEO", "Link Building", "Keyword Research", "Semrush", "Ahrefs", "Google Search Console",
      "Google Analytics", "GA4", "Google Ads", "PPC Advertising", "SEM", "Facebook Ads", "Instagram Ads", "Meta Ads Manager", "TikTok Ads", "LinkedIn Ads",
      "YouTube Ads", "Twitter Ads", "Pinterest Ads", "Snapchat Ads", "Social Media Marketing", "Social Media Management", "Instagram Growth", "TikTok Growth", "YouTube Growth", "LinkedIn Marketing",
      "Community Management", "Discord Management", "Telegram Marketing", "Influencer Marketing", "Affiliate Marketing", "Email Marketing", "Mailchimp", "Klaviyo", "Brevo", "ActiveCampaign",
      "ConvertKit", "Cold Email", "SMS Marketing", "WhatsApp Marketing", "Content Marketing", "Digital Marketing", "Marketing Strategy", "Go-To-Market", "Growth Hacking", "Conversion Rate Optimization",
      "Sales Funnel", "ClickFunnels", "GoHighLevel", "Lead Nurturing", "B2B Sales", "B2C Sales", "Account Management", "PR & Outreach", "Brand Strategy", "Market Research",
      "Competitor Analysis", "Amazon PPC", "Amazon FBA Marketing", "App Marketing", "Event Marketing", "Podcast Marketing", "Crowd Funding", "E-commerce Marketing", "Retargeting", "Tag Manager",
    ],
  },
  {
    name: "Business, Accounting, Human Resources & Legal",
    slug: "business-accounting-hr-legal",
    description: "Bookkeeping, tax, CFO advisory, recruiting, HR policy, contracts, and business consulting.",
    icon: "Briefcase",
    sortOrder: 7,
    skills: [
      "Accounting", "Bookkeeping", "QuickBooks", "Xero", "Wave Accounting", "FreshBooks", "Zoho Books", "SAP", "Tally", "Tax Preparation",
      "Tax Planning", "VAT Filing", "Payroll", "Financial Analysis", "Financial Modeling", "Financial Forecasting", "Budgeting", "Auditing", "Accounts Payable", "Accounts Receivable",
      "Bank Reconciliation", "CFO Consulting", "Fundraising", "Investor Relations", "Valuation", "Business Consulting", "Management Consulting", "Business Strategy", "Operations Management", "Project Management",
      "Agile", "Scrum", "Kanban", "PMP", "Risk Management", "Change Management", "Business Development", "Partnerships", "Startup Advisory", "Market Entry",
      "Human Resources", "Recruiting", "Talent Sourcing", "Technical Recruiting", "Onboarding", "Employee Handbook", "HR Compliance", "Performance Management", "Compensation Design", "Training & Development",
      "Legal Consulting", "Contract Drafting", "Contract Review", "NDA Drafting", "Privacy Policy", "Terms of Service", "GDPR Compliance", "Trademark", "Patent", "Copyright",
      "Corporate Law", "Employment Law", "Immigration Law", "Intellectual Property", "Legal Research", "Paralegal", "Regulatory Compliance", "Real Estate Consulting", "Insurance Advisory", "Property Management",
    ],
  },
  {
    name: "Engineering & Science",
    slug: "engineering-science",
    description: "Electrical, mechanical, civil engineering, PCB design, MATLAB, physics, and biotech.",
    icon: "Cpu",
    sortOrder: 8,
    skills: [
      "Electrical Engineering", "Electronics", "PCB Design", "KiCad", "Altium Designer", "Eagle CAD", "Arduino", "Raspberry Pi", "ESP32", "Embedded Systems",
      "Firmware Development", "IoT", "Microcontrollers", "FPGA", "Verilog", "VHDL", "Circuit Design", "Power Systems", "Solar Energy", "HVAC",
      "Mechanical Engineering", "SolidWorks", "AutoCAD Mechanical", "Fusion 360", "CATIA", "PTC Creo", "Finite Element Analysis", "CFD", "ANSYS", "Mechatronics",
      "Robotics", "3D Printing", "CNC Programming", "Sheet Metal", "Civil Engineering", "Structural Engineering", "Survey Engineering", "Geotechnical", "Transportation Engineering", "Hydraulic Engineering",
      "MATLAB", "Simulink", "LabVIEW", "Chemical Engineering", "Process Engineering", "Petroleum Engineering", "Aerospace Engineering", "Biomedical Engineering", "Environmental Engineering", "Materials Science",
      "Physics", "Mathematics", "Statistics", "R Programming", "SPSS", "Stata", "Chemistry", "Biology", "Bioinformatics", "Data Modeling",
    ],
  },
  {
    name: "Product Sourcing & Manufacturing",
    slug: "product-sourcing-manufacturing",
    description: "Supplier sourcing, Alibaba procurement, quality control, logistics, and private labeling.",
    icon: "Package",
    sortOrder: 9,
    skills: [
      "Product Sourcing", "China Sourcing", "Alibaba Sourcing", "1688 Sourcing", "Supplier Verification", "Factory Audit", "Quality Inspection", "Quality Control", "Negotiation", "Procurement",
      "Supply Chain", "Logistics", "Freight Forwarding", "Customs Clearance", "Import/Export", "Amazon FBA Sourcing", "Dropshipping Sourcing", "Private Label", "OEM/ODM", "Wholesale Sourcing",
      "Inventory Planning", "Sample Inspection", "BOM Creation", "Packaging Sourcing", "Textile Sourcing", "Electronics Sourcing", "Apparel Manufacturing", "Cosmetics Manufacturing", "Product Prototyping", "Packaging Engineering",
    ],
  },
  {
    name: "Translation & Languages",
    slug: "translation-languages",
    description: "Professional human translation, localization, subtitling, and interpretation.",
    icon: "Languages",
    sortOrder: 10,
    skills: [
      "Translation", "English", "Spanish", "French", "German", "Portuguese", "Italian", "Dutch", "Russian", "Ukrainian",
      "Polish", "Swedish", "Norwegian", "Danish", "Finnish", "Greek", "Turkish", "Arabic", "Hebrew", "Persian",
      "Hindi", "Urdu", "Bengali", "Punjabi", "Tamil", "Telugu", "Chinese Simplified", "Chinese Traditional", "Japanese", "Korean",
      "Vietnamese", "Thai", "Indonesian", "Malay", "Tagalog", "Swahili", "Yoruba", "Igbo", "Hausa", "Amharic",
      "Website Localization", "App Localization", "Game Localization", "Subtitling", "Closed Captioning", "Dubbing Script", "Interpretation", "Certified Translation", "Medical Translation", "Legal Translation",
    ],
  },
  {
    name: "Local Jobs & Services",
    slug: "local-jobs-services",
    description: "On-site photography, delivery, repairs, tutoring, events, fitness, and local services.",
    icon: "MapPin",
    sortOrder: 11,
    skills: [
      "Local Photography", "Event Photography", "Videography", "Drone Pilot", "Event Planning", "Catering", "DJ Services", "MC & Hosting", "Sound & Lighting", "Interior Painting",
      "Carpentry", "Plumbing", "Electrical Repair", "Handyman", "AC Repair", "Appliance Repair", "Moving & Packing", "Courier & Delivery", "Errand Running", "Field Research",
      "Mystery Shopping", "Brand Ambassador", "Flyer Distribution", "Property Inspection", "Real Estate Photography", "Home Staging", "Cleaning Services", "Auto Detailing", "Tutoring", "Math Tutoring",
      "English Tutoring", "Music Lessons", "Fitness Coaching", "Personal Training", "Nutrition Coaching", "Yoga Instruction", "Hair & Makeup", "Tailoring", "Security Guard", "Driver Services",
    ],
  },
];

export interface SeedPlan {
  slug: string;
  name: string;
  monthlyPrice: number;
  bidLimit: number;
  maxSkills: number;
  featuredBids: number;
  sealedBids: number;
  feePctOverride: number | null;
  profileBoost: boolean;
  description: string;
  sortOrder: number;
}

export const MARKETPLACE_SEED_PLANS: SeedPlan[] = [
  {
    slug: "free",
    name: "Free",
    monthlyPrice: 0,
    bidLimit: 8,
    maxSkills: 10,
    featuredBids: 0,
    sealedBids: 0,
    feePctOverride: null,
    profileBoost: false,
    description: "Get started on PayGigs Freelance with essential bidding and profile tools.",
    sortOrder: 1,
  },
  {
    slug: "basic",
    name: "Basic",
    monthlyPrice: 4.99,
    bidLimit: 30,
    maxSkills: 20,
    featuredBids: 2,
    sealedBids: 2,
    feePctOverride: 9,
    profileBoost: false,
    description: "Great for active freelancers growing their client pipeline.",
    sortOrder: 2,
  },
  {
    slug: "plus",
    name: "Plus",
    monthlyPrice: 9.99,
    bidLimit: 75,
    maxSkills: 35,
    featuredBids: 5,
    sealedBids: 5,
    feePctOverride: 8,
    profileBoost: true,
    description: "Boosted visibility, more skills, and discounted freelancer fees.",
    sortOrder: 3,
  },
  {
    slug: "professional",
    name: "Professional",
    monthlyPrice: 24.99,
    bidLimit: 200,
    maxSkills: 60,
    featuredBids: 15,
    sealedBids: 15,
    feePctOverride: 6.5,
    profileBoost: true,
    description: "Built for full-time specialists and growing agencies.",
    sortOrder: 4,
  },
  {
    slug: "premier",
    name: "Premier",
    monthlyPrice: 49.99,
    bidLimit: 1000,
    maxSkills: 100,
    featuredBids: 50,
    sealedBids: 50,
    feePctOverride: 5,
    profileBoost: true,
    description: "Maximum reach, highest bid limits, and our lowest platform commission.",
    sortOrder: 5,
  },
];

export const DEFAULT_MARKETPLACE_SETTINGS = {
  clientFeePct: 3,
  freelancerFeePct: 10,
  contestFeePct: 5,
  withdrawalFeePct: 2,
  featuredProjectFee: 5,
  urgentProjectFee: 4,
  privateProjectFee: 6,
  sealedProjectFee: 5,
  ndaProjectFee: 7,
  featuredBidFee: 1.5,
  sealedBidFee: 1,
  sponsoredBidFee: 2.5,
  escrowHoldDays: 3,
  minWithdrawalAmount: 10,
  bannedWords: ["scam", "fraud", "telegram hack", "crypto drainer", "western union"],
  blockContactInfoInChat: true,
};

export interface SeedExam {
  title: string;
  skillSlug: string;
  categoryName: string;
  durationMinutes: number;
  passScore: number;
  questions: Array<{ q: string; options: string[]; answer: number }>;
}

export const MARKETPLACE_SEED_EXAMS: SeedExam[] = [
  {
    title: "Web Development Fundamentals",
    skillSlug: "javascript",
    categoryName: "Websites, IT & Software",
    durationMinutes: 10,
    passScore: 70,
    questions: [
      { q: "Which HTTP method is idempotent and typically used to replace a resource?", options: ["POST", "PUT", "PATCH", "CONNECT"], answer: 1 },
      { q: "In JavaScript, which statement properly declares a block-scoped constant?", options: ["var x = 1", "const x = 1", "static x = 1", "def x = 1"], answer: 1 },
      { q: "Which status code indicates a resource was successfully created?", options: ["200", "201", "204", "301"], answer: 1 },
      { q: "What prevents SQL injection in parameterized queries?", options: ["Base64 encoding", "Separating SQL structure from user data values", "Trimming whitespace", "Using GET requests"], answer: 1 },
      { q: "Which React hook runs side effects after render?", options: ["useMemo", "useRef", "useEffect", "useReducer"], answer: 2 },
    ],
  },
  {
    title: "Graphic & Brand Design Mastery",
    skillSlug: "logo-design",
    categoryName: "Design, Media & Architecture",
    durationMinutes: 10,
    passScore: 70,
    questions: [
      { q: "Which file format is best suited for a scalable vector logo?", options: ["JPEG", "SVG", "BMP", "GIF"], answer: 1 },
      { q: "What color model is standard for commercial print materials?", options: ["RGB", "CMYK", "HSV", "Hex"], answer: 1 },
      { q: "What does kerning refer to in typography?", options: ["Line height", "Space between two specific characters", "Font weight", "Text alignment"], answer: 1 },
      { q: "Which contrast ratio meets WCAG AA for normal body text?", options: ["2.0:1", "3.0:1", "4.5:1", "1.5:1"], answer: 2 },
      { q: "Why should a logo work in single-color monochrome?", options: ["Faster downloads", "Ensures versatility across print, stamps, and dark/light backgrounds", "Avoids licensing", "Smaller file headers"], answer: 1 },
    ],
  },
  {
    title: "SEO & Digital Marketing Essentials",
    skillSlug: "seo",
    categoryName: "Sales & Marketing",
    durationMinutes: 10,
    passScore: 70,
    questions: [
      { q: "Which HTML element defines the clickable headline in search results?", options: ["<meta name='author'>", "<title>", "<span>", "<aside>"], answer: 1 },
      { q: "What does CTR stand for in paid ads and search?", options: ["Cost To Rank", "Click-Through Rate", "Conversion Tracking Rule", "Client Target Ratio"], answer: 1 },
      { q: "Which tag helps prevent duplicate content issues across similar URLs?", options: ["rel='canonical'", "rel='prefetch'", "rel='noopener'", "rel='icon'"], answer: 0 },
      { q: "What is a primary benefit of Core Web Vitals optimization?", options: ["More server storage", "Improved page experience and search visibility", "Shorter domain names", "Automatic backlinks"], answer: 1 },
      { q: "Which metric measures the percentage of ad spend returned in revenue?", options: ["ROAS", "CPM", "Bounce Rate", "Impressions"], answer: 0 },
    ],
  },
  {
    title: "Copywriting & Content Strategy",
    skillSlug: "copywriting",
    categoryName: "Writing & Content",
    durationMinutes: 10,
    passScore: 70,
    questions: [
      { q: "In copywriting, what does AIDA stand for?", options: ["Action, Interest, Design, Ask", "Attention, Interest, Desire, Action", "Analyze, Inform, Deliver, Audit", "Audience, Idea, Draft, Approve"], answer: 1 },
      { q: "What makes a landing page headline stronger?", options: ["Vague buzzwords", "A clear, specific benefit for the target reader", "All uppercase long paragraphs", "Hiding the product value"], answer: 1 },
      { q: "Which voice generally increases clarity in business writing?", options: ["Active voice", "Double passive voice", "Fragmented jargon", "Overly academic prose"], answer: 0 },
      { q: "What is a CTA?", options: ["Content Time Analysis", "Call To Action", "Creative Text Audit", "Customer Trade Agreement"], answer: 1 },
      { q: "When writing for web readers, how should long paragraphs be handled?", options: ["Never use headings", "Break into short scannable paragraphs with clear subheadings", "Use 10px light gray text", "Remove all punctuation"], answer: 1 },
    ],
  },
  {
    title: "Data Entry, Excel & Admin Proficiency",
    skillSlug: "excel",
    categoryName: "Data Entry & Admin",
    durationMinutes: 10,
    passScore: 70,
    questions: [
      { q: "Which Excel function adds values in a range that meet a single condition?", options: ["COUNT", "SUMIF", "CONCAT", "TRIM"], answer: 1 },
      { q: "Which function removes extra leading and trailing spaces from text?", options: ["LEFT", "CLEAN", "TRIM", "LEN"], answer: 2 },
      { q: "Which modern Excel lookup replaces many VLOOKUP use cases safely?", options: ["XLOOKUP", "MID", "ROUND", "TODAY"], answer: 0 },
      { q: "What is the safest way to verify duplicate entries in a spreadsheet?", options: ["Delete random rows", "Use Conditional Formatting or Remove Duplicates on a backup copy", "Sort only one column", "Convert to image"], answer: 1 },
      { q: "Why should formulas be used instead of hardcoded calculated totals?", options: ["Looks brighter", "Updates automatically when underlying data changes", "Smaller font size", "Disables filtering"], answer: 1 },
    ],
  },
];

export function slugifyMarketplace(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || "item"
  );
}
