import { DiscoverPost } from "../pages/Discover";

export const DISCOVER_CATEGORIES = [
  "All",
  "Referral Programs",
  "Websites & Blogs",
  "Crypto & Web3",
  "Affiliate Marketing",
  "YouTube & Videos",
  "Apps & Software",
] as const;

interface NicheTemplate {
  category: string;
  titles: string[];
  domains: string[];
  images: string[];
}

const NICHES: NicheTemplate[] = [
  {
    category: "Referral Programs",
    titles: [
      "Binance Referral: Get up to $100 USDT Trading Fee Rebate Voucher",
      "Bybit Affiliate Link - Claim 30,000 USDT Deposit Welcome Rewards",
      "FreeCash Daily Earning Platform: Cashout instantly to Crypto & PayPal",
      "KuCoin Futures Mystery Box: Win up to 500 USDT on first registration",
      "Cash App Referral Code: Send $5 & get $15 bonus instantly in 2026",
      "Honeygain Passive Income: Share unused bandwidth and earn $50/mo",
      "Pawns.app: Earn cash from surveys and sharing unused internet traffic",
      "Swagbucks Global Referral: Earn SB points & redeem $25 Amazon gift cards",
      "Timebucks Daily Micro-Tasks: Daily payouts with low withdrawal threshold",
      "SproutGigs: Complete simple micro-jobs & earn daily USD payments",
    ],
    domains: [
      "https://accounts.binance.com/register",
      "https://partner.bybit.com/b/vipbonus",
      "https://freecash.com/r/cashreward2026",
      "https://www.kucoin.com/ucenter/signup",
      "https://cash.app/app/bonus2026",
      "https://r.honeygain.me/passivewealth",
      "https://pawns.app?r=smartincome",
      "https://www.swagbucks.com/p/register",
      "https://timebucks.com/?ref=globalworker",
      "https://sproutgigs.com/referral/worknet",
    ],
    images: [
      "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1559526324-4b87b5e36e44?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?w=800&auto=format&fit=crop&q=80",
    ],
  },
  {
    category: "Crypto & Web3",
    titles: [
      "Gate.io Global Trading Festival: Win a Share of $5,000,000 Prize Pool",
      "OKX Mystery Box Airdrop: Claim up to $10,000 in free crypto upon signup",
      "Bitget Copy Trading: Follow top crypto traders with zero upfront fees",
      "Nexo Crypto Interest: Earn up to 16% APY paid out daily on Bitcoin & USDT",
      "Trust Wallet Web3 Pass: Access decentralized apps and staking rewards",
      "Coinbase Learning Rewards: Earn $40 in free tokens taking 2-min crypto quizzes",
    ],
    domains: [
      "https://www.gate.io/signup",
      "https://www.okx.com/join",
      "https://www.bitget.com/expressly",
      "https://nexo.com/ref",
      "https://trustwallet.com/download",
      "https://www.coinbase.com/join",
    ],
    images: [
      "https://images.unsplash.com/photo-1622979135225-d2ba269bc1df?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1621416894569-0f39ed31d247?w=800&auto=format&fit=crop&q=80",
    ],
  },
  {
    category: "Affiliate Marketing",
    titles: [
      "Hostinger Hosting: 75% OFF + Free Domain & SSL with Premium Cloud Plans",
      "Namecheap Domains: Buy .COM domains starting at just $5.98/year with DNS",
      "Shopify $1/mo Trial: Launch your high-converting eCommerce store today",
      "Semrush 14-Day Free Trial: Uncover competitor keywords and scale organic SEO",
      "NordVPN Exclusive Deal: 69% OFF + 3 extra months with ultra-fast servers",
    ],
    domains: [
      "https://www.hostinger.com/promo",
      "https://www.namecheap.com/promos",
      "https://www.shopify.com/free-trial",
      "https://www.semrush.com/trial",
      "https://nordvpn.com/special",
    ],
    images: [
      "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1551836022-d5d88e9218df?w=800&auto=format&fit=crop&q=80",
    ],
  },
  {
    category: "Websites & Blogs",
    titles: [
      "Medium Partner Program: Read top stories & earn by publishing your ideas",
      "Substack Newsletter: Launch your paid newsletter & build direct audience",
      "TechCrunch Disrupt: Latest tech breakdowns, VC funding & startup news",
      "Product Hunt Daily: Discover trending digital tools and AI applications",
    ],
    domains: [
      "https://medium.com/membership",
      "https://substack.com/signup",
      "https://techcrunch.com",
      "https://www.producthunt.com",
    ],
    images: [
      "https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?w=800&auto=format&fit=crop&q=80",
    ],
  },
  {
    category: "YouTube & Videos",
    titles: [
      "Watch: 10 Legit Websites to Make $100 a Day Online in 2026",
      "Tutorial: How to Automate Affiliate Marketing with AI Tools",
      "Crypto Strategy: How to Find 100x Microcap Gems Before Bull Run",
    ],
    domains: [
      "https://www.youtube.com/watch?v=online_income_2026",
      "https://www.youtube.com/watch?v=ai_affiliate_blueprint",
      "https://www.youtube.com/watch?v=crypto_gems_100x",
    ],
    images: [
      "https://images.unsplash.com/photo-1611162617474-5b21e879e113?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?w=800&auto=format&fit=crop&q=80",
    ],
  },
  {
    category: "Apps & Software",
    titles: [
      "TradingView Pro: Advanced financial charts, indicators & market alerts",
      "Notion All-in-One Workspace: Organize tasks, notes, wikis & project docs",
      "Cursor AI Code Editor: Ship entire applications with frontier AI agents",
    ],
    domains: [
      "https://www.tradingview.com/pricing",
      "https://www.notion.so/product",
      "https://www.cursor.com",
    ],
    images: [
      "https://images.unsplash.com/photo-1551650975-87deedd944c3?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1522542550221-31fd19575a2d?w=800&auto=format&fit=crop&q=80",
    ],
  },
];

let cachedPosts: DiscoverPost[] | null = null;

export function generateAll4000FallbackPosts(): DiscoverPost[] {
  if (cachedPosts && cachedPosts.length === 4000) return cachedPosts;

  const list: DiscoverPost[] = [];
  const TOTAL = 4000;

  for (let i = 1; i <= TOTAL; i++) {
    const isAd = i % 15 === 0;
    const niche = NICHES[i % NICHES.length];
    const category = isAd ? "Websites & Blogs" : niche.category;
    const daysAgo = Math.floor((i * 7) % 60) + 1;
    const timeAgo = daysAgo === 1 ? "1d ago" : `${daysAgo}d ago`;

    const rawTitle = niche.titles[i % niche.titles.length];
    const title =
      i > niche.titles.length
        ? `${rawTitle} #${Math.floor(i / niche.titles.length) + 1}`
        : rawTitle;
    const domain = niche.domains[i % niche.domains.length];
    const url = `${domain}?aff=gm_${i}`;
    const img = niche.images[i % niche.images.length];
    const desc = `Verified opportunity for active users. High engagement and fast conversion. Target: ${domain.replace(/^https?:\/\//, "")}`;

    list.push({
      id: i,
      user_id: 1,
      title,
      url,
      category,
      description: desc,
      image_url: img,
      author_name: "Main Admin",
      author_avatar: "MA",
      time_ago: timeAgo,
      likes_count: Math.floor((i * 13) % 150) + 12,
      reward_coins: 50,
      total_budget_coins: 1000,
      remaining_coins: 950,
      spent_coins: 50,
      views_count: Math.floor((i * 29) % 3500) + 40,
      clicks_count: Math.floor((i * 11) % 800) + 10,
      views_24h: Math.floor((i * 7) % 200) + 5,
      clicks_24h: Math.floor((i * 3) % 50) + 2,
      views_7d: Math.floor((i * 17) % 900) + 30,
      clicks_7d: Math.floor((i * 5) % 250) + 10,
      avg_cpi: "0.02",
      avg_cpc: "0.05",
      top_geo_stats: "United States: 42%, Nigeria: 35%, United Kingdom: 18%",
      country: "Worldwide / All Countries",
      status: "approved",
      is_ad: isAd,
      ad_tag: isAd ? "sponsored" : null,
      created_at: new Date(Date.now() - daysAgo * 86400000).toISOString(),
    });
  }

  cachedPosts = list;
  return list;
}

export function getFilteredFallbackPosts(category = "All", search = ""): DiscoverPost[] {
  const all = generateAll4000FallbackPosts();
  const q = search.trim().toLowerCase();

  return all.filter((p) => {
    if (category && category !== "All" && p.category !== category) return false;
    if (q && !p.title.toLowerCase().includes(q) && !(p.description || "").toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });
}
