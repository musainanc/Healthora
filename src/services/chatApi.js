import { apiClient } from "./apiClient.js";

const conversationsPath = "/ai/conversations";
const conversationPath = (id) => conversationsPath + "/" + encodeURIComponent(id);
const messagesPath = (id) => conversationPath(id) + "/messages";

export const chatApi = {
  list: (signal) => apiClient.request(conversationsPath, { signal }),
  create: (title, signal) => apiClient.request(conversationsPath, { method: "POST", body: { title }, signal }),
  remove: (id, signal) => apiClient.request(conversationPath(id), { method: "DELETE", signal }),
  send: (id, body, signal) => apiClient.request(messagesPath(id), { method: "POST", body, signal }),
  uploadPdf(id, file, locale, signal) {
    const body = new FormData();
    body.set("file", file);
    return apiClient.request("/conversations/" + encodeURIComponent(id) + "/pdf-insights", {
      method: "POST", body, acceptLanguage: locale, signal,
    });
  },
  async history(id, signal, afterSequence = 0) {
    const messages = [];
    let cursor = afterSequence;
    do {
      const page = await apiClient.request(messagesPath(id) + "?limit=100&afterSequence=" + cursor, { signal });
      messages.push(...page.messages);
      cursor = page.nextAfterSequence;
    } while (cursor !== null);
    return messages;
  },
};
