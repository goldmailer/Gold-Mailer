import { pool } from "@workspace/db";

const MAIN_ADMIN_EMAIL = "gaway8283@gmail.com";
const MAIN_ADMIN_NAME = "Abdulrasheed Adesanya";
const MAIN_ADMIN_AVATAR = "AA";
const ADMIN_COIN_TARGET = 3400000; // 3.4M Discover Coins for Admin

const NICHES = [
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
      "Remotasks AI Annotation: Earn $18 - $28/hr labeling datasets online",
      "Clickworker AI Training: Work from home with weekly SEPA/PayPal payouts",
      "Prime Opinion Surveys: Complete paid online surveys with instant cashout",
      "Yazing Cash Back: Earn up to 20% on top eCommerce brand purchases",
      "Rakuten Rewards: Join today & get a $30 cash bonus on first purchase",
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
      "https://www.remotasks.com/r/earnweekly",
      "https://www.clickworker.com/en/clickworker/?customer=true",
    ],
    images: [
      "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1559526324-4b87b5e36e44?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?w=800&auto=format&fit=crop&q=80",
    ],
  },
  {
    category: "Crypto & Web3",
    titles: [
      "STOP CHASING THE NEXT OPPORTUNITY - Master Solana DeFi Yields",
      "Ethereum L2 Arbitrage Guide: Earn 18.4% APY on stablecoin pairs",
      "Telegram Tap-to-Earn Bot: Join the verified token airdrop snapshot",
      "Uniswap V3 Concentrated Liquidity: Step-by-step passive fee strategy",
      "Bitcoin Lightning Network: Instant zero-fee microtransactions setup",
      "Hyperliquid Perpetual DEX: Trade with 50x leverage & farm points",
      "Sui Network Staking: Best validators yielding 6.8% rewards in 2026",
      "Base Chain Alpha: Top meme coin screening tool with on-chain metrics",
      "Aptos Ecosystem Airdrop Guide: Complete testnet quests for season 3",
      "Polygon zkEVM Bridge: Low gas fee cross-chain swap aggregator",
    ],
    domains: [
      "https://llclickpro.com/cryptoalpha",
      "https://app.uniswap.org/#/swap",
      "https://t.me/CryptoAirdropAlphaBot",
      "https://hyperliquid.xyz/trade",
      "https://defillama.com/yields",
      "https://dexscreener.com/solana",
      "https://birdeye.so/defi-gems",
      "https://coingecko.com/en/portfolio",
    ],
    images: [
      "https://images.unsplash.com/photo-1622979135225-d2ba269bc1df?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1621416894569-0f39ed31d247?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1642543492481-44e81e3914a7?w=800&auto=format&fit=crop&q=80",
    ],
  },
  {
    category: "Affiliate Marketing",
    titles: [
      "ClickBank Top Gravity Offer: The 7-Figure Affiliate Funnel Blueprint",
      "Digistore24 Secret Funnel: How affiliates earn $450/day on automated autopilot",
      "JVZoo Product Launch: Early bird VIP access to the AI Video Creation Suite",
      "WarriorPlus High-Converting Offer: 100% Commission on front-end sales",
      "Amazon Associates 2026: Niche affiliate website generating $3k/mo passive",
      "High-Ticket Affiliate Program: Earn $1,200 commission per closed client",
      "TikTok Organic Dropshipping: Zero ad-spend viral product marketing",
      "Pinterest Traffic Machine: Drive 50,000 monthly blog clicks without ads",
    ],
    domains: [
      "https://hop.clickbank.net/?affiliate=fastgrowth",
      "https://www.digistore24.com/redir/482912/profitking",
      "https://warriorplus.com/o2/a/x891km/0",
      "https://jvzoo.com/c/81923/exclusive",
      "https://affiliate-program.amazon.com",
      "https://impact.com/advertiser/affiliate-network",
    ],
    images: [
      "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1551836022-d5d88e9218df?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1553877522-43269d4ea984?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1434626881859-194d67b2b86f?w=800&auto=format&fit=crop&q=80",
    ],
  },
  {
    category: "Websites & Blogs",
    titles: [
      "SaaS Growth Breakdown: How indie founder scaled from $0 to $15k MRR in 8 months",
      "Next.js 15 & Supabase: The ultimate full-stack boilerplate for creators",
      "SEO Secrets for 2026: Rank #1 on Google with high topical authority hubs",
      "Digital Nomad Tax Guide: How remote entrepreneurs save up to 40% globally",
      "Newsletter Launchpad: Grow to 10,000 engaged subscribers with Substack",
      "Micro-SaaS Ideas: 25 profitable B2B tool ideas ready to build this weekend",
      "Shopify Store Optimization: Increase checkout conversion rates by 34%",
      "Freelance Web Developer Rate Guide: How to charge $5,000+ per website project",
    ],
    domains: [
      "https://indiehackers.com/post/growth-journey",
      "https://producthunt.com/posts/saas-launchpad",
      "https://medium.com/@techcreator/fullstack-guide",
      "https://substack.com/@entrepreneurnews",
      "https://dev.to/prodeveloper/nextjs-boilerplate",
      "https://news.ycombinator.com/item?id=381928",
    ],
    images: [
      "https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=800&auto=format&fit=crop&q=80",
      "https://images.unsplash.com/photo-1486312338219-ce68d2c6f44d?w=800&auto=format&fit=crop&q=80",
    ],
  },
];

const AD_TEMPLATES = [
  {
    title: "Sponsored: Monetag Push Notification Network - 100% Fill Rate",
    description: "Monetize worldwide desktop & mobile web traffic with high eCPM on-screen push ads.",
    url: "https://monetag.com/?ref=publisher-network",
    imageUrl: "https://images.unsplash.com/photo-1563986768609-322da13575f3?w=800&auto=format&fit=crop&q=80",
  },
  {
    title: "Sponsored Ad: High Converting In-Page Push & Smartlink Ads",
    description: "Clean ads with instant payout and highest international ad revenue rates.",
    url: "https://monetag.com/publishers/in-page-push/",
    imageUrl: "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&auto=format&fit=crop&q=80",
  },
];

export async function seed4000DiscoverPosts() {
  console.log("Starting 4,000 Discover Posts Seeding for Admin...");
  const client = await pool.connect();
  try {
    // 1. Get or create Main Admin user: gaway8283@gmail.com
    let adminRes = await client.query(
      `SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [MAIN_ADMIN_EMAIL]
    );
    let adminId = adminRes.rows[0]?.id;

    if (!adminId) {
      const newAdmin = await client.query(
        `INSERT INTO users (email, password_hash, plain_password, first_name, last_name, is_admin, is_verified, profile_complete, discover_coins, coins, country)
         VALUES ($1, 'pbkdf2_admin_placeholder', '', 'Abdulrasheed', 'Adesanya', true, true, true, $2, $2, 'NG')
         RETURNING id`,
        [MAIN_ADMIN_EMAIL, ADMIN_COIN_TARGET]
      );
      adminId = newAdmin.rows[0].id;
    } else {
      // Top up admin discover coin balance to 3,400,000 coins (3.4M)
      await client.query(
        `UPDATE users 
         SET discover_coins = $1, 
             coins = $1, 
             is_admin = true,
             first_name = 'Abdulrasheed',
             last_name = 'Adesanya'
         WHERE id = $2`,
        [ADMIN_COIN_TARGET, adminId]
      );
    }
    console.log(`Main admin (${MAIN_ADMIN_EMAIL}) set with 3,400,000 coins and name ${MAIN_ADMIN_NAME}!`);

    // 2. Count existing discover posts
    const countRes = await client.query(`SELECT COUNT(*) AS total FROM discover_posts`);
    const currentCount = parseInt(countRes.rows[0]?.total || "0", 10);
    console.log(`Current discover posts in database: ${currentCount}`);

    // If posts already exist, ensure all are assigned to admin and active
    if (currentCount > 0) {
      await client.query(
        `UPDATE discover_posts 
         SET user_id = $1, 
             author_name = $2, 
             author_avatar = $3, 
             status = 'active',
             is_active = true,
             visibility = 'public'`,
        [adminId, MAIN_ADMIN_NAME, MAIN_ADMIN_AVATAR]
      );
    }

    const needed = Math.max(0, 4000 - currentCount);
    if (needed > 0) {
      console.log(`Generating ${needed} realistic Discover posts assigned to admin...`);
      const batchSize = 250;
      let created = 0;

      for (let batch = 0; batch < needed; batch += batchSize) {
        const currentBatchCount = Math.min(batchSize, needed - batch);
        const values: any[] = [];
        const rowsSql: string[] = [];

        for (let i = 0; i < currentBatchCount; i++) {
          const postIdx = currentCount + created + i + 1;
          const isAd = postIdx % 15 === 0;

          const niche = NICHES[postIdx % NICHES.length];
          const daysAgo = Math.floor((postIdx * 7) % 60) + 1;
          const timeAgo = daysAgo === 1 ? "1d ago" : `${daysAgo}d ago`;

          let title = "";
          let url = "";
          let desc = "";
          let img = "";
          let likes = Math.floor((postIdx * 13) % 150) + 12;
          let category = niche.category;

          if (isAd) {
            const ad = AD_TEMPLATES[postIdx % AD_TEMPLATES.length];
            title = ad.title;
            url = ad.url;
            desc = ad.description;
            img = ad.imageUrl;
            category = "Websites & Blogs";
          } else {
            const rawTitle = niche.titles[postIdx % niche.titles.length];
            title = postIdx > niche.titles.length ? `${rawTitle} #${Math.floor(postIdx / niche.titles.length) + 1}` : rawTitle;
            url = `${niche.domains[postIdx % niche.domains.length]}?aff=tn_${postIdx}`;
            desc = `Verified opportunity for active users. High engagement and fast conversion. Target URL: ${url.split('?')[0]}`;
            img = niche.images[postIdx % niche.images.length];
          }

          const paramOffset = values.length;
          rowsSql.push(`($${paramOffset + 1}, $${paramOffset + 2}, $${paramOffset + 3}, $${paramOffset + 4}, $${paramOffset + 5}, $${paramOffset + 6}, $${paramOffset + 7}, $${paramOffset + 8}, $${paramOffset + 9}, $${paramOffset + 10}, $${paramOffset + 11}, $${paramOffset + 12}, $${paramOffset + 13}, $${paramOffset + 14}, $${paramOffset + 15}, $${paramOffset + 16}, $${paramOffset + 17}, $${paramOffset + 18}, $${paramOffset + 19})`);

          values.push(
            adminId,
            title,
            url,
            category,
            desc,
            img,
            MAIN_ADMIN_NAME,
            MAIN_ADMIN_AVATAR,
            timeAgo,
            likes,
            10, // reward_coins
            1000, // total_budget_coins
            1000, // remaining_coins
            150, // spent_coins
            'active',
            true, // is_active
            'public', // visibility
            isAd,
            isAd ? 'monetag_in_page_push' : null
          );
        }

        await client.query(`
          INSERT INTO discover_posts
            (user_id, title, url, category, description, image_url, author_name, author_avatar, time_ago, likes_count,
             reward_coins, total_budget_coins, remaining_coins, spent_coins, status, is_active, visibility, is_ad, ad_tag)
          VALUES ${rowsSql.join(", ")}
        `, values);

        created += currentBatchCount;
        console.log(`Seeded ${created} / ${needed} posts...`);
      }
    }

    // 3. Push notifications to all users
    await client.query(`
      INSERT INTO user_inbox (user_id, title, message, type, is_read, created_at)
      SELECT u.id, 'New Discover Posts For You!', '4,000 new discover posts added for you to check out and earn coins. Start viewing now!', 'discover', false, NOW()
      FROM users u
      WHERE NOT EXISTS (
        SELECT 1 FROM user_inbox i WHERE i.user_id = u.id AND i.title = 'New Discover Posts For You!'
      )
    `);

    console.log("All 4,000 Discover posts are active, assigned to Admin, and notifications pushed!");
  } catch (err) {
    console.error("Error seeding discover posts:", err);
  } finally {
    client.release();
  }
}

if (require.main === module) {
  seed4000DiscoverPosts().then(() => process.exit(0)).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
