<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Database\Schema\Blueprint;

class BitlabsPostbackController extends Controller
{
    private const COIN_RATE  = 700; // 700 Coins = $1 USD
    private const SECRET_KEY = "PASTE_YOUR_SECRET_FROM_EYE_ICON_HERE";
    private const S2S_KEY    = "PASTE_YOUR_S2S_KEY_HERE";

    /**
     * Handle GET and POST https://tasknest.name.ng/api/postback/bitlabs
     */
    public function handle(Request $request): Response
    {
        $secretKey = env("BITLABS_SECRET_KEY", self::SECRET_KEY);
        $s2sKey    = env("BITLABS_S2S_KEY", self::S2S_KEY);

        $providedHash = trim((string) (
            $request->header("X-Bitlabs-Signature")
            ?? $request->query("hash")
            ?? $request->input("hash")
            ?? $request->input("signature")
            ?? $request->input("token")
            ?? ""
        ));

        if (!empty($providedHash) && !$this->verifySignature($request, $providedHash, [$secretKey, $s2sKey])) {
            return response("Invalid signature", 401)->header("Content-Type", "text/plain");
        }

        $userId = (int) ($request->input("user_id") ?? $request->input("uid") ?? $request->input("ext_user_id") ?? 0);
        $reward = (float) ($request->input("reward") ?? $request->input("amount_usd") ?? $request->input("val") ?? $request->input("raw") ?? 0);
        $type   = strtolower((string) $request->input("type", "complete"));

        $transactionId = trim((string) (
            $request->input("transactionId")
            ?? $request->input("transaction_id")
            ?? $request->input("trans_id")
            ?? $request->input("tx_id")
            ?? ("bl_" . $userId . "_" . time())
        ));

        if ($userId <= 0) {
            return response("Missing parameters", 400)->header("Content-Type", "text/plain");
        }

        if (!Schema::hasTable("bitlabs_transactions")) {
            Schema::create("bitlabs_transactions", function (Blueprint $table) {
                $table->id();
                $table->string("transaction_id", 191)->unique();
                $table->unsignedBigInteger("user_id")->index();
                $table->decimal("reward", 12, 4)->default(0);
                $table->integer("coins")->default(0);
                $table->string("type", 64)->default("complete");
                $table->timestamps();
            });
        }

        if (DB::table("bitlabs_transactions")->where("transaction_id", $transactionId)->exists()) {
            return response("OK - duplicate", 200)->header("Content-Type", "text/plain");
        }

        // Convert coins vs USD reward (700 coins = $1 USD)
        $rewardUsd = $reward > 25 ? round($reward / self::COIN_RATE, 4) : $reward;
        $coins = (int) round($rewardUsd * self::COIN_RATE);
        if ($type === "reconciliation" && $rewardUsd < 0) {
            $coins = -abs((int) round(abs($rewardUsd) * self::COIN_RATE));
            $rewardUsd = -abs($rewardUsd);
        }

        DB::transaction(function () use ($transactionId, $userId, $rewardUsd, $coins, $type) {
            DB::table("bitlabs_transactions")->insert([
                "transaction_id" => $transactionId,
                "user_id"        => $userId,
                "reward"         => $rewardUsd,
                "coins"          => $coins,
                "type"           => $type,
                "created_at"     => now(),
                "updated_at"     => now(),
            ]);

            if ($rewardUsd > 0) {
                DB::table("users")
                    ->where("id", $userId)
                    ->update([
                        "balance" => DB::raw("COALESCE(balance, 0) + " . (float) $rewardUsd),
                        "coins"   => DB::raw("COALESCE(coins, 0) + " . (int) $coins),
                    ]);

                if (Schema::hasTable("transactions")) {
                    DB::table("transactions")->insert([
                        "user_id"      => $userId,
                        "type"         => "survey_credit",
                        "amount"       => $rewardUsd,
                        "status"       => "completed",
                        "provider"     => "bitlabs",
                        "reference_id" => $transactionId,
                        "coins"        => $coins,
                        "description"  => sprintf("BitLabs Offerwall reward credited (+$%0.2f / %d coins)", $rewardUsd, $coins),
                        "created_at"   => now(),
                    ]);
                }

                if (Schema::hasTable("notifications")) {
                    DB::table("notifications")->insert([
                        "user_id"    => $userId,
                        "type"       => "survey_credit",
                        "title"      => sprintf("You earned $%0.2f!", $rewardUsd),
                        "message"    => sprintf("You earned $%0.2f! Your BitLabs offerwall reward (+%s coins) has been added to your balance.", $rewardUsd, number_format($coins)),
                        "is_read"    => false,
                        "created_at" => now(),
                    ]);
                }
            } elseif ($rewardUsd < 0) {
                DB::table("users")
                    ->where("id", $userId)
                    ->update([
                        "balance" => DB::raw("GREATEST(0, COALESCE(balance, 0) - " . abs($rewardUsd) . ")"),
                        "coins"   => DB::raw("GREATEST(0, COALESCE(coins, 0) - " . abs($coins) . ")"),
                    ]);
            }
        });

        return response("OK", 200)->header("Content-Type", "text/plain");
    }

    private function verifySignature(Request $request, string $providedHash, array $keys): bool
    {
        $configuredKeys = array_filter($keys, fn($k) => !empty($k) && !str_contains($k, "PASTE_YOUR_"));
        if (empty($configuredKeys)) {
            return true;
        }

        $fullUrlWithoutHash = preg_replace("/([?&])(hash|signature)=[^&]*/i", "", $request->fullUrl());
        $fullUrlWithoutHash = rtrim($fullUrlWithoutHash, "?&");

        $params = $request->except(["hash", "signature"]);
        ksort($params);
        $sortedQueryString = http_build_query($params);
        $rawBody = $request->getContent();

        $payloads = array_filter([$fullUrlWithoutHash, $sortedQueryString, $rawBody]);

        foreach ($configuredKeys as $key) {
            if (hash_equals(strtolower($key), strtolower($providedHash))) {
                return true;
            }
            foreach ($payloads as $payload) {
                $calculated = hash_hmac("sha256", $payload, $key);
                if (hash_equals(strtolower($calculated), strtolower($providedHash))) {
                    return true;
                }
            }
        }

        return false;
    }
}
