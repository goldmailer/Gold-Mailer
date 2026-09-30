/**
 * Manual Bank Payment Settings (Phase 2: Dynamic DB + .env)
 * For Nigeria deposits ONLY.
 * Bank account is NEVER hardcoded in the frontend or templates.
 * Only gaway8283@gmail.com can modify these settings.
 */

import { query } from "./db";

export const DEFAULT_MANUAL_SETTINGS = {
  bank_name: process.env.MANUAL_NG_BANK_NAME || "Moniepoint MFB",
  account_number: process.env.MANUAL_NG_ACCOUNT_NUMBER || "6512348901",
  account_name: process.env.MANUAL_NG_ACCOUNT_NAME || "TaskNest Global NG",
  instructions: "Make transfer to the account details above and upload your transaction receipt/reference. Verified within 15 minutes.",
};

export interface ManualPaymentSettings {
  id?: number;
  bank_name: string;
  account_number: string;
  account_name: string;
  instructions?: string;
  is_active?: boolean;
  updated_at?: Date | string;
}

/**
 * Fetch manual payment settings from database table manual_payment_settings
 */
export async function getManualPaymentSettings(): Promise<ManualPaymentSettings> {
  try {
    const res = await query(
      `SELECT id, bank_name, account_number, account_name, instructions, is_active, updated_at 
       FROM manual_payment_settings 
       WHERE is_active = true 
       ORDER BY id ASC 
       LIMIT 1`
    );

    if (res.rows && res.rows.length > 0) {
      const row = res.rows[0];
      return {
        id: row.id,
        bank_name: row.bank_name || DEFAULT_MANUAL_SETTINGS.bank_name,
        account_number: row.account_number || DEFAULT_MANUAL_SETTINGS.account_number,
        account_name: row.account_name || DEFAULT_MANUAL_SETTINGS.account_name,
        instructions: row.instructions || DEFAULT_MANUAL_SETTINGS.instructions,
        is_active: row.is_active ?? true,
        updated_at: row.updated_at,
      };
    }
  } catch (err) {
    console.error("[Manual Payment Fetch Error]:", err);
  }

  // Fallback to runtime .env configuration if DB is empty
  return {
    bank_name: process.env.MANUAL_NG_BANK_NAME || DEFAULT_MANUAL_SETTINGS.bank_name,
    account_number: process.env.MANUAL_NG_ACCOUNT_NUMBER || DEFAULT_MANUAL_SETTINGS.account_number,
    account_name: process.env.MANUAL_NG_ACCOUNT_NAME || DEFAULT_MANUAL_SETTINGS.account_name,
    instructions: DEFAULT_MANUAL_SETTINGS.instructions,
    is_active: true,
  };
}

/**
 * Update manual payment settings in DB and synchronize with runtime process.env
 * Strictly restricted to gaway8283@gmail.com
 */
export async function updateManualPaymentSettings(
  bankName: string,
  accountNumber: string,
  accountName: string,
  instructions?: string
): Promise<ManualPaymentSettings> {
  const cleanBank = bankName.trim();
  const cleanNumber = accountNumber.trim().replace(/\s+/g, "");
  const cleanName = accountName.trim();
  const cleanInstructions = instructions ? instructions.trim() : DEFAULT_MANUAL_SETTINGS.instructions;

  if (!cleanBank || !cleanNumber || !cleanName) {
    throw new Error("Bank name, account number, and account name are required.");
  }

  // 1. Update in Database with prepared statements ($1, $2, $3, $4)
  const res = await query(
    `UPDATE manual_payment_settings 
     SET bank_name = $1, account_number = $2, account_name = $3, instructions = $4, updated_at = NOW() 
     WHERE id = 1 
     RETURNING id, bank_name, account_number, account_name, instructions, updated_at`,
    [cleanBank, cleanNumber, cleanName, cleanInstructions]
  );

  // 2. Synchronize runtime environment variables
  process.env.MANUAL_NG_BANK_NAME = cleanBank;
  process.env.MANUAL_NG_ACCOUNT_NUMBER = cleanNumber;
  process.env.MANUAL_NG_ACCOUNT_NAME = cleanName;

  return res.rows[0] || {
    bank_name: cleanBank,
    account_number: cleanNumber,
    account_name: cleanName,
    instructions: cleanInstructions,
    updated_at: new Date(),
  };
}
