import { once } from "node:events";
import { createServer } from "node:http";
import { createApp } from "../../../backend/src/app.js";
import { createPool } from "../../../backend/src/db/pool.js";
import { withLabDisclaimer } from "../../../backend/src/services/chat-reply.service.js";
import { readLabResults } from "../../../backend/src/services/pdf-insights.service.js";
import { assertPreparedTestDatabase } from "../../../backend/test/helpers/test-database.js";
import { adminPool, databaseUrl } from "./database.js";
import { backendPort } from "./endpoints.js";
import { verifyFixtureToken } from "./identity.js";

const connectionString = databaseUrl();
const admin = adminPool();
try {
  await assertPreparedTestDatabase(admin);
} finally {
  await admin.end();
}

const pool = createPool({ connectionString, ssl: false, options: "-c role=service_role" });
const attemptedReplies = new Set();
const app = createApp({
  allowedOrigins: [],
  pool,
  verifyIdToken: verifyFixtureToken,
  // The real PDF worker reads the synthetic upload attached to a message.
  readPdf: (pdf, locale) => readLabResults(pdf, locale),
  planProposals: {
    generate: async ({ changeRequest, currentPlan, allowedMeals }) => ({
      plan: changeRequest && currentPlan ? {
        title: "Synthetic revised meal plan",
        days: currentPlan.days.map((day) => ({
          ...day,
          meals: day.meals.map((meal) => ({ ...meal, title: allowedMeals ? "Banana" : "Revised oat bowl" })),
        })),
      } : {
        title: "Synthetic meal plan",
        days: Array.from({ length: 21 }, (_, index) => ({
          dayNumber: index + 1,
          meals: allowedMeals ? [{ mealType: "breakfast", title: "Apple" }] :
            [{ mealType: "breakfast", title: "Oat bowl", portionDescription: "1 bowl", fatG: 0 }],
        })),
      },
      excerptIds: [],
    }),
  },
  generateReply: async ({ content, conversationId, requestId, labResults, locale }) => {
    // Only the paid model call is stubbed. It answers from the recognised lab results.
    if (labResults) {
      const low = labResults.filter(({ nutrient, status }) => nutrient && status === "low").map(({ test }) => test);
      const read = labResults.map(({ test, value, unit }) => `${test} ${value} ${unit}`).join(", ");
      return {
        content: withLabDisclaimer(`Synthetic lab reply. Read: ${read}. Low nutrients: ${low.join(", ") || "none"}.`, locale),
        sourceReferences: [],
        ...(low.length && /plan/i.test(content) && { planChangeRequest: "Add oranges as a daily snack." }),
      };
    }
    if (content === "Synthetic plan change scenario") {
      return {
        content: "Synthetic budget suggestions.", sourceReferences: [],
        planChangeRequest: "Make the plan budget friendly for a student.",
      };
    }
    if (content !== "Synthetic retry scenario") return "Synthetic wellness response.";
    const key = conversationId + ":" + requestId;
    if (!attemptedReplies.delete(key)) {
      attemptedReplies.add(key);
      throw new Error("Synthetic upstream failure.");
    }
    return {
      content: "Synthetic wellness response.",
      sourceReferences: [{ title: "Synthetic nutrition source", url: "https://example.test/nutrition" }],
    };
  },
});
const server = createServer(app);

server.listen(backendPort, "127.0.0.1");
await once(server, "listening");
console.info("Isolated E2E API is listening.");

async function shutdown() {
  server.close();
  await once(server, "close");
  await pool.end();
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
