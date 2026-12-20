/* Reads cards off the main thread. Receives {id, rgba|gray, w, h}, answers {id, cards}. */
importScripts('codes.js', 'detector.js');
CardReader.init(self.CARD_CODES);
self.onmessage = function (e) {
  var m = e.data, gray = m.gray;
  try {
    if (!gray) {
      var px = new Uint8Array(m.rgba), n = m.w * m.h; gray = new Uint8Array(n);
      for (var i = 0, j = 0; i < n; i++, j += 4) gray[i] = (px[j] * 77 + px[j + 1] * 151 + px[j + 2] * 28) >> 8;
    }
    var t = Date.now(), cards = CardReader.detect(gray, m.w, m.h, m.opt || {});
    self.postMessage({ id: m.id, cards: cards, ms: Date.now() - t });
  } catch (err) {
    self.postMessage({ id: m.id, error: String(err && err.message || err) });
  }
};
