const path = require("path");
const express = require("express");
const { connectDB, closeDB, DB_NAME } = require("./src/db");

const metaRoutes = require("./src/routes/meta");
const postsRoutes = require("./src/routes/posts");
const moderationRoutes = require("./src/routes/moderation");
const notificationsRoutes = require("./src/routes/notifications");
const analyticsRoutes = require("./src/routes/analytics");

const app = express();
const PORT = parseInt(process.env.PORT, 10) || 3000;

app.use(express.json({ limit: "2mb" }));

// Вимірювання часу відповіді (X-Response-Time-Ms) без конфлікту з headersSent
app.use((req, res, next) => {
  const start = process.hrtime.bigint();
  const origWriteHead = res.writeHead;
  res.writeHead = function (...args) {
    if (!res.headersSent) {
      const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
      res.setHeader("X-Response-Time-Ms", elapsedMs.toFixed(2));
    }
    return origWriteHead.apply(this, args);
  };
  next();
});

// Статичні файли фронтенду та локальний Chart.js
app.use(express.static(path.join(__dirname, "public")));
app.use("/vendor/chartjs", express.static(path.join(__dirname, "node_modules", "chart.js", "dist")));

// RESTful API маршрути
app.use("/api", metaRoutes);
app.use("/api/posts", postsRoutes);
app.use("/api", moderationRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api", analyticsRoutes);

// 404 для невідомих API-маршрутів
app.use("/api", (req, res) => {
  res.status(404).json({ error: `Маршрут ${req.method} ${req.originalUrl} не знайдено.` });
});

// Глобальний обробник помилок
app.use((err, req, res, _next) => {
  console.error("[Server Error]", err);
  res.status(500).json({ error: err.message || "Внутрішня помилка сервера." });
});

async function start() {
  try {
    await connectDB();
    const server = app.listen(PORT, () => {
      console.log(`Блог-сервер працює: http://localhost:${PORT} (БД: ${DB_NAME})`);
    });

    const shutdown = async () => {
      console.log("\nЗупинка сервера...");
      server.close(async () => {
        await closeDB();
        process.exit(0);
      });
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } catch (err) {
    console.error("Не вдалося запустити сервер:", err);
    process.exit(1);
  }
}

start();
