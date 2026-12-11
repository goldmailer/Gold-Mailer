import { Router } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { execFile } from "child_process";
import { promisify } from "util";
import { pool } from "@workspace/db";
import { requireAdmin } from "../lib/auth-middleware";

const execFileAsync = promisify(execFile);
const router = Router();

const __routesDir = path.dirname(fileURLToPath(import.meta.url));
const FONT_BOLD = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf";
const FONT_REG = fs.existsSync("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf")
  ? "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
  : FONT_BOLD;

function getPromoVideosDirs(): string[] {
  const candidates = [
    path.resolve(process.cwd(), "artifacts/gold-mailer/public/promo-videos"),
    path.resolve(__routesDir, "../../../gold-mailer/public/promo-videos"),
    path.resolve(__routesDir, "../../gold-mailer/dist/public/promo-videos"),
    path.resolve(process.cwd(), "public/promo-videos"),
  ];
  return Array.from(new Set(candidates));
}

function getPrimaryWritablePromoDir(): string {
  for (const dir of getPromoVideosDirs()) {
    if (fs.existsSync(dir)) return dir;
  }
  const fallback = path.resolve(process.cwd(), "artifacts/gold-mailer/public/promo-videos");
  fs.mkdirSync(fallback, { recursive: true });
  return fallback;
}

function safeFilterText(input: unknown): string {
  return String(input || "")
    .replace(/['"`\\]/g, "")
    .replace(/:/g, " -")
    .replace(/%/g, " pct")
    .replace(/[^\x20-\x7E]/g, "")
    .trim()
    .slice(0, 72);
}

function sanitizeExternalVideoUrl(raw: unknown): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (s.startsWith("/promo-videos/")) return s.slice(0, 400);
  try {
    const parsed = new URL(s);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString().slice(0, 600);
    }
  } catch {}
  return "";
}

function readBuiltInCatalog(): any[] {
  for (const dir of getPromoVideosDirs()) {
    const catPath = path.join(dir, "catalog.json");
    if (fs.existsSync(catPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(catPath, "utf-8"));
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
  }
  return [];
}

// GET /admin/videos — List all 100 built-in promo videos + custom Admin-added videos
router.get("/admin/videos", requireAdmin, async (_req, res) => {
  try {
    const builtIn = readBuiltInCatalog().map((v: any) => ({
      id: String(v.id),
      title: String(v.title),
      topic: String(v.topic),
      durationSeconds: Number(v.durationSeconds || 10),
      style: String(v.style || "10s-virtual"),
      styleLabel: String(v.styleLabel || "10s Virtual Ad"),
      presenter: v.presenter ? String(v.presenter) : undefined,
      presenterKey: v.presenterKey ? String(v.presenterKey) : undefined,
      presenterName: v.presenterName ? String(v.presenterName) : undefined,
      uiScreen: v.uiScreen ? String(v.uiScreen) : undefined,
      filename: String(v.filename || `${v.id}.mp4`),
      url: String(v.url || `/promo-videos/${v.filename}`),
      sizeBytes: Number(v.sizeBytes || 0),
      isCustom: false,
      headline: v.headline || "",
      subline: v.subline || "",
      cta: v.cta || "tasknest.name.ng",
    }));

    const customRes = await pool
      .query(
        `SELECT id, video_key, title, topic, duration_seconds, style, style_label, filename, video_url, size_bytes, is_custom, created_at
         FROM admin_promo_videos
         ORDER BY created_at DESC`
      )
      .catch(() => ({ rows: [] }));

    const customVideos = customRes.rows.map((r: any) => ({
      id: String(r.video_key),
      dbId: r.id,
      title: r.title,
      topic: r.topic,
      durationSeconds: Number(r.duration_seconds || 10),
      style: r.style,
      styleLabel: r.style_label,
      filename: r.filename || `${r.video_key}.mp4`,
      url: r.video_url,
      sizeBytes: Number(r.size_bytes || 0),
      isCustom: true,
      createdAt: r.created_at,
    }));

    const all = [...customVideos, ...builtIn];
    const counts = {
      total: all.length,
      tenSec: all.filter((v) => v.durationSeconds === 10).length,
      twentySec: all.filter((v) => v.durationSeconds === 20).length,
      thirtySec: all.filter((v) => v.durationSeconds === 30).length,
      custom: customVideos.length,
    };

    res.json({ success: true, counts, videos: all });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to load videos library" });
  }
});

// GET /admin/videos/:id/download — Force attachment download of any TaskNest MP4 promo video
router.get("/admin/videos/:id/download", requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(id)) {
      res.status(400).json({ error: "Invalid video id" });
      return;
    }

    const builtIn = readBuiltInCatalog().find((v: any) => v.id === id);
    let filename = builtIn?.filename ? String(builtIn.filename) : "";
    let externalUrl = "";

    if (!filename) {
      const dbRow = await pool.query(
        `SELECT filename, video_url FROM admin_promo_videos WHERE video_key = $1 LIMIT 1`,
        [id]
      );
      if (dbRow.rows[0]) {
        filename = String(dbRow.rows[0].filename || "");
        externalUrl = String(dbRow.rows[0].video_url || "");
      }
    }

    if (filename) {
      const cleanName = path.basename(filename);
      for (const dir of getPromoVideosDirs()) {
        const baseDir = path.resolve(dir);
        const resolved = path.resolve(baseDir, cleanName);
        if (resolved.startsWith(baseDir + path.sep) && fs.existsSync(resolved)) {
          res.download(resolved, `TaskNest-${cleanName}`);
          return;
        }
      }
    }

    if (externalUrl && /^https?:\/\//i.test(externalUrl)) {
      res.redirect(externalUrl);
      return;
    }

    res.status(404).json({ error: "Video file not found" });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Download failed" });
  }
});

// POST /admin/videos/generate — Render a custom TaskNest MP4 video ad from Admin "Add Video"
router.post("/admin/videos/generate", requireAdmin, async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const durationRaw = Number(body.durationSeconds || 10);
    const durationSeconds = durationRaw === 30 ? 30 : durationRaw === 20 ? 20 : 10;
    const style =
      durationSeconds === 30
        ? "30s-story"
        : durationSeconds === 20
          ? "20s-still"
          : "10s-virtual";
    const styleLabel =
      durationSeconds === 30
        ? "30s Story Ad"
        : durationSeconds === 20
          ? "20s Still Ad"
          : "10s Virtual Ad";

    const title = String(body.title || "").trim().slice(0, 100) || `TaskNest Custom ${durationSeconds}s Ad`;
    const topic = String(body.topic || "TaskNest Promo").trim().slice(0, 50);
    const headline = safeFilterText(body.headline || title) || "EARN DAILY ON TASKNEST";
    const subline = safeFilterText(body.subline || "Tasks, Surveys & Instant Payouts") || "Tasks & Surveys";
    const cta = safeFilterText(body.cta || "Join Now - tasknest.name.ng") || "tasknest.name.ng";

    const slug = `custom-${durationSeconds}s-${Date.now().toString(36)}`;
    const filename = `${slug}.mp4`;
    const outDir = getPrimaryWritablePromoDir();
    const outPath = path.resolve(outDir, filename);
    if (!outPath.startsWith(path.resolve(outDir) + path.sep)) {
      res.status(400).json({ error: "Invalid output path" });
      return;
    }

    const cacheDirCandidates = [
      path.resolve(process.cwd(), "scripts/ad-assets/cache"),
      path.resolve(__routesDir, "../../../../scripts/ad-assets/cache"),
    ];
    const audioDirCandidates = [
      path.resolve(process.cwd(), "scripts/ad-audio-cache"),
      path.resolve(__routesDir, "../../../../scripts/ad-audio-cache"),
    ];
    const assetsCache = cacheDirCandidates.find((d) => fs.existsSync(d)) || "";
    const audioCache = audioDirCandidates.find((d) => fs.existsSync(d)) || "";

    const topicUiMap: Record<string, string> = {
      "TaskNest Sign Up": "ui_signup",
      "GoldMailer Sign Up": "ui_signup",
      "Withdraw & Deposit": "ui_wallet",
      "Surveys & Tasks": "ui_surveys_tasks",
      "Post Tasks & Jobs": "ui_ai_post",
      "AI Multi-Task Post": "ui_ai_post",
      "TaskNest Ecosystem": "ui_ecosystem",
    };
    const presenterList = [
      { key: "woman", label: "Woman · Amaka", base: "woman_presenter" },
      { key: "man", label: "Man · Daniel", base: "man_presenter" },
      { key: "boy", label: "Boy · Tobi", base: "boy_presenter" },
      { key: "girl", label: "Girl · Zara", base: "girl_presenter" },
    ];
    const pickedPres = presenterList[Math.floor(Math.random() * presenterList.length)];
    const uiKey = topicUiMap[topic] || "ui_home";
    const bgPath = assetsCache ? path.join(assetsCache, `bg-${pickedPres.base}.jpg`) : "";
    const cardPath = assetsCache ? path.join(assetsCache, `card-${uiKey}.png`) : "";
    const gradPath = assetsCache ? path.join(assetsCache, "grad-720x1280.png") : "";
    const musicPath = audioCache ? path.join(audioCache, "music-afro.wav") : "";

    let args: string[];
    if (bgPath && fs.existsSync(bgPath) && cardPath && fs.existsSync(cardPath) && gradPath && fs.existsSync(gradPath)) {
      const hasMusic = Boolean(musicPath && fs.existsSync(musicPath));
      const filterComplex = [
        `[0:v][2:v]overlay=0:0[base]`,
        `[base][1:v]overlay=428:'460-14*sin(t*1.6)'[stage]`,
        `[stage]` + [
          `drawbox=x=24:y=26:w=352:h=46:color=0x06130e@0.88:t=fill`,
          `drawtext=fontfile=${FONT_BOLD}:text='TASKNEST - ${safeFilterText(topic).toUpperCase()}':fontcolor=0x00ff88:fontsize=17:x=40:y=41`,
          `drawbox=x=462:y=26:w=234:h=46:color=0x06130e@0.88:t=fill`,
          `drawtext=fontfile=${FONT_BOLD}:text='${pickedPres.label.replace(/·/g, "-").toUpperCase()}':fontcolor=0xfbbf24:fontsize=17:x=478:y=41`,
          `drawbox=x=24:y=780:w=392:h=196:color=0x07140e@0.86:t=fill`,
          `drawbox=x=24:y=780:w=6:h=196:color=0x00ff88:t=fill`,
          `drawtext=fontfile=${FONT_BOLD}:text='${headline}':fontcolor=0x00ff88:fontsize=23:x=42:y=808`,
          `drawtext=fontfile=${FONT_BOLD}:text='${subline}':fontcolor=white:fontsize=20:x=42:y=856`,
          `drawbox=x=24:y=1120:w=672:h=86:color=0x00ff88:t=fill`,
          `drawtext=fontfile=${FONT_BOLD}:text='${cta}':fontcolor=0x04120c:fontsize=30:x=(w-text_w)/2:y=1148`,
          `drawbox=x=24:y=1246:w='672*t/${durationSeconds}':h=8:color=0x00ff88:t=fill`,
        ].join(",") + `[outv]`,
      ].join(";");

      args = [
        "-y", "-nostdin",
        "-loop", "1", "-framerate", "12", "-t", String(durationSeconds), "-i", bgPath,
        "-loop", "1", "-framerate", "12", "-t", String(durationSeconds), "-i", cardPath,
        "-i", gradPath,
        ...(hasMusic ? ["-i", musicPath] : ["-f", "lavfi", "-i", `sine=frequency=440:duration=${durationSeconds}`]),
        "-filter_complex", filterComplex,
        "-map", "[outv]", "-map", "3:a",
        "-af", hasMusic
          ? `volume=0.45,afade=t=in:st=0:d=0.4,afade=t=out:st=${durationSeconds - 0.5}:d=0.5`
          : `volume=0.03,afade=t=in:st=0:d=0.4,afade=t=out:st=${durationSeconds - 0.5}:d=0.5`,
        "-t", String(durationSeconds),
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "26", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "80k", "-movflags", "+faststart", "-shortest",
        outPath,
      ];
    } else {
      const filters = [
        `drawbox=x=36:y=84:w=648:h=1112:color=0x11221b@0.95:t=fill`,
        `drawbox=x=36:y=84:w=648:h=1112:color=0x00ff88@0.75:t=3`,
        `drawbox=x=110:y=155:w=500:h=58:color=0x00ff88@0.18:t=fill`,
        `drawtext=fontfile=${FONT_BOLD}:text='${safeFilterText(topic).toUpperCase()}':fontcolor=0x00ff88:fontsize=24:x=(w-text_w)/2:y=172`,
        `drawtext=fontfile=${FONT_BOLD}:text='TASKNEST':fontcolor=white:fontsize=58:x=(w-text_w)/2:y=295`,
        `drawtext=fontfile=${FONT_BOLD}:text='${headline}':fontcolor=0x00ff88:fontsize=38:x=(w-text_w)/2:y=445`,
        `drawtext=fontfile=${FONT_BOLD}:text='${subline}':fontcolor=white:fontsize=30:x=(w-text_w)/2:y=565`,
        `drawbox=x=86:y=920:w=548:h=102:color=0x00ff88:t=fill`,
        `drawtext=fontfile=${FONT_BOLD}:text='${cta}':fontcolor=0x04120c:fontsize=28:x=(w-text_w)/2:y=956`,
        `drawbox=x=36:y=1186:w='648*t/${durationSeconds}':h=10:color=0x00ff88:t=fill`,
      ];

      args = [
        "-y", "-nostdin",
        "-f", "lavfi", "-i", `color=c=0x091611:s=720x1280:d=${durationSeconds}:r=15`,
        "-f", "lavfi", "-i", `sine=frequency=440:duration=${durationSeconds}`,
        "-vf", filters.join(","),
        "-af", `volume=0.03,afade=t=in:st=0:d=0.4,afade=t=out:st=${durationSeconds - 0.5}:d=0.5`,
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", "-shortest",
        outPath,
      ];
    }

    await execFileAsync("ffmpeg", args, { maxBuffer: 2 * 1024 * 1024 });
    const stat = fs.statSync(outPath);
    const videoUrl = `/promo-videos/${filename}`;

    await pool.query(
      `INSERT INTO admin_promo_videos (video_key, title, topic, duration_seconds, style, style_label, filename, video_url, size_bytes, is_custom)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true)`,
      [slug, title, topic, durationSeconds, style, styleLabel, filename, videoUrl, stat.size]
    );

    res.json({
      success: true,
      video: {
        id: slug,
        title,
        topic,
        durationSeconds,
        style,
        styleLabel,
        filename,
        url: videoUrl,
        sizeBytes: stat.size,
        isCustom: true,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to generate video" });
  }
});

// POST /admin/videos — Add an external video link into Admin Video Library
router.post("/admin/videos", requireAdmin, async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const title = String(body.title || "").trim().slice(0, 120);
    const topic = String(body.topic || "Custom Promo").trim().slice(0, 60);
    const durationRaw = Number(body.durationSeconds || 10);
    const durationSeconds = [10, 20, 30].includes(durationRaw) ? durationRaw : Math.max(5, Math.min(300, durationRaw));
    const videoUrl = sanitizeExternalVideoUrl(body.videoUrl);

    if (!title || !videoUrl) {
      res.status(400).json({ error: "Video title and valid http/https video URL are required." });
      return;
    }

    const slug = `link-${Date.now().toString(36)}`;
    const style = durationSeconds === 30 ? "30s-story" : durationSeconds === 20 ? "20s-still" : "10s-virtual";
    const styleLabel = `${durationSeconds}s Custom Video`;

    await pool.query(
      `INSERT INTO admin_promo_videos (video_key, title, topic, duration_seconds, style, style_label, filename, video_url, size_bytes, is_custom)
       VALUES ($1, $2, $3, $4, $5, $6, '', $7, 0, true)`,
      [slug, title, topic, durationSeconds, style, styleLabel, videoUrl]
    );

    res.json({
      success: true,
      video: {
        id: slug,
        title,
        topic,
        durationSeconds,
        style,
        styleLabel,
        url: videoUrl,
        sizeBytes: 0,
        isCustom: true,
      },
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "Failed to add video" });
  }
});

// DELETE /admin/videos/:id — Delete a custom Admin-added video
router.delete("/admin/videos/:id", requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(id)) {
      res.status(400).json({ error: "Invalid video id" });
      return;
    }
    const existing = await pool.query(
      `SELECT filename FROM admin_promo_videos WHERE video_key = $1 LIMIT 1`,
      [id]
    );
    const filename = existing.rows[0]?.filename;
    await pool.query(`DELETE FROM admin_promo_videos WHERE video_key = $1`, [id]);

    if (filename) {
      const cleanName = path.basename(String(filename));
      for (const dir of getPromoVideosDirs()) {
        const baseDir = path.resolve(dir);
        const target = path.resolve(baseDir, cleanName);
        if (target.startsWith(baseDir + path.sep) && fs.existsSync(target)) {
          fs.unlinkSync(target);
        }
      }
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to delete video" });
  }
});

export default router;
