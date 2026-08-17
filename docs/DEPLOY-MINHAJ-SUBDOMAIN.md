# نشر المنهاج الذهبي على minhaj.qalatlaw.com

يعمل بجانب قلعة الضمان على **نفس السيرفر**:
- قلعة الضمان → عادة منفذ `3000` + نطاقها الحالي
- المنهاج الذهبي → منفذ `3001` + `minhaj.qalatlaw.com`

---

## 1) DNS (لوحة الدومين)

أضف سجل:

| Type | Name   | Value              | TTL  |
|------|--------|--------------------|------|
| A    | minhaj | `IP_السيرفر`        | Auto |

أو إن كان الدومين خلف Cloudflare Proxy: نفس السجل مع Proxy ON/OFF حسب رغبتك.

انتظر دقيقة ثم اختبر من جهازك:
```bash
nslookup minhaj.qalatlaw.com
```

يجب أن يرجع IP السيرفر.

---

## 2) على السيرفر — استنساخ المشروع

```bash
sudo mkdir -p /var/www/minhaj-law
sudo chown -R $USER:$USER /var/www/minhaj-law
cd /var/www/minhaj-law
git clone https://github.com/0pprp/minhaj_law.git .
```

أنشئ `.env.local` من المثال (مفاتيح **Supabase المنهاج فقط** — لا تنسخ مفاتيح قلعة الضمان):

```bash
cp .env.example .env.local
nano .env.local
```

---

## 3) Docker (منفذ 3001)

من مجلد المشروع:

```bash
cd /var/www/minhaj-law
docker compose up -d
```

أو إن كان `docker-compose.yml` عندك في `/root` مع خدمات أخرى، أضف خدمة `minhajlaw` هناك بنفس محتوى الملف في المستودع.

أول بناء:

```bash
cd /var/www/minhaj-law
chmod +x scripts/deploy.sh
./scripts/deploy.sh
```

تحقق:
```bash
curl -I http://127.0.0.1:3001
docker ps | grep minhaj
```

---

## 4) Nginx + SSL

```bash
sudo cp /var/www/minhaj-law/scripts/nginx-minhaj.conf.example /etc/nginx/sites-available/minhaj-law
sudo ln -sf /etc/nginx/sites-available/minhaj-law /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d minhaj.qalatlaw.com
```

بعدها افتح: https://minhaj.qalatlaw.com

---

## 5) ربط Supabase (مهم للدخول)

في مشروع Supabase الخاص بالمنهاج:

**Authentication → URL Configuration**
- Site URL: `https://minhaj.qalatlaw.com`
- Redirect URLs: أضف
  - `https://minhaj.qalatlaw.com/**`
  - `https://minhaj.qalatlaw.com/auth/callback` (إن وُجد)

لا تخلط مع مشروع قلعة الضمان.

---

## 6) تحديثات لاحقة

```bash
cd /var/www/minhaj-law
./scripts/deploy.sh
```

---

## ملاحظات سريعة

- المنفذ `3001` حتى لا يتعارض مع قلعة الضمان على `3000`.
- كل شركة = مجلد + container + `.env.local` + مشروع Supabase منفصل.
- إن فشل HTTPS: تأكد DNS يشير للسيرفر وأن المنفذ 80/443 مفتوح في الجدار الناري.
