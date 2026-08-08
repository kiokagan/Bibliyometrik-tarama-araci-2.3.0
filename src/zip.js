/* zip.js - bagimliliksiz minimal ZIP yazici (STORE yontemi).
   .xlsx ve .docx dosyalari birer ZIP konteyneridir; sikistirmasiz (STORE)
   uretim tamamen gecerlidir ve Word/Excel tarafindan sorunsuz acilir. */
(function (root) {
  'use strict';
  var BT = (root.BT = root.BT || {});

  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(buf) {
    var c = 0xffffffff;
    for (var i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function utf8(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    return new Uint8Array(Buffer.from(str, 'utf8'));
  }

  function dosTime(d) {
    return ((d.getHours() << 11) | (d.getMinutes() << 5) | (Math.floor(d.getSeconds() / 2))) & 0xffff;
  }
  function dosDate(d) {
    return (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;
  }

  function w16(a, o, v) { a[o] = v & 0xff; a[o + 1] = (v >>> 8) & 0xff; }
  function w32(a, o, v) { a[o] = v & 0xff; a[o + 1] = (v >>> 8) & 0xff; a[o + 2] = (v >>> 16) & 0xff; a[o + 3] = (v >>> 24) & 0xff; }

  /* files: [{name:'word/document.xml', data:'...' | Uint8Array}] -> Uint8Array */
  function makeZip(files) {
    var now = new Date();
    var t = dosTime(now), dt = dosDate(now);
    var parts = [], central = [], offset = 0;

    files.forEach(function (f) {
      var nameBytes = utf8(f.name);
      var data = typeof f.data === 'string' ? utf8(f.data) : f.data;
      var crc = crc32(data);

      var local = new Uint8Array(30 + nameBytes.length);
      w32(local, 0, 0x04034b50);
      w16(local, 4, 20);           // version needed
      w16(local, 6, 0x0800);       // UTF-8 flag
      w16(local, 8, 0);            // STORE
      w16(local, 10, t); w16(local, 12, dt);
      w32(local, 14, crc);
      w32(local, 18, data.length);
      w32(local, 22, data.length);
      w16(local, 26, nameBytes.length);
      w16(local, 28, 0);
      local.set(nameBytes, 30);

      parts.push(local, data);

      var cen = new Uint8Array(46 + nameBytes.length);
      w32(cen, 0, 0x02014b50);
      w16(cen, 4, 20); w16(cen, 6, 20);
      w16(cen, 8, 0x0800); w16(cen, 10, 0);
      w16(cen, 12, t); w16(cen, 14, dt);
      w32(cen, 16, crc);
      w32(cen, 20, data.length);
      w32(cen, 24, data.length);
      w16(cen, 28, nameBytes.length);
      w16(cen, 30, 0); w16(cen, 32, 0); w16(cen, 34, 0); w16(cen, 36, 0);
      w32(cen, 38, 0);
      w32(cen, 42, offset);
      cen.set(nameBytes, 46);
      central.push(cen);

      offset += local.length + data.length;
    });

    var cenSize = central.reduce(function (a, b) { return a + b.length; }, 0);
    var end = new Uint8Array(22);
    w32(end, 0, 0x06054b50);
    w16(end, 8, files.length); w16(end, 10, files.length);
    w32(end, 12, cenSize);
    w32(end, 16, offset);

    var total = offset + cenSize + 22;
    var out = new Uint8Array(total), p = 0;
    parts.concat(central, [end]).forEach(function (chunk) { out.set(chunk, p); p += chunk.length; });
    return out;
  }

  BT.zip = { makeZip: makeZip, crc32: crc32, utf8: utf8 };
})(typeof self !== 'undefined' ? self : globalThis);
