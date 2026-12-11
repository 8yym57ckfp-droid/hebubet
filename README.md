# EC PAY Üye Sitesi — mevcut test paneline bağlı

Bu bağımsız üye arayüzü, `config.js` içindeki API adresine bağlanır. Yatırım ve çekim talepleri bu API'nin panelinde görünür. Bu site için veritabanı veya Owner parolası gerekmez.

## GitHub
Bu klasörün içindeki beş dosyayı (`index.html`, `app.js`, `config.js`, `ecpay-mark-owner.svg`, `README.md`) GitHub deposunun köküne yükleyin.

## Yeni Render hesabı
1. **New → Static Site** seçin ve GitHub deposunu bağlayın.
2. Root Directory boş, Build Command boş, Publish Directory `.` olsun.
3. Deploy bitince Render'ın verdiği statik site adresini kopyalayın.

## Mevcut panelin API'sine izin verin
Mevcut panelin **Web Service → Environment** sayfasında `ALLOWED_ORIGINS` değişkenine statik site adresinin tam origin değerini ekleyin. Örnek biçim: `https://ornek-site.onrender.com` (sonunda `/` veya yol olmadan). Değişken zaten varsa diğer adresleri silmeyip virgülle ekleyin. Mevcut panel servisini yeniden deploy edin.

`config.js` şu an mevcut test panelinin adresine ayarlı. Site açıldığında API bağlantı durumu görünür. Talepler mevcut test panelinin veritabanına yazılır; yalnızca test hesabı ve test bilgisi kullanın.
