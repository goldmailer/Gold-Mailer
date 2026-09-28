import { pgTable, serial, text, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const discoverPostsTable = pgTable("discover_posts", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  url: text("url").notNull(),
  category: text("category").notNull().default("General"),
  description: text("description"),
  rewardCoins: integer("reward_coins").notNull().default(10),
  totalBudgetCoins: integer("total_budget_coins").notNull().default(100),
  remainingCoins: integer("remaining_coins").notNull().default(100),
  viewsCount: integer("views_count").notNull().default(0),
  clicksCount: integer("clicks_count").notNull().default(0),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const discoverViewsTable = pgTable("discover_views", {
  id: serial("id").primaryKey(),
  postId: integer("post_id").notNull().references(() => discoverPostsTable.id, { onDelete: "cascade" }),
  viewerUserId: integer("viewer_user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  coinsEarned: integer("coins_earned").notNull().default(10),
  durationSeconds: integer("duration_seconds").notNull().default(10),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
