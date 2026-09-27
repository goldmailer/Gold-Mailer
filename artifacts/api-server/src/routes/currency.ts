import { Router } from "express";
import { fetchLiveExchangeRates } from "../lib/exchange-rates";

const router = Router();

// GET /currency/rates (mounted under /api -> /api/currency/rates)
router.get("/currency/rates", async (_req, res) => {
  try {
    const data = await fetchLiveExchangeRates();
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: "Failed to fetch live exchange rates", message: err.message });
  }
});

// Also alias /exchange-rates
router.get("/exchange-rates", async (_req, res) => {
  try {
    const data = await fetchLiveExchangeRates();
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: "Failed to fetch live exchange rates", message: err.message });
  }
});

export default router;
