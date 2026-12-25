# pdf.js 4.2.67

Mozilla's PDF reader (https://github.com/mozilla/pdf.js, Apache-2.0), unchanged, from the npm package
`pdfjs-dist` 4.2.67. `src/pdf-viewer.html` is the viewer around it, and `npm run build` puts both in the app.

- `pdf.min.mjs`, `pdf.worker.min.mjs`: from `legacy/build`, which also runs in older browsers
- `FoxitSymbol.pfb`, `FoxitDingbats.pfb`: from `standard_fonts`, two fonts of symbols that PDFs may use
  without carrying them (PDFium, see `LICENSE_FOXIT`)

The tables for Chinese, Japanese and Korean PDFs (`cmaps`, 1.2 MB) aren't here. The app gets the ones a
PDF asks for from the same package on jsDelivr.
