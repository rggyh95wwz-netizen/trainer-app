'use strict';
/* Zeichen für den Platzplan: Pylonen, Teller, Tore, Kinder und Ball. Masse in Metern um den Punkt, an dem das Ding steht. */
const MATERIALFARBE = { r: ['#FF6A5E', '#E2352F', '#A81D1F'], y: ['#FFEB99', '#FFC928', '#C98A00'], w: ['#FFFFFF', '#F1F3F1', '#AEB9B1'] }, UMRISS = '#1B1712', SCHATTEN = '#08180F';
const RUND = { 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, umriss = (w = .14) => ({ stroke: UMRISS, 'stroke-width': w, ...RUND });
/* form() rundet Zahlen auf eine Stelle, hier zählt die zweite. */
const genau = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)]));
const pfad = (d, fill, mehr = {}) => form('path', genau({ d, fill, ...mehr })), oval = (cx, cy, rx, ry, fill, mehr = {}) => form('ellipse', genau({ cx, cy, rx, ry, fill, ...mehr }));

/* Einfache niedrige Form, rot oder gelb. */
function pyloneZeichen(farbe) {
  const [hell, mitte, dunkel] = MATERIALFARBE[farbe] || MATERIALFARBE.r;
  return [oval(.14, .58, 1.15, .28, SCHATTEN, { 'fill-opacity': .25 }), pfad('M-.34-.85Q0-1.06.34-.85L1.08 .2Q1.2 .52.84 .6Q0 .74-.84 .6Q-1.2 .52-1.08 .2Z', mitte, { stroke: dunkel, 'stroke-width': .1, ...RUND }), pfad('M-.34-.62L-.78 .06', 'none', { stroke: hell, 'stroke-width': .2, ...RUND })];
}
/* Hoch, zum Umschiessen. */
function hohePylone() {
  const [hell, mitte, dunkel] = MATERIALFARBE.r;
  return [oval(.18, .75, 1.15, .3, SCHATTEN, { 'fill-opacity': .25 }), pfad('M-1.12 .5L-.8 .12H.8L1.12 .5Q1.15 .72 .9 .78Q0 1-.9 .78Q-1.15 .72-1.12 .5Z', mitte, umriss()), pfad('M-.68 .28L-.24-1.8Q-.2-2.05 0-2.05T.24-1.8L.68 .28Q0 .66-.68 .28Z', mitte, umriss()), pfad('M.06-1.9Q.15-1.9 .17-1.74L.58 .25Q.4 .38 .2 .41Z', dunkel, { 'fill-opacity': .6 }), pfad('M-.14-1.6L-.44-.05', 'none', { stroke: hell, 'stroke-width': .17, ...RUND })];
}
/* Flach mit Loch, weiss oder rot. */
function tellerZeichen(farbe) {
  const [, mitte, dunkel] = MATERIALFARBE[farbe] || MATERIALFARBE.w;
  return [oval(.14, .4, 1.15, .32, SCHATTEN, { 'fill-opacity': .25 }), pfad('M-1.1 .12Q-.95-.2-.5-.42H.5Q.95-.2 1.1 .12Q.95 .52 0 .54Q-.95 .52-1.1 .12Z', mitte, umriss()), pfad('M-1.02 .16Q0 .5 1.02 .16Q.8 .46 0 .47Q-.8 .46-1.02 .16Z', dunkel, { 'fill-opacity': .7 }), oval(0, -.38, .46, .16, '#23402F', umriss(.1))];
}
/* Ganz flach aus Gummi, weiss oder rot. Liegt im Feld und stört den Ball nicht. */
function gummiZeichen(farbe) {
  const [hell, mitte, dunkel] = MATERIALFARBE[farbe] || MATERIALFARBE.w;
  return [oval(0, .08, .8, .42, dunkel), oval(0, 0, .8, .42, mitte), oval(0, 0, .5, .24, 'none', { stroke: farbe === 'r' ? hell : dunkel, 'stroke-width': .08 })];
}
/* Gezeichnet ist das Tor links: Öffnung nach rechts, Netz nach links. Die anderen Seiten sind gedreht oder gespiegelt. */
const TORDREHUNG = { l: '', r: 'scale(-1 1)', o: 'rotate(90)', u: 'rotate(-90)' };
function torZeichen(gross, seite) {
  const g = form('g', { transform: TORDREHUNG[seite] || '' });
  if (!gross) {
    const bogen = 'M0-1.2C-1.9-1.1-1.9 1.1 0 1.2Q-.45 0 0-1.2Z';
    g.append(pfad(bogen, SCHATTEN, { 'fill-opacity': .2, transform: 'translate(.15 .25)' }), pfad(bogen, '#fff', { 'fill-opacity': .45, stroke: '#fff', 'stroke-width': .3, ...RUND }), oval(0, -1.2, .2, .2, '#4A4A55'), oval(0, 1.2, .2, .2, '#4A4A55'));
    return [g];
  }
  const rahmen = 'M0-2.5Q-1.8-2.35-1.84-1.4L-2 2.5H0Z'; let netz = 'M-.66-2.42V2.5M-1.32-2.2V2.5';
  for (let y = -2; y < 2.5; y += .5) { const hoch = Math.max(.02, (1.5 - y) * .09), tief = -1.84 - (y + 2.5) * .03; netz += `M0 ${(y - hoch).toFixed(2)}Q${(tief * .6).toFixed(2)} ${(y - hoch).toFixed(2)} ${(y === -2 ? -1.68 : tief).toFixed(2)} ${y}`; }
  g.append(pfad(rahmen, SCHATTEN, { 'fill-opacity': .2, transform: 'translate(.15 .3)' }), pfad(rahmen, '#fff', { 'fill-opacity': .16 }), pfad(netz, 'none', { stroke: '#16241B', 'stroke-width': .1 }), pfad(rahmen, 'none', { stroke: '#16241B', 'stroke-width': .18, ...RUND }),
    pfad('M0-2.6V2.6', 'none', { stroke: '#5B6170', 'stroke-width': .56 }), pfad('M0-2.55V2.55', 'none', { stroke: '#F2F2F8', 'stroke-width': .38 }));
  return [g];
}
const ringZeichen = farbe => [oval(0, 0, 1, 1, 'none', { stroke: { b: '#2F6FE0', o: '#FF8A1F' }[farbe] || MATERIALFARBE[farbe]?.[1] || '#FFC928', 'stroke-width': .35 })];
/* Der Punkt ist zwischen den Füssen und der Brust, damit die Figur auf ihrer Position steht. */
function kindZeichen(trikot) {
  const hell = ['#fff', '#FFD400'].includes(trikot), hose = hell ? '#22262B' : '#fff', haut = '#F0BE94', arme = 'M-.5-1.5L-1.05-.75M.5-1.5L1.05-.8', beine = 'M-.3-.1L-.55 .95M.3-.1L.6 .9', linie = (d, farbe, w) => pfad(d, 'none', { stroke: farbe, 'stroke-width': w, ...RUND });
  return [oval(.15, 1.05, .95, .3, SCHATTEN, { 'fill-opacity': .28 }), linie(beine, UMRISS, .52), linie(beine, trikot, .32), linie(arme, UMRISS, .44), linie(arme, haut, .26), pfad('M-.55-.55H.55L.68 .2H.06L0-.05L-.06 .2H-.68Z', hose, umriss(.11)),
    pfad('M-.35-1.8H.35L.85-1.35L.6-1.08L.55-.45H-.55L-.6-1.08L-.85-1.35Z', trikot, umriss(.11)), oval(0, -2.3, .48, .48, haut, umriss(.11)), pfad('M-.5-2.25Q-.55-2.85 0-2.85T.5-2.25Q.2-2.5-.5-2.25Z', '#2B1B12', umriss(.11))];
}
const ballZeichen = () => [oval(0, 0, .48, .48, '#fff', umriss(.13)), pfad('M0-.22L.21-.07L.13 .18H-.13L-.21-.07Z', UMRISS)];
/* Ein Zeichen an seinem Ort. */
function zeichenAn(x, y, teile, { k = 1, matt = false } = {}) { const g = form('g', { transform: `translate(${x.toFixed(2)} ${y.toFixed(2)})${k === 1 ? '' : ` scale(${k})`}`, class: matt ? 'matt' : '' }); g.append(...teile); return g; }
