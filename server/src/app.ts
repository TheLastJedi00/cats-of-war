import cors from "cors";
import express from "express";
import { requireAuth } from "./auth.js";
import { isFirebaseConfigured } from "./firebase.js";

const DEFAULT_ORIGINS = [
  "http://localhost:4200",
  "http://127.0.0.1:4200",
  "https://cats-of-war.web.app",
  "https://cats-of-war.firebaseapp.com",
  "capacitor://localhost",
  "https://localhost",
  "http://localhost",
];

function getAllowedOrigins(): Set<string> {
  const extra = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set([...DEFAULT_ORIGINS, ...extra]);
}

const app = express();
const allowedOrigins = getAllowedOrigins();

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json({ limit: "64kb" }));

const healthHandler: express.RequestHandler = (_req, res) => {
  res.json({
    ok: true,
    service: "cats-of-war-api",
    firebaseConfigured: isFirebaseConfigured(),
    time: new Date().toISOString(),
  });
};

app.get("/", healthHandler);
app.get("/health", healthHandler);
app.get("/api/health", healthHandler);

app.get("/api/me", requireAuth, (req, res) => {
  res.json({ ok: true, user: req.user });
});

app.use((_req, res) => {
  res.status(404).json({ error: "not_found" });
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("[cats-of-war-api]", err);
  res.status(500).json({ error: "internal_error" });
});

export default app;
