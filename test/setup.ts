// happy-dom starts documents without a doctype (quirks mode), which KaTeX
// refuses to render in. The app's index.html has one; match it.
if (typeof document !== 'undefined' && !document.doctype) {
  document.insertBefore(document.implementation.createDocumentType('html', '', ''), document.documentElement)
}

// happy-dom does not implement compatMode; KaTeX checks it.
if (typeof document !== 'undefined' && document.compatMode !== 'CSS1Compat') {
  Object.defineProperty(document, 'compatMode', { value: 'CSS1Compat', configurable: true })
}
