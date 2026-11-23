const chatLabels = {
  title: { en: "AI Assistant", tr: "AI Asistanı" },
  conversations: { en: "Conversations", tr: "Sohbetler" },
  new: { en: "New conversation", tr: "Yeni sohbet" },
  conversationTitle: { en: "Conversation title (optional)", tr: "Sohbet başlığı (isteğe bağlı)" },
  untitled: { en: "Untitled conversation", tr: "Başlıksız sohbet" },
  delete: { en: "Delete conversation", tr: "Sohbeti sil" },
  confirmDelete: { en: "Delete this conversation and its messages?", tr: "Bu sohbet ve mesajları silinsin mi?" },
  loadConversations: { en: "Loading conversations…", tr: "Sohbetler yükleniyor…" },
  loadMessages: { en: "Loading messages…", tr: "Mesajlar yükleniyor…" },
  listError: { en: "Conversations could not be loaded.", tr: "Sohbetler yüklenemedi." },
  historyError: { en: "Messages could not be loaded.", tr: "Mesajlar yüklenemedi." },
  createError: { en: "The conversation could not be created.", tr: "Sohbet oluşturulamadı." },
  deleteError: { en: "The conversation could not be deleted.", tr: "Sohbet silinemedi." },
  retryLoad: { en: "Reload", tr: "Yeniden yükle" },
  noConversations: { en: "Start a conversation to ask a nutrition or wellness question.", tr: "Beslenme ve sağlıklı yaşam hakkında soru sormak için bir sohbet başlat." },
  noMessages: { en: "Ask your first question.", tr: "İlk sorunu sor." },
  message: { en: "Message", tr: "Mesaj" },
  send: { en: "Send", tr: "Gönder" },
  you: { en: "You", tr: "Sen" },
  pending: { en: "Waiting for the assistant…", tr: "Asistanın yanıtı bekleniyor…" },
  failed: { en: "The assistant could not reply.", tr: "Asistan yanıt veremedi." },
  retryMessage: { en: "Retry message", tr: "Mesajı yeniden dene" },
  sources: { en: "Sources", tr: "Kaynaklar" },
};

function forLanguage(language) {
  return Object.fromEntries(Object.entries(chatLabels).map(([key, labels]) => [key, labels[language]]));
}

export const chatTranslations = { en: forLanguage("en"), tr: forLanguage("tr") };
