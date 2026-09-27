import { pgTable, serial, text, timestamp, boolean, integer } from "drizzle-orm/pg-core";

export const emailSettingsTable = pgTable("email_settings", {
  id: serial("id").primaryKey(),
  activeProvider: text("active_provider").notNull().default("brevo"), // 'brevo' | 'resend'
  senderEmail: text("sender_email").notNull().default("noreply@tasknest.name.ng"),
  senderName: text("sender_name").notNull().default("TaskNest"),
  domain: text("domain").notNull().default("tasknest.name.ng"),
  fallbackEnabled: boolean("fallback_enabled").notNull().default(true),
  brevoDailyLimit: integer("brevo_daily_limit").notNull().default(300),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const EmailSettings = emailSettingsTable;
export const emailSettings = emailSettingsTable;

export type EmailSettings = typeof emailSettingsTable.$inferSelect;
export type InsertEmailSettings = typeof emailSettingsTable.$inferInsert;
