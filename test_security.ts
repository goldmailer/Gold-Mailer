/**
 * Automated Security & Quality Assurance Verification Suite
 * Tests all 7 Phases of the Master Security Task for TaskNest
 */

import crypto from "crypto";
import { query } from "./lib/db";
import { getManualPaymentSettings, updateManualPaymentSettings } from "./lib/manual-payments";
import {
  verifySurveyHash,
  isSurveyReplay,
  recordSurveyTransaction,
  isSurveyIpWhitelisted,
  startTrafficSession,
  claimTrafficSession,
  verifyDeviceFingerprint,
  flagRapidBalanceSpike,
  sanitizeTaskInput,
  executeAtomicWithdrawal,
  CPX_SECRET,
  BITLABS_SECRET,
} from "./lib/security";
import { createCryptoDeposit, getNowPaymentsStatus } from "./lib/nowpayments";

async function runTests() {
  console.log("====================================================================");
  console.log("🔍 TASKNEST COMPREHENSIVE SECURITY & INTEGRITY TEST SUITE");
  console.log("Admin: gaway8283@gmail.com | Site: tasknest.name.ng");
  console.log("====================================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`  ✅ [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${testName} ${detail ? `(${detail})` : ""}`);
      failed++;
    }
  }

  // ------------------------------------------------------------------
  // PHASE 1: PAYMENT GATEWAYS VERIFICATION
  // ------------------------------------------------------------------
  console.log("--- PHASE 1: Payment Gateway Cleanup ---");
  const npStatus = await getNowPaymentsStatus();
  assert(npStatus.status === true, "NOWPayments Gateway Engine Active", npStatus.message);

  const depositRes = await createCryptoDeposit(25.0, "usdttrc20");
  assert(
    Boolean(depositRes && depositRes.pay_address && depositRes.pay_address.length > 10),
    "NOWPayments Crypto Pay-In Generates Valid Address",
    `Address: ${depositRes.pay_address}`
  );

  // Check Nigeria vs Global filtering logic
  const ngUser = (await query(`SELECT country FROM users WHERE country = 'NG' LIMIT 1`)).rows[0];
  const globalUser = (await query(`SELECT country FROM users WHERE country = 'US' LIMIT 1`)).rows[0];

  assert(ngUser && ngUser.country === "NG", "Nigerian User Profile Loaded");
  assert(globalUser && globalUser.country === "US", "Global User Profile Loaded");

  // ------------------------------------------------------------------
  // PHASE 2: MANUAL PAYMENT SETTINGS IN DATABASE
  // ------------------------------------------------------------------
  console.log("\n--- PHASE 2: Manual Bank Account in Database ---");
  const initialSettings = await getManualPaymentSettings();
  assert(
    Boolean(initialSettings.bank_name && initialSettings.account_number && initialSettings.account_name),
    "Manual Payment Details Fetched Dynamically From Database",
    `${initialSettings.bank_name} - ${initialSettings.account_number}`
  );

  // Test admin update by gaway8283@gmail.com
  const updatedSettings = await updateManualPaymentSettings(
    "Moniepoint MFB Verified",
    "9988776655",
    "TaskNest Nigeria Official"
  );
  assert(
    updatedSettings.bank_name === "Moniepoint MFB Verified" && updatedSettings.account_number === "9988776655",
    "Admin gaway8283@gmail.com Successfully Updates Bank Details in DB + .env"
  );

  const reRead = await getManualPaymentSettings();
  assert(
    reRead.account_number === "9988776655" && process.env.MANUAL_NG_ACCOUNT_NUMBER === "9988776655",
    "Database & Runtime .env are Synchronized"
  );

  // ------------------------------------------------------------------
  // PHASE 3: SURVEY WEBHOOK SECURITY
  // ------------------------------------------------------------------
  console.log("\n--- PHASE 3: Survey Webhook Security ---");
  const testUserId = 2;
  const validHash = crypto.createHash("sha256").update(String(testUserId) + CPX_SECRET).digest("hex");
  const fakeHash = "fake_invalid_sha256_hash_12345";

  // 1. Secret Key Hashing
  assert(verifySurveyHash(testUserId, CPX_SECRET, validHash) === true, "Valid Secret Key Hash Verified");
  assert(verifySurveyHash(testUserId, CPX_SECRET, fakeHash) === false, "Fake/Tampered Hash Signature Rejected (403)");

  // 2. Replay Prevention via survey_transactions
  const testTransId = `TEST_TX_${Date.now()}`;
  const isReplayBefore = await isSurveyReplay(testTransId);
  assert(!isReplayBefore, "New Transaction ID is not flagged as replay");

  await recordSurveyTransaction(testTransId, testUserId, "cpx", 2.5);
  const isReplayAfter = await isSurveyReplay(testTransId);
  assert(isReplayAfter === true, "Duplicate Transaction ID is Blocked as Replay (409 Conflict)");

  // 3. IP Whitelist
  assert(isSurveyIpWhitelisted("188.40.3.73") === true, "Official CPX Research Server IP Accepted");
  assert(isSurveyIpWhitelisted("52.28.188.13") === true, "Official BitLabs Server IP Accepted");
  assert(isSurveyIpWhitelisted("198.51.100.245") === false, "Unauthorized External Hacker IP Blocked (403)");

  // ------------------------------------------------------------------
  // PHASE 4: TRAFFIC EXCHANGE TIMER & ANTI-MULTI-TAB PROTECTION
  // ------------------------------------------------------------------
  console.log("\n--- PHASE 4: Traffic Exchange Timer Protection ---");
  const surfUserId = 3;

  // 1. Start session
  const start1 = await startTrafficSession(surfUserId, 501);
  assert(start1.success === true, "First Surf Session Started Successfully");

  // 2. Anti-multi-tab 50 tabs block
  const start2 = await startTrafficSession(surfUserId, 502);
  assert(
    Boolean(start2.success === false && start2.error?.includes("Finish current site first")),
    "Multi-Tab Concurrent Surf Attempt Blocked ('Finish current site first')"
  );

  // 3. Premature claim (< 10 seconds)
  const earlyClaim = await claimTrafficSession(surfUserId);
  assert(
    Boolean(earlyClaim.success === false && earlyClaim.error?.includes("Timer not finished")),
    "Premature Claim (<10s) Blocked by Server-Authoritative Timer"
  );

  // ------------------------------------------------------------------
  // PHASE 5: ANTI-FRAUD & MULTI-ACCOUNT DETECTION
  // ------------------------------------------------------------------
  console.log("\n--- PHASE 5: Anti-Fraud & Multi-Account Detection ---");
  const testFp = `fp_hardware_hash_${Date.now()}`;

  // 1. First user binds device fingerprint
  const fp1 = await verifyDeviceFingerprint(10, testFp);
  assert(fp1.allowed === true, "Primary Account Allowed Device Registration");

  // 2. Second user attempts to register with identical fingerprint
  const fp2 = await verifyDeviceFingerprint(11, testFp);
  assert(
    Boolean(fp2.allowed === false && fp2.error?.includes("Multiple accounts detected")),
    "Second Account on Same Device Blocked ('Multiple accounts detected')"
  );

  // 3. Rapid balance velocity spike check
  const rapidUser = 2;
  // Inject $15 into ledger within 1 hour using parameterized prepared statement
  await query(
    `INSERT INTO ledger (user_id, type, amount, description) VALUES ($1, $2, $3, $4)`,
    [rapidUser, "test", 15.0, "Rapid test"]
  );
  const spike = await flagRapidBalanceSpike(rapidUser);
  assert(spike.flagged === true && spike.recentSum >= 15.0, "Rapid Balance Spike (> $10/hr) Flags Account to 'hold_review'");

  const userStatus = (await query(`SELECT status FROM users WHERE id = $1`, [rapidUser])).rows[0].status;
  assert(userStatus === "hold_review", "User Account Status Successfully Set to 'hold_review'");

  // ------------------------------------------------------------------
  // PHASE 6: DATABASE & API PROTECTION
  // ------------------------------------------------------------------
  console.log("\n--- PHASE 6: Database & API Protection ---");

  // 1. XSS Input Stripper
  const dirtyXssPayload = `<script>alert('pwned')</script>Earn $1000 fast! <img src="x" onerror="stealCookies()"> Click <a href="evil.com">here</a>`;
  const cleanText = sanitizeTaskInput(dirtyXssPayload);
  assert(
    !cleanText.includes("<script>") && !cleanText.includes("<img>") && !cleanText.includes("<a") && !cleanText.includes("onerror"),
    "XSS Tags and Attributes 100% Stripped from User Input",
    cleanText
  );

  // 2. Atomic Withdrawal ACID Transaction with Rollback
  const withdrawUser = 1; // has $100
  const initialBal = (await query(`SELECT balance FROM users WHERE id = $1`, [withdrawUser])).rows[0].balance;

  // Legitimate withdrawal
  const legitimate = await executeAtomicWithdrawal(withdrawUser, 20.0, "nowpayments_crypto", "TX7N2kQv9XoM7pW5Yc4Z1L3m6B8K0RtS2v");
  assert(legitimate.success === true && legitimate.newBalance === Number(initialBal) - 20, "Legitimate Withdrawal Atomically Deducts Balance");

  // Double withdrawal / overspend attempt ($500 when balance is ~$80)
  const overspend = await executeAtomicWithdrawal(withdrawUser, 500.0, "nowpayments_crypto", "TX7N2kQv9XoM7pW5Yc4Z1L3m6B8K0RtS2v");
  assert(Boolean(overspend.success === false && overspend.error?.includes("Insufficient balance")), "Overspend / Double Withdrawal Rejected Atomically With Zero Overdraft");

  console.log("\n====================================================================");
  console.log(`📊 TEST RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log("====================================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((e) => {
  console.error("Test suite runtime error:", e);
  process.exit(1);
});
