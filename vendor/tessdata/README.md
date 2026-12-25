# Languages for "Text from a picture"

`languages.json` lists the languages Tesseract can read: the ISO 639-1 code, Tesseract's own name, the
English name, the language's own name, and the size and Git fingerprint of its data file. The app checks a
downloaded data file against the last two.

- Language codes and names: https://github.com/meikidd/iso-639-1 version 2.1.11 (MIT, `LICENSE-iso-639-1`)
- Data files: https://github.com/tesseract-ocr/tessdata_fast version 4.1.0 (Apache-2.0), fetched from there
  the first time a language is used
