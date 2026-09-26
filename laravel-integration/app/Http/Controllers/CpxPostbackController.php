<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Database\Schema\Blueprint;

class CpxPostbackController extends Controller
{
    private const CPX_APP_ID = "36554";
    private const CPX_SECRET = "7pSyJPPfNZYNV2zLirffBdjnTt39SY67";
    private const COIN_RATE  = 700; // 700 Coins = $1 USD
    private const BONUS_RATE = 70;  // 70 Coins = $1 USD screenout bonus

    /**
     * Handle GET/POST https://tasknest.name.ng/api/postback/cpx
     * Supports:
     *   /api/postback/cpx?user_id={USERID}&amount_cent={AMOUNT}&hash={HASH}
     *   /api/postback/cpx?status={status}&user_id={user_id}&amount_usd={amount_usd}&hash={secure_hash}&trans_id={trans_id}
     */
    public function handle(Request $request): Response
    {
        $status     = (string) $request->input("status", "1");
        $userId     = trim((string) ($request->input("user_id") ?? $request->input("ext_user_id") ?? $request->input("uid") ?? ""));
        $amountCent = $request->input("amount_cent") ?? $request->input("amount_cents");
        $amountUsd  = $request->input("amount_usd") ?? $request->input("amount");
        $amountLocal = $request->input("amount_local") ?? $request->input("coins");
        $hash       = trim((string) ($request->input("hash") ?? $request->input("secure_hash") ?? ""));
        $transId    = trim((string) ($request->input("trans_id") ?? $request->input("transaction_id") ?? ("cpx_" . $userId . "_" . ($amountCent ?? $amountUsd ?? time()))));

        $secret = config("services.cpx.secret", self::CPX_SECRET);
        $expectedUserHash  = md5($userId . "-" . $secret);
        $expectedTransHash = md5($transId . "-" . $secret);

        if (
            empty($userId) ||
            empty($hash) ||
            (!hash_equals(strtolower($expectedUserHash), strtolower($hash)) &&
             !hash_equals(strtolower($expectedTransHash), strtolower($hash)))
        ) {
            return response("hash invalid", 200)->header("Content-Type", "text/plain");
        }

        if (!Schema::hasTable("cpx_transactions")) {
            Schema::create("cpx_transactions", function (Blueprint $table) {
                $table->id();
                $table->string("trans_id", 191)->unique();
                $table->unsignedBigInteger("user_id")->index();
                $table->decimal("amount_usd", 12, 4)->default(0);
                $table->integer("coins")->default(0);
                $table->string("status", 64)->default("complete");
                $table->timestamp("created_at")->useCurrent();
            });
        }

        if (DB::table("cpx_transactions")->where("trans_id", $transId)->exists()) {
            return response("OK - duplicate", 200)->header("Content-Type", "text/plain");
        }

        $normalizedStatus = strtolower(trim($status));
        $isComplete = ($normalizedStatus === "" || $normalizedStatus === "complete" || $status === "1" || $status === 1);
        $isBonus    = ($normalizedStatus === "screenout_bonus");

        // Calculate USD & Coins (700 coins = $1 USD)
        $usd = 0.0;
        if ($amountUsd !== null && $amountUsd !== "") {
            $usd = (float) $amountUsd;
        } elseif ($amountCent !== null && $amountCent !== "") {
            $raw = (float) $amountCent;
            $usd = $raw > 50 ? ($raw / self::COIN_RATE) : ($raw / 100.0);
        } elseif ($amountLocal !== null && $amountLocal !== "") {
            $usd = ((float) $amountLocal) / self::COIN_RATE;
        }

        $coins = 0;
        $creditedUsd = 0.0;
        if ($isComplete) {
            $coins = (int) round($usd * self::COIN_RATE);
            $creditedUsd = round($coins / self::COIN_RATE, 4);
        } elseif ($isBonus) {
            $coins = (int) round($usd * self::BONUS_RATE);
            $creditedUsd = round($coins / self::COIN_RATE, 4);
        }

        DB::transaction(function () use ($transId, $userId, $creditedUsd, $coins, $status, $isComplete, $isBonus) {
            DB::table("cpx_transactions")->insert([
                "trans_id"   => $transId,
                "user_id"    => (int) $userId,
                "amount_usd" => $creditedUsd,
                "coins"      => $coins,
                "status"     => $status ?: "complete",
                "created_at" => now(),
            ]);

            if (($isComplete || $isBonus) && $creditedUsd > 0) {
                // 1. Add amount to users.balance in database (700 coins = $1 for CPX)
                DB::table("users")
                    ->where("id", (int) $userId)
                    ->update([
                        "balance" => DB::raw("COALESCE(balance, 0) + " . (float) $creditedUsd),
                        "coins"   => DB::raw("COALESCE(coins, 0) + " . (int) $coins),
                    ]);

                // 2. Create transaction in transactions table: type=survey_credit, status=completed
                if (Schema::hasTable("transactions")) {
                    DB::table("transactions")->insert([
                        "user_id"      => (int) $userId,
                        "type"         => "survey_credit",
                        "amount"       => $creditedUsd,
                        "status"       => "completed",
                        "provider"     => "cpx_research",
                        "reference_id" => $transId,
                        "coins"        => $coins,
                        "description"  => sprintf("CPX Survey reward credited (+$%0.2f / %d coins)", $creditedUsd, $coins),
                        "created_at"   => now(),
                    ]);
                }

                // 3. Instant notification to user if online: "You earned $0.50!"
                if (Schema::hasTable("notifications")) {
                    DB::table("notifications")->insert([
                        "user_id"    => (int) $userId,
                        "type"       => "survey_credit",
                        "title"      => sprintf("You earned $%0.2f!", $creditedUsd),
                        "message"    => sprintf("You earned $%0.2f! Your CPX Research survey reward (+%s coins) has been added to your balance.", $creditedUsd, number_format($coins)),
                        "is_read"    => false,
                        "created_at" => now(),
                    ]);
                }
            }
        });

        return response("OK", 200)->header("Content-Type", "text/plain");
    }
}
