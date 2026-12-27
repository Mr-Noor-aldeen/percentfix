/* Reading a written share (a percentage, a fraction, a ratio) as one plain number. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PERCENTFIX = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Arabic-locale Excel writes digits as U+0660..U+0669, Persian as U+06F0..U+06F9, and uses
  // U+066B, U+066C and U+066A for the decimal point, thousands mark and percent sign.
  // Read them as the ordinary characters so a file straight out of an Arabic spreadsheet works.
  function asciiDigits(text) {
    return String(text == null ? '' : text)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06f0-\u06f9]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); })
      .replace(/\u066b/g, '.')
      .replace(/\u066c/g, ',')
      .replace(/\u066a/g, '%');
  }


  function parseCsv(text) {
    var source = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var firstLine = source.split(/\r?\n/)[0] || '';
    var delimiter = ',';
    var best = 0;
    [',', ';', '\t', '|'].forEach(function (candidate) {
      var count = firstLine.split(candidate).length - 1;
      if (count > best) { best = count; delimiter = candidate; }
    });
    var rows = [], row = [], field = '', inQuotes = false, i = 0;
    while (i < source.length) {
      var ch = source[i];
      if (inQuotes) {
        if (ch === '"') {
          if (source[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field === '') { inQuotes = true; i++; continue; }
      if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function toCsv(rows) {
    return rows.map(function (row) {
      return row.map(function (cell) {
        var text = cell == null ? '' : String(cell);
        return /[",\n\r]/.test(text) || /^\s|\s$/.test(text) || /^[+=@]/.test(text)
          ? '"' + text.replace(/"/g, '""') + '"'
          : text;
      }).join(',');
    }).join('\n');
  }

  function headerNames(rows) {
    return (rows && rows[0] ? rows[0] : []).map(function (name, i) {
      return String(name == null || name === '' ? 'column ' + (i + 1) : name);
    });
  }

  // A number written the way people write numbers: 1,234.5 or 1.234,5 or 1 234,5.
  function readNumber(text) {
    var value = String(text == null ? '' : text).trim();
    if (!value) return null;
    value = value.replace(/[\s\u00a0\u202f']/g, '');
    value = asciiDigits(value);
    var hasDot = value.indexOf('.') > -1;
    var hasComma = value.indexOf(',') > -1;
    if (hasDot && hasComma) {
      if (value.lastIndexOf(',') > value.lastIndexOf('.')) {
        value = value.replace(/\./g, '').replace(',', '.');
      } else {
        value = value.replace(/,/g, '');
      }
    } else if (hasComma) {
      var parts = value.split(',');
      if (parts.length === 2 && parts[1].length !== 3) value = parts[0] + '.' + parts[1];
      else value = value.replace(/,/g, '');
    }
    if (!/^-?\d*\.?\d+$/.test(value)) return null;
    var number = Number(value);
    return isNaN(number) ? null : number;
  }

  // One written share to one decimal number, or a reason it cannot be read.
  function toDecimal(raw) {
    var original = String(raw == null ? '' : raw).trim();
    var out = { input: original, ok: false, value: null, kind: '', reason: '' };
    if (!original) { out.reason = 'empty'; return out; }

    var text = original
      .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
      .replace(/\u00a0/g, ' ')
      .replace(/^[-–—]\s*/, function (m) { return m.indexOf('-') === 0 ? '-' : '-'; })
      .trim();
    text = asciiDigits(text);

    var negative = false;
    if (/^\(.*\)$/.test(text)) { negative = true; text = text.slice(1, -1).trim(); }
    if (/^-/.test(text)) { negative = true; text = text.slice(1).trim(); }
    if (/^\+/.test(text)) text = text.slice(1).trim();

    function finish(value, kind) {
      out.ok = true;
      out.value = negative ? -value : value;
      out.kind = kind;
      return out;
    }

    var percent = text.match(/^(.*?)\s*(?:%|percent|per cent|pct\.?)$/i);
    if (percent) {
      var asPercent = readNumber(percent[1]);
      if (asPercent === null) { out.reason = 'not a number before the percent sign'; return out; }
      return finish(asPercent / 100, 'percent');
    }

    var inWord = text.match(/^(.*?)\s+in\s+(.*)$/i);
    if (inWord) {
      var part = readNumber(inWord[1]);
      var whole = readNumber(inWord[2]);
      if (part === null || whole === null) { out.reason = 'not two numbers around "in"'; return out; }
      if (whole === 0) { out.reason = 'the "in" number is zero'; return out; }
      return finish(part / whole, 'in');
    }

    // A slash is a division: 3/4 is three quarters.
    var division = text.match(/^([^:\/]+)\/([^:\/]+)$/);
    if (division) {
      var top = readNumber(division[1]);
      var bottom = readNumber(division[2]);
      if (top === null || bottom === null) { out.reason = 'not two numbers around the slash'; return out; }
      if (bottom === 0) { out.reason = 'the bottom of the fraction is zero'; return out; }
      return finish(top / bottom, 'fraction');
    }

    // A colon is a ratio: 1:4 is one part in five.
    var ratio = text.match(/^([^:]+):([^:]+)$/);
    if (ratio) {
      var left = readNumber(ratio[1]);
      var right = readNumber(ratio[2]);
      if (left === null || right === null) { out.reason = 'not two numbers around the colon'; return out; }
      if (left + right === 0) { out.reason = 'the two parts add to zero'; return out; }
      return finish(left / (left + right), 'ratio');
    }

    var plain = readNumber(text);
    if (plain === null) { out.reason = 'not a number this can read'; return out; }
    return finish(plain, 'number');
  }

  // Decimals are written the way a spreadsheet wants: no trailing zeros, a dot for the decimal point.
  function formatNumber(value, options) {
    options = options || {};
    if (value === null || value === undefined || isNaN(value)) return '';
    var decimals = options.decimals;
    var text;
    if (decimals === undefined || decimals === null || decimals === 'auto') {
      text = String(Math.round(value * 1e10) / 1e10);
    } else {
      text = value.toFixed(Number(decimals));
      if (Number(decimals) > 0 && text.indexOf('.') > -1) text = text.replace(/0+$/, '').replace(/\.$/, '');
    }
    if (options.percent === true) {
      var asPercent = Number(text) * 100;
      text = String(Math.round(asPercent * 1e10) / 1e10);
    }
    return text;
  }

  function fixColumn(rows, options) {
    options = options || {};
    var column = Number(options.column);
    var out = {
      rows: (rows || []).map(function (row) { return row.slice(); }),
      column: column, total: 0, ok: 0, empty: 0,
      changed: 0, already: 0, failed: [], kinds: {}, reason: ''
    };
    if (!rows || !rows.length) return out;
    if (isNaN(column) || column < 0 || column >= (rows[0] || []).length) {
      out.reason = 'that column is not in the file';
      return out;
    }
    for (var r = 1; r < rows.length; r++) {
      var cell = rows[r][column];
      out.total++;
      var parsed = toDecimal(cell);
      if (parsed.reason === 'empty') { out.empty++; continue; }
      if (!parsed.ok) {
        out.failed.push({ row: r + 1, value: parsed.input, reason: parsed.reason });
        continue;
      }
      var written = formatNumber(parsed.value, { decimals: options.decimals, percent: options.percent });
      out.rows[r][column] = written;
      out.ok++;
      out.kinds[parsed.kind] = (out.kinds[parsed.kind] || 0) + 1;
      if (String(cell).trim() === written) out.already++; else out.changed++;
    }
    return out;
  }

    // Reading the bytes of a file the person dropped in. UTF-8 first, then the two byte order
  // marks that mean UTF-16 - which is what Excel's "Unicode Text" export writes, and the export
  // Arabic speakers reach for because it is the one that keeps Arabic intact. Without this the
  // UTF-16 file falls through to the code-page guess and every character arrives as garbage.
  // Scores a decoding: Arabic letters and ordinary printable text count in its favour,
  // control characters and replacement characters count hard against it.
  function badness(text) {
    var bad = 0, good = 0, n = text.length;
    for (var i = 0; i < n; i++) {
      var c = text.charCodeAt(i);
      if (c === 0 || (c < 0x20 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) { bad++; continue; }
      if (c < 0x7F) { good++; continue; }
      if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0xFB50 && c <= 0xFEFF)) { good += 2; continue; }
      if ((c >= 0x00A0 && c <= 0x024F) || (c >= 0x2000 && c <= 0x206F) || (c >= 0x0600 && c <= 0x065F)) { good++; continue; }
      if (c === 0x20AC || c === 0x2018 || c === 0x2019 || c === 0x201C || c === 0x201D || c === 0x2013 || c === 0x2014) { good++; continue; }
      // Anything else - CJK, Hangul, private use, symbols - is what a single-byte Arabic file
      // turns into when it is read as UTF-16, so it counts against the reading.
      bad += 2;
    }
    return { bad: bad, score: good - bad * 4 };
  }

  function decodeBytes(bytes) {
    var b = bytes || new Uint8Array(0);
    if (!b.length) return { text: '', encoding: 'utf-8' };
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le' };
    }
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'utf-16be' };
    }
    // No byte order mark. Excel and several ERP exports write UTF-16 without one, and an
    // Arabic file in that shape is mostly ASCII bytes in the low position plus 0x06 in the
    // high one, so a NUL count alone does not catch it and UTF-8 "succeeds" on the noise.
    // Decode every plausible way and keep the one with the fewest control characters.
    var evenNul = 0, oddNul = 0, pairs = 0;
    for (var i = 0; i + 1 < b.length; i += 2) {
      pairs++;
      if (b[i] === 0) evenNul++;
      if (b[i + 1] === 0) oddNul++;
    }
    if (pairs > 4 && oddNul > pairs * 0.6) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'utf-16le' };
    if (pairs > 4 && evenNul > pairs * 0.6) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'utf-16be' };

    var candidates = [];
    if (pairs > 4 && b.length % 2 === 0) {
      try {
        var le = new TextDecoder('utf-16le').decode(b);
        var sl = badness(le);
        candidates.push({ encoding: 'utf-16le', text: le, bad: sl.bad, score: sl.score });
      } catch (error) { /* ignore */ }
      try {
        var be = new TextDecoder('utf-16be').decode(b);
        var sb = badness(be);
        candidates.push({ encoding: 'utf-16be', text: be, bad: sb.bad, score: sb.score });
      } catch (error) { /* ignore */ }
    }
    var utf8 = null;
    try {
      var u = new TextDecoder('utf-8', { fatal: true }).decode(b);
      var su = badness(u);
      utf8 = { encoding: 'utf-8', text: u, bad: su.bad, score: su.score };
    } catch (error) { /* not UTF-8 */ }
    if (utf8) candidates.push(utf8);

    if (candidates.length) {
      var best = candidates[0];
      for (var k = 1; k < candidates.length; k++) {
        // A UTF-16 reading wins only if it scores strictly better, so ordinary UTF-8 text
        // that happens to be even-length is never pulled into UTF-16 by a tie.
        if (candidates[k].score > best.score) best = candidates[k];
      }
      if (best.bad === 0 || best.encoding === 'utf-8') return { text: best.text, encoding: best.encoding };
      // every reading has control characters: fall through to the legacy single-byte path
    }
    var high = 0, run = 0, longestRun = 0;
    for (var j = 0; j < b.length; j++) {
      if (b[j] < 0x80) { run = 0; continue; }
      high++;
      run++;
      if (run > longestRun) longestRun = run;
    }
    var encoding = high && longestRun >= 2 ? 'windows-1256' : 'windows-1252';
    return { text: new TextDecoder(encoding).decode(b), encoding: encoding };
  }

return {
    parseCsv: parseCsv,
    toCsv: toCsv,
    headerNames: headerNames,
    readNumber: readNumber,
    toDecimal: toDecimal,
    formatNumber: formatNumber,
    fixColumn: fixColumn,
    decodeBytes: decodeBytes
  };
});
