import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";

export const socialVerificationsTable = pgTable("social_verifications", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  platform: text("platform").notNull(), // instagram, tiktok, youtube, twitter, facebook, linkedin, snapchat, telegram, reddit, threads, twitch, discord, whatsapp, custom
  customPlatformName: text("custom_platform_name"),
  username: text("username").notNull(),
  profileUrl: text("profile_url"),
  code: text("code").notNull(), // e.g. TASKNEST-A8K2P9
  status: text("status").notNull().default("pending"), // pending, verified, pending_verification, failed
  verified: boolean("verified").notNull().default(false),
  bioSnippet: text("bio_snippet"),
  failureReason: text("failure_reason"),
  manualCheckNeeded: boolean("manual_check_needed").notNull().default(false),
  verifiedAt: timestamp("verified_at"),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type SocialVerification = typeof socialVerificationsTable.$inferSelect;
export type InsertSocialVerification = typeof socialVerificationsTable.$inferInsert;
