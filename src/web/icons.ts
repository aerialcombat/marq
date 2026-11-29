// The web viewer's icon set, behind one resolver so it can be swapped whole.
// Stroke icons drawn with currentColor; sized by CSS.

const paths = {
  open: '<path d="M3 7.5V18a1.5 1.5 0 0 0 1.5 1.5h15A1.5 1.5 0 0 0 21 18V9a1.5 1.5 0 0 0-1.5-1.5H12l-2-2.5H4.5A1.5 1.5 0 0 0 3 6.5z"/>',
  save: '<path d="M12 4v11"/><path d="m7 10.5 5 5 5-5"/><path d="M5 19.5h14"/>',
  source: '<path d="m8.5 7.5-5 4.5 5 4.5"/><path d="m15.5 7.5 5 4.5-5 4.5"/>',
  system: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
  light:
    '<circle cx="12" cy="12" r="3.5"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  dark: '<path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z"/>',
  arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  // The app mark (design/icon.svg, web/public/favicon.svg): a serif M over a
  // highlighter stroke, cropped to the glyph and drawn in currentColor.
  logo: '<g stroke="none" transform="translate(12 12) scale(0.0455) translate(-512 -508)"><path d="M266 594 L766 580 L758 668 L258 682 Z" fill="var(--color-mark-solid)"/><g fill="currentColor" transform="translate(512 512) scale(0.86) translate(-533 -510)"><rect x="330" y="320" width="52" height="380"/><path d="M336 320 H440 L572 637 L548 700 H494 Z"/><path d="M638 320 H690 L548 700 H496 Z"/><rect x="642" y="320" width="100" height="380"/><rect x="288" y="656" width="136" height="44"/><rect x="598" y="656" width="182" height="44"/><rect x="288" y="320" width="60" height="44"/><rect x="690" y="320" width="90" height="44"/></g></g>',
} as const

export type IconName = keyof typeof paths

export function icon(name: IconName): SVGSVGElement {
  const template = document.createElement('template')
  template.innerHTML = `<svg class="web-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths[name]}</svg>`
  return template.content.firstElementChild as SVGSVGElement
}
