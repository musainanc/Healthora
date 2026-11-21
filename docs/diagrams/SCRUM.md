# Healthora Scrum ve GitHub Projects

[Teslim takvimi ve iki dilli görevler](SCRUM_BACKLOG.md), proje yol haritası ve CMPE 331 syllabus esas alınarak hazırlandı.

[Uygulama Kanban panosu](KANBAN.md) G/T görevlerinin teknik durumunu ve bağımlılıklarını gösterir. [AI görev seçme ve uygulama kuralları](../../AGENTS.md) repo kökündedir.

[Canlı GitHub iş akışı](GITHUB_TASK_WORKFLOW.md), mevcut issue'lardan yapılabilir işleri ve inceleme bekleyen PR'ları belirleme, görev dalı açma ve `main` hedefli PR teslimi kurallarını içerir.

## Sprint planı

| Dönem (2026, İstanbul) | Sprint hedefi | Kontrol noktası |
| --- | --- | --- |
| S1 · 18–22 Kasım | Oturum açan kullanıcı sentetik verilerle profilini, planını, günlük kaydını ve takvimini tek akışta kullanabilir. | 22 Kasım sprint demosu ve retrospektif |
| S2 · 23–28 Kasım | Canlı AI, RAG ve doğrulanmış PDF akışı test edilir. Syllabus’ın istediği sonuçlar raporlanır. | 24 Kasım 23:59 akran değerlendirmesi. 27 Kasım rapor incelemesi. 28 Kasım 23:59 test raporu. |
| Teslim · 29–30 Kasım | İncelenen sürüm buluta dağıtılır ve kaynak paketi teslim edilir. | 30 Kasım 23:59 codebase |
| Sunum · TBA | Temel kullanım akışları, testler ve AI geliştirme süreci gösterilir. | Tarihi ders duyurusundan doğrula. 11 Aralık 23:59 akran değerlendirmesi. |

Kapasite varsayımı 4–6 kişilik ekip. Her kart yaklaşık 0,5–2 kişi-günlük bir sonuç üretir. S1'i API/veri, plan/AI, takip/takvim ve CI/test hatlarında paralel yürütün. Dört kişide CI/test sahibi diğer hatlarla testleri paylaşır. Sprint başında izin ve ders programını düşüp kartları gerçek kapasiteye göre çekin. Önce P0, ardından bağımlılığı hazır P1 kartları alın. S2'de testleri 23 Kasım'da başlatın ve özellik birleşimlerini 26 Kasım'a hedefleyin. Yetişmeyen kapsamı ve test boşluklarını raporda açıkça kaydedin.

## Pano kurulumu

1. GitHub’da repo sahibi veya org altında **Healthora Scrum** adlı bir **Project** oluşturun. Repo **Settings → General → Features** altında **Issues** etkin olsun. Repodaki **Projects → Link a project** ile panoyu bağlayın.
2. **Status** seçeneklerini aşağıdaki sırada oluşturun. Ek alanlar olarak **Sprint** (single select: S1, S2, Teslim, Sunum), **Priority** (P0/P1), **Size** (number, kişi-gün) ve isteğe bağlı **Target date** (date) ekleyin. Issue üzerinde **Assignees** ve `area:ai`, `area:tracking`, `area:qa` gibi etiketleri kullanın.
3. **Sprint Board** görünümünü Board olarak açın, Status’a göre gruplayın ve aktif sprint için `sprint:S1` benzeri filtre uygulayın. **Product Backlog** adlı Table görünümünde tüm açık issue’ları gösterin ve Priority ile sıralayın. Syllabus teslimleri için iki repo milestone’u açın: **Testing Report · Nov 28** ve **Codebase · Nov 30**. Sprint çalışma dönemini, milestone teslimi temsil eder.
4. Panonun **Workflows** menüsünden **Auto-add to project** kuralını Healthora reposu ve `is:issue is:open` filtresiyle etkinleştirin. Eklenen öğeler için Status → Backlog ve kapanan issue için Status → Done kurallarını açın. Var olan issue’ları **Add item** üzerinden ekleyin. Auto-add kullanılamıyorsa issue kenar çubuğundaki **Projects** alanından ekleyin.
5. [Backlog](SCRUM_BACKLOG.md) satırlarının her birini **Issues → New issue → Scrum task** üzerinden ekleyin. Başlığa kart kodu ve iki dilli başlığı, gövdeye iki dilli kabul ölçütlerini girin. Var olan eşdeğer issue’yu kart koduyla güncelleyin. Bağımlılıkları issue referanslarıyla, varsa **Blocked by** ilişkisiyle bağlayın. İlgili büyük işi takip etmek gerekiyorsa GitHub sub-issues ile ilişkilendirin.

| Status | Geçiş koşulu |
| --- | --- |
| Backlog | Yeni kart, kapsam veya öncelik görüşülebilir. |
| Ready | Sprint, sahibi, kabul ölçütü ve boyut belli. Bağımlılıkları çözülmüş, sıradan çekilebilir. |
| In Progress | Sahip işe başladı. Kişi başına başlangıç sınırı 1 aktif kart. |
| In Review | PR veya teslim artefaktı hazır. Ekip için başlangıç sınırı 3 kart. |
| Done | Kabul koşulları doğrulandı. İlgili PR birleştirildi veya teslim kanıtı issue’ya eklendi. Issue kapandı. |

Bloke kart yerinde kalsın. `blocked` etiketi ve issue yorumu üzerinden sebebi, beklenen adımı, sorumlusunu yazın. Engeli kaldırınca etiketi silin. Yeniden açılan kartı triyajdan sonra Ready veya Backlog’a alın. İptal edilen işi gerekçesiyle **Closed as not planned** kapatıp aktif görünümden arşivleyin. Sprint review'da teslim edilen işleri doğrulayın.

## Görevleri güncelleme

GitHub Issues kapsamın, kabul ölçütlerinin, tartışmanın ve kanıtın güncel kaydıdır. Projects aynı issue'nun durumunu, sprintini, boyutunu ve önceliğini gösterir. [Sprint backlog dosyası](SCRUM_BACKLOG.md) başlangıç listesidir.

- Sprint planlamada sprint hedefini ve ekip kapasitesini yazın. Daily’de panoyu sağdan sola gözden geçirip review ve blokajları çözün. Sprint sonunda demo ve kısa retro yapın.
- Kapsam değişirse issue’daki EN ve TR metinlerini birlikte düzenleyin. Kararı yorumda özetleyin. İki kişi-gününü aşan veya birden çok bağımsız çıktı içeren işi ayrı kartlara bölün. Yeni işler için bağımlılık ve test bağlantılarını ekleyin.
- PR gövdesinde `Closes #42` kullanın. Bir kart birkaç PR gerektiriyorsa ara PR’larda `Refs #42`, son PR’da `Closes #42` kullanın. Test raporunda gereksinim → issue → test → sonuç bağını kaydedin.
- Sprint sonunda açık kartların kalan işini değerlendirin ve yeni sprinti güncelleyin. Repo takım kontağı haftada en az bir kez triage yapar, panonun kullanımını takip eder ve geliştirmeye de katkı verir.
- Done ölçütü olarak kabul koşulları, ilgili test/kanıt, bir ekip üyesinin incelemesi ve birleşmiş PR veya teslim kaydı birlikte aranır.
