# نشر المنهاج الذهبي على minhaj.qalatlaw.com

يعمل بجانب قلعة الضمان على **نفس السيرفر عبر Traefik**:
- قلعة الضمان → `qalatlaw.com`
- المنهاج الذهبي → `minhaj.qalatlaw.com`

لا تستخدم nginx النظامي ولا `certbot --nginx` — المنافذ 80/443 عند Traefik.

---

## 1) DNS

| Type | Name | Value |
|------|------|--------|
| A | `minhaj` | IP السيرفر |

---

## 2) الكود و `.env.local`

```bash
sudo mkdir -p /var/www/minhaj-law
cd /var/www/minhaj-law
git clone https://github.com/0pprp/minhaj_law.git .
cp .env.example .env.local
nano .env.local   # مفاتيح Supabase المنهاج فقط
```

## 3) خدمة Docker داخل `/root/docker-compose.yml`

أضف بجانب `qalatlaw` (قبل `volumes:`):

```yaml
  minhajlaw:
    image: node:20-alpine
    restart: always
    working_dir: /app
    env_file:
      - /var/www/minhaj-law/.env.local
    environment:
      NODE_ENV: production
      PORT: "3000"
      HOSTNAME: "0.0.0.0"
    command: >
      sh -c "npm install && npm run build
      && mkdir -p .next/standalone/.next
      && rm -rf .next/standalone/.next/static .next/standalone/public
      && cp -a .next/static .next/standalone/.next/static
      && cp -a public .next/standalone/public
      && node .next/standalone/server.js"
    volumes:
      - /var/www/minhaj-law:/app
    labels:
      - traefik.enable=true
      - traefik.http.routers.minhajlaw.rule=Host(`minhaj.qalatlaw.com`)
      - traefik.http.routers.minhajlaw.entrypoints=websecure
      - traefik.http.routers.minhajlaw.tls=true
      - traefik.http.routers.minhajlaw.tls.certresolver=mytlschallenge
      - traefik.http.services.minhajlaw.loadbalancer.server.port=3000
```

ثم:

```bash
cd /root
docker compose up -d minhajlaw
docker logs -f root-minhajlaw-1
```

انتظر حتى يظهر `Ready` بدون تحذير standalone، ثم:

```bash
curl -Ik https://minhaj.qalatlaw.com | head -20
```

## 4) Supabase

Authentication → URL Configuration:
- Site URL: `https://minhaj.qalatlaw.com`
- Redirect URLs: `https://minhaj.qalatlaw.com/**`

## 5) تحديثات لاحقة

```bash
cd /var/www/minhaj-law
git fetch origin && git reset --hard origin/main
cd /root && docker compose restart minhajlaw
```
