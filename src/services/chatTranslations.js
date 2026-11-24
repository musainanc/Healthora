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
  unavailable: {
    en: "The assistant is not available right now. Try again later.",
    tr: "Asistan şu anda kullanılamıyor. Daha sonra tekrar dene.",
  },
  rateLimited: {
    en: "The AI service usage limit was reached. Try again later.",
    tr: "Yapay zekâ hizmetinin kullanım sınırına ulaşıldı. Daha sonra tekrar dene.",
  },
  planChangeHint: {
    en: "The assistant can prepare this change as a new plan preview. Nothing is saved until you approve it.",
    tr: "Asistan bu değişikliği yeni bir program önizlemesi olarak hazırlayabilir. Sen onaylayana kadar hiçbir şey kaydedilmez.",
  },
  planChangeOpen: { en: "Prepare this plan change", tr: "Bu program değişikliğini hazırla" },
  retryMessage: { en: "Retry message", tr: "Mesajı yeniden dene" },
  sources: { en: "Sources", tr: "Kaynaklar" },
  pdfHint: {
    en: "Attach a text-based lab report PDF (up to 5 MB and 10 pages) or drop it on the message box. The file is not stored.",
    tr: "Metin tabanlı bir tahlil PDF'i ekle (en fazla 5 MB ve 10 sayfa) ya da mesaj kutusuna sürükle. Dosya saklanmaz.",
  },
  pdfChoose: { en: "Attach a lab report PDF", tr: "Tahlil PDF'i ekle" },
  pdfAttached: { en: "Attached: {{name}}", tr: "Eklendi: {{name}}" },
  pdfRemove: { en: "Remove PDF", tr: "PDF'i kaldır" },
  pdfAsk: {
    en: "Write what you would like to know about your results, then press Enter.",
    tr: "Sonuçların hakkında ne öğrenmek istediğini yaz ve Enter'a bas.",
  },
  pdfUploaded: { en: "PDF attached", tr: "PDF eklendi" },
  pdfOneFile: { en: "Attach one PDF at a time.", tr: "Tek seferde bir PDF ekle." },
  pdfNotPdf: {
    en: "This file is not a PDF. Choose a file ending in .pdf.",
    tr: "Bu dosya bir PDF değil. Uzantısı .pdf olan bir dosya seç.",
  },
  pdfTooLarge: {
    en: "The PDF is larger than 5 MB. Attach a smaller file, for example only the result pages.",
    tr: "PDF 5 MB'tan büyük. Daha küçük bir dosya ekle, örneğin yalnızca sonuç sayfalarını.",
  },
  pdfEncrypted: {
    en: "The PDF is password-protected. Attach a copy without a password.",
    tr: "PDF parola korumalı. Parolasız bir kopyasını ekle.",
  },
  pdfPageLimit: {
    en: "The PDF has more than 10 pages. Attach only the pages with your results.",
    tr: "PDF 10 sayfadan uzun. Yalnızca sonuçlarının olduğu sayfaları ekle.",
  },
  pdfNoTests: {
    en: "No supported test with a result was found. Scanned or photographed reports cannot be read; attach the text PDF from your lab.",
    tr: "Sonucu olan desteklenen bir test bulunamadı. Taranmış ya da fotoğrafı çekilmiş raporlar okunamaz; laboratuvarının verdiği metin PDF'ini ekle.",
  },
  pdfUnreadable: {
    en: "The PDF could not be read. It may be damaged. Download it again from your lab and retry.",
    tr: "PDF okunamadı. Dosya bozuk olabilir. Laboratuvarından yeniden indirip tekrar dene.",
  },
  pdfDisabled: {
    en: "PDF analysis is disabled on this server.",
    tr: "PDF incelemesi bu sunucuda kapalı.",
  },
};

function forLanguage(language) {
  return Object.fromEntries(Object.entries(chatLabels).map(([key, labels]) => [key, labels[language]]));
}

export const chatTranslations = { en: forLanguage("en"), tr: forLanguage("tr") };
