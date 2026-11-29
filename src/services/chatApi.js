import { apiClient } from "./apiClient.js";

const conversationsPath = "/ai/conversations";
const conversationPath = (id) => conversationsPath + "/" + encodeURIComponent(id);
const messagesPath = (id) => conversationPath(id) + "/messages";

export const chatApi = {
  list: (signal) => apiClient.request(conversationsPath, { signal }),
  create: (title, signal) => apiClient.request(conversationsPath, { method: "POST", body: { title }, signal }),
  rename: (id, title, signal) => apiClient.request(conversationPath(id), { method: "PATCH", body: { title }, signal }),
  remove: (id, signal) => apiClient.request(conversationPath(id), { method: "DELETE", signal }),
  send(id, { pdf, ...body }, signal) {
    if (!pdf) return apiClient.request(messagesPath(id), { method: "POST", body, signal });
    // A message with an attached lab PDF is sent as one multipart request. A generic file name
    // keeps the user's own file name, which may hold personal data, off the wire.
    const form = new FormData();
    form.set("content", body.content);
    form.set("requestId", body.requestId);
    form.set("locale", body.locale);
    form.set("file", pdf, "upload.pdf");
    return apiClient.request(messagesPath(id), { method: "POST", body: form, signal });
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
