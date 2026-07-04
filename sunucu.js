// ============================================================
//  LABİRENT v4 — çevrimiçi oda rölesi (WebSocket)
//  Kurulum:   npm install ws
//  Çalıştır:  node sunucu.js          (varsayılan port: 8765)
//  Oyunda "Sunucu adresi" alanına şunu yazın:
//     aynı makine:  ws://localhost:8765
//     aynı ağ:      ws://<bu-makinenin-IP-adresi>:8765
//  Not: Oyun dosyasını https üzerinden açarsanız tarayıcı wss:// ister;
//  yerel dosya (file://) veya http için ws:// yeterlidir.
// ============================================================
const { WebSocketServer } = require("ws");
const PORT = process.env.PORT || 8765;
const wss = new WebSocketServer({ port: PORT });

const odalar = new Map(); // kod → { uyeler: Map<ad, ws>, host: ad }
const K = "ABCDEFGHJKLMNPRSTUVYZ23456789";
const kodUret = () => Array.from({ length: 6 }, () => K[Math.floor(Math.random() * K.length)]).join("");

function lobiYayinla(kod) {
  const o = odalar.get(kod);
  if (!o) return;
  const m = JSON.stringify({ t: "lobi", oyuncular: [...o.uyeler.keys()], host: o.host });
  for (const ws of o.uyeler.values()) if (ws.readyState === 1) ws.send(m);
}

wss.on("connection", ws => {
  ws.on("message", veri => {
    let m; try { m = JSON.parse(veri); } catch (e) { return; }

    if (m.t === "kur") {                        // oda kur → 6 haneli kod üret
      let kod; do { kod = kodUret(); } while (odalar.has(kod));
      odalar.set(kod, { uyeler: new Map([[m.ad, ws]]), host: m.ad });
      ws.oda = kod; ws.ad = m.ad;
      ws.send(JSON.stringify({ t: "kuruldu", kod }));
      lobiYayinla(kod);

    } else if (m.t === "katilim") {             // koda katıl
      const o = odalar.get((m.kod || "").toUpperCase());
      if (!o) { ws.send(JSON.stringify({ t: "hata", neden: "Oda bulunamadı." })); return; }
      if (o.uyeler.size >= 10) { ws.send(JSON.stringify({ t: "hata", neden: "Oda dolu (10 kişi)." })); return; }
      if (o.uyeler.has(m.ad)) { ws.send(JSON.stringify({ t: "hata", neden: "Bu takma ad odada zaten var." })); return; }
      o.uyeler.set(m.ad, ws); ws.oda = (m.kod || "").toUpperCase(); ws.ad = m.ad;
      lobiYayinla(ws.oda);

    } else if (m.t === "yayin") {               // odadaki diğer herkese ilet
      const o = odalar.get(ws.oda); if (!o) return;
      const paket = JSON.stringify({ t: "mesaj", kimden: ws.ad, v: m.v });
      for (const uye of o.uyeler.values()) if (uye !== ws && uye.readyState === 1) uye.send(paket);

    } else if (m.t === "ozel") {                // tek kişiye ilet (rol bildirimi vb.)
      const o = odalar.get(ws.oda); if (!o) return;
      const hedef = o.uyeler.get(m.kime);
      if (hedef && hedef.readyState === 1)
        hedef.send(JSON.stringify({ t: "mesaj", kimden: ws.ad, v: m.v }));
    }
  });

  ws.on("close", () => {
    const o = odalar.get(ws.oda); if (!o) return;
    o.uyeler.delete(ws.ad);
    if (o.uyeler.size === 0) odalar.delete(ws.oda);
    else { if (o.host === ws.ad) o.host = [...o.uyeler.keys()][0]; lobiYayinla(ws.oda); }
  });
});

console.log("⚰️  LABİRENT rölesi hazır → ws://localhost:" + PORT);
