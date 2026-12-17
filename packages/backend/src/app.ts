import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { config } from "./config";
import { prisma } from "./db";
import { errorHandler, notFound } from "./middleware/error";
import { apiRateLimit } from "./middleware/rateLimit";
import { authRouter } from "./routes/auth";
import { BACKUP_IMPORT_PATH, backupRouter } from "./routes/backup";
import { expenseRouter } from "./routes/expenses";
import { itemRouter } from "./routes/items";
import { createPartyRouter } from "./routes/parties";
import { paymentRouter } from "./routes/payments";
import { purchaseOrderRouter, salesOrderRouter } from "./routes/orders";
import { purchaseRouter } from "./routes/purchases";
import { reportRouter } from "./routes/reports";
import { saleRouter } from "./routes/sales";
import { settingsRouter } from "./routes/settings";
import { shopRouter } from "./routes/shop";
import { userRouter } from "./routes/users";
import { asyncHandler, sendError, sendSuccess } from "./utils/response";

export const app = express();
app.disable("x-powered-by");
app.set("trust proxy", config.TRUST_PROXY_HOPS > 0 ? config.TRUST_PROXY_HOPS : false);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({
  credentials: true,
  origin(origin, callback) {
    if (!origin || config.frontendOrigins.includes(origin)) return callback(null, true);
    return callback(null, false);
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token", "X-Client-Timezone", "X-Client-Device-ID"],
}));
app.use(compression());
const parseJson = express.json({ limit: "5mb" });
// A backup can be far larger than any other request, so that route reads its own body after it has
// checked who is asking.
app.use((req, res, next) => (req.path === BACKUP_IMPORT_PATH ? next() : parseJson(req, res, next)));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.use(cookieParser());

app.get("/health", asyncHandler(async (_req, res) => {
  try {
    await prisma.$runCommandRaw({ ping: 1 });
    sendSuccess(res, { status: "ok", database: "connected", timestamp: new Date() });
  } catch {
    sendError(res, "Database is unavailable", 503, "DATABASE_UNAVAILABLE");
  }
}));
app.get("/api/health", asyncHandler(async (_req, res) => sendSuccess(res, { status: "ok" })));
app.use("/api", apiRateLimit);
app.use("/api/auth", authRouter);
app.use("/api/shop", shopRouter);
app.use("/api/items", itemRouter);
app.use("/api/customers", createPartyRouter("CUSTOMER"));
app.use("/api/suppliers", createPartyRouter("SUPPLIER"));
app.use("/api/sales", saleRouter);
app.use("/api/sales-orders", salesOrderRouter);
app.use("/api/purchases", purchaseRouter);
app.use("/api/purchase-orders", purchaseOrderRouter);
app.use("/api/payments", paymentRouter);
app.use("/api/expenses", expenseRouter);
app.use("/api/reports", reportRouter);
app.use("/api/users", userRouter);
app.use("/api/settings", settingsRouter);
app.use("/api/backup", backupRouter);
app.use(notFound);
app.use(errorHandler);
