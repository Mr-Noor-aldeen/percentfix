# Percentages, fractions and ratios as plain numbers

> Part of a set of small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

One column holds `12.5%`, `3/4`, `1:4`, `1 in 4` and `1.234,5 %`. Every one of them is a share, none of them is a number a formula can use, and the sums built on them are wrong.

https://mr-noor-aldeen.github.io/percentfix/

## What it does

- Reads a percent sign or the word `percent` as a division by a hundred, and the `1,234.5` and `1.234,5` ways of writing a number both.
- Reads a slash as a division (`3/4` is three quarters) and a colon as a ratio of parts (`1:4` is one part in five, which is 0.2, not a quarter). The two are different on purpose and the page says so.
- Reads "one in four" as a quarter.
- Treats a bracketed value, `(12%)`, as negative, the way accounts write it, and a dash as a minus.
- Writes the answer with as many decimals as it needs, or a fixed number you choose, and can write it back as a percentage number instead of a decimal.
- Names every value it could not read, with its row number and the reason, and leaves that text exactly as it was.
- Counts what it changed, what was already plain, what was empty, and how many of each kind it read.

## What it does not do

It does not guess. "About a third" is refused rather than turned into 0.33. It does not touch a column it cannot find, and it does not round anything unless you ask for a fixed number of decimals.

## Runs offline

One page, two scripts, no dependencies, no network calls. Open `index.html` from disk and it works.

## Checks

```
node test.js
```

Thirty-five checks: a percentage, a space before the sign, a decimal comma, the word percent, `pct`, a thousands separator, a European thousands separator, a slash fraction, a colon ratio, "one in four", a plain decimal, a negative percentage, a bracketed negative, a dash minus, a zero bottom refused, a zero on the right of a ratio allowed, words refused, an empty cell, the kind of each value, trimmed trailing zeros, a fixed number of decimals, the percent output, the column rewritten with other columns untouched, an unreadable value kept, empty counted apart, changed versus already plain, the kinds counted, a column that is not there, the input not modified, a semicolon file, a quoted comma round trip, an Arabic percent sign, and Arabic-Indic digits with an Arabic decimal mark.
