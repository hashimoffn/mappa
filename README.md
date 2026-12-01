# Mappa — Canlı Yol Problemləri Platforması

Qara və ağ kontur üslublu **Google Maps** üzərində istifadəçilərin yolda qarşılaşdıqları problemləri uyğun **rəngli nöqtələr** kimi qeyd edib digər insanlarla paylaşdığı platforma.

## Xüsusiyyətlər
- **Qara və Ağ Kontur Google Maps (`js/map.js`):** Peyk görüntüsü olmadan, yalnız qara-ağ küçə və kontur xəritəsi (`Qara Kontur` / `Ağ Kontur` keçidi ilə).
- **Rəngli Hadisə Nöqtələri:**
  - 🔴 **Qırmızı (`#ef4444`):** Avtoqəza
  - 🟠 **Narıncı (`#f97316`):** Sıxlıq / Tıxac
  - 🟡 **Sarı (`#eab308`):** Təmir / Bağlı yol
  - 🟣 **Bənövşəyi (`#a855f7`):** Təhlükə / Çuxur
  - 🔵 **Mavi (`#3b82f6`):** Yol Patrul
  - 🩵 **Firuzəyi (`#06b6d4`):** Su basması / Hava
- **Dəqiq Konum (`js/geolocation.js`):** Brauzer GPS izləməsi + kompüterdə GPS olmadıqda xəritə mərkəzindən **"Buradayam ✓"** təsdiqi, sürüklənə bilən konum nöqtəsi və küçə axtarışı.
- **Yeni Mappa Loqosu:** `assets/mappa-logo.svg`.
