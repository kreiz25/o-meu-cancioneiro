import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Minus, Pencil, Plus, Printer, ScanText, ScrollText, X } from 'lucide-react'
import type { AppSettings, Song, SongLine } from '../types'
import { intervalBetweenKeys, prefersFlats, transposeChord, transposeKey } from '../domain/music'

export default function Performance({ song, keyOverride, queue, settings, onSettings, onClose, onEdit, onQueueIndex }: {
  song: Song; keyOverride: string; queue?: { song: Song; key: string }[]; settings: AppSettings
  onSettings: (settings: AppSettings) => Promise<void>; onClose: () => void; onEdit: (song: Song) => void; onQueueIndex?: (song: Song, key: string) => void
}) {
  const [offset, setOffset] = useState(0)
  const [scrolling, setScrolling] = useState(false)
  const [autoZoom, setAutoZoom] = useState(true)
  const [lineWidth, setLineWidth] = useState(0)
  const [printFontSize, setPrintFontSize] = useState<number | null>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLElement>(null)
  const wake = useRef<WakeLockSentinel | null>(null)
  const index = queue?.findIndex(item => item.song.id === song.id) ?? -1
  const baseOffset = keyOverride && song.originalKey ? intervalBetweenKeys(song.originalKey, keyOverride) ?? 0 : 0
  const totalOffset = baseOffset + offset
  const shownKey = keyOverride ? transposeKey(keyOverride, offset) : song.originalKey ? transposeKey(song.originalKey, totalOffset) : ''

  useEffect(() => {
    if (!scrolling) return
    let frame = 0
    const tick = () => {
      if (!scroll.current) return
      scroll.current.scrollTop += 0.55
      if (scroll.current.scrollTop + scroll.current.clientHeight < scroll.current.scrollHeight) frame = requestAnimationFrame(tick)
      else setScrolling(false)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [scrolling, song.id])

  useEffect(() => {
    if (!settings.keepAwake || !('wakeLock' in navigator)) return
    let active = true
    void navigator.wakeLock.request('screen').then(value => { if (active) wake.current = value; else void value.release() }).catch(() => {})
    return () => { active = false; void wake.current?.release().catch(() => {}); wake.current = null }
  }, [settings.keepAwake, song.id])

  const chordStyle = shownKey ? prefersFlats(shownKey) : undefined
  const changeIndex = (next: number) => { const item = queue?.[next]; if (item) onQueueIndex?.(item.song, item.key) }

  useEffect(() => {
    const element = sheet.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(entries => setLineWidth(entries[0]?.contentRect.width ?? 0))
    observer.observe(element)
    return () => observer.disconnect()
  }, [song.id])
  useEffect(() => {
    const resetPrintSize = () => setPrintFontSize(null)
    window.addEventListener('afterprint', resetPrintSize)
    return () => window.removeEventListener('afterprint', resetPrintSize)
  }, [])
  const maxColumns = autoZoom && lineWidth > 0 ? Math.max(8, Math.floor(lineWidth / (settings.fontSize * 0.62)) - 2) : Infinity
  const preparePrint = () => {
    setPrintFontSize(calculatePrintFontSize(sheet.current))
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => window.print()))
  }

  return <div className="performance-screen"><header className="performance-toolbar"><button className="icon-button" onClick={onClose} aria-label="Pechar"><X/></button><div className="performance-actions"><button className="secondary-button toolbar-icon" onClick={() => setOffset(value => value - 1)} aria-label="Baixar un semitón" title="Baixar un semitón"><Minus size={17}/></button><span className="performance-key" title={`Tonalidade ${shownKey || 'descoñecida'}`}>{shownKey || '?'}</span><button className="secondary-button toolbar-icon" onClick={() => setOffset(value => value + 1)} aria-label="Subir un semitón" title="Subir un semitón"><Plus size={17}/></button><button className={scrolling ? 'secondary-button toolbar-icon active' : 'secondary-button toolbar-icon'} onClick={() => setScrolling(value => !value)} aria-label={scrolling ? 'Parar desprazamento automático' : 'Iniciar desprazamento automático'} title={scrolling ? 'Parar desprazamento' : 'Desprazamento automático'}><ScrollText size={17}/></button><button className={autoZoom ? 'secondary-button toolbar-icon auto-zoom-active' : 'secondary-button toolbar-icon'} onClick={() => setAutoZoom(value => !value)} aria-label={autoZoom ? 'Desactivar axuste automático ao ancho' : 'Activar axuste automático ao ancho'} title={autoZoom ? 'Axuste automático activado' : 'Axuste automático desactivado'}><ScanText size={17}/></button><button className="secondary-button toolbar-icon" onClick={() => onEdit(song)} aria-label="Editar canción" title="Editar canción"><Pencil size={16}/></button><button className="secondary-button toolbar-icon print-button" onClick={preparePrint} aria-label="Exportar PDF ou imprimir" title="PDF / Imprimir"><Printer size={17}/></button><button className="secondary-button font-size-button" onClick={() => void onSettings({ ...settings, fontSize: Math.max(16, settings.fontSize - 1) })} aria-label="Diminuír tamaño do texto">A−</button><button className="secondary-button font-size-button" onClick={() => void onSettings({ ...settings, fontSize: Math.min(36, settings.fontSize + 1) })} aria-label="Aumentar tamaño do texto">A+</button></div></header>
    <div className="performance-scroll" ref={scroll}><article className="performance-sheet" ref={sheet} style={{ '--print-font-size': `${printFontSize ?? 9}pt` } as React.CSSProperties}><div className="performance-song-heading"><span className="eyebrow">{song.originalKey ? `TONALIDADE ORIXINAL ${song.originalKey}` : 'CANCIÓN'}</span><h1>{song.title}</h1>{song.subtitle && <h2>{song.subtitle}</h2>}{song.artist && <p>{song.artist}</p>}<div className="performance-meta">{shownKey && <span>Key <b>{shownKey}</b></span>}{song.capo > 0 && <span>Capo <b>{song.capo}</b></span>}{song.tempo && <span>Tempo <b>{song.tempo} BPM</b></span>}</div></div>
      {song.document.sections.map(section => <section className="performance-section" key={section.id}>{section.kind !== 'verse' && <h3>{({ chorus: 'Retrouso', bridge: 'Ponte', intro: 'Introdución', outro: 'Final', other: 'Sección', verse: 'Estrofa' })[section.kind]}</h3>}{section.lines.map(line => <ChordLine key={line.id} line={line} size={settings.fontSize} offset={totalOffset} flatStyle={chordStyle} maxColumns={maxColumns}/>)}</section>)}
      {song.notes && <details className="performance-notes"><summary>Notas persoais</summary><p>{song.notes}</p></details>}
    </article></div>
    {queue && queue.length > 1 && <footer className="performance-queue"><button className="secondary-button" disabled={index <= 0} onClick={() => changeIndex(index - 1)}><ChevronLeft size={16}/> Anterior</button><span>{Math.max(0, index + 1)} / {queue.length}</span><button className="secondary-button" disabled={index >= queue.length - 1} onClick={() => changeIndex(index + 1)}>Seguinte <ChevronRight size={16}/></button></footer>}
  </div>
}

export function calculatePrintFontSize(element: HTMLElement | null): number {
  const rows = [...(element?.querySelectorAll<HTMLElement>('.chord-line-row') ?? [])]
  const blankRows = element?.querySelectorAll('.blank-chord-line').length ?? 0
  const sections = element?.querySelectorAll('.performance-section').length ?? 0
  let widestLine = 1
  for (const row of rows) {
    const lyric = row.querySelector('.performance-lyric')?.textContent ?? ''
    widestLine = Math.max(widestLine, Array.from(lyric).length)
    for (const chord of row.querySelectorAll<HTMLElement>('.aligned-chord')) {
      const position = Number.parseFloat(chord.style.left) || 0
      widestLine = Math.max(widestLine, position + Array.from(chord.textContent ?? '').length)
    }
  }
  const lineCount = Math.max(1, rows.length)
  const pageHeight = (297 - 16) * 2.835 * 0.95
  const heightFit = (pages: number) => Math.max(5, (pages * pageHeight - 52 - sections * 13 - blankRows * 10 - lineCount * 2) / (lineCount * 1.77))
  const widthFit = (210 - 16) * 2.835 * 0.9 / (widestLine * 0.62)
  const onePageSize = Math.min(28, widthFit, heightFit(1))
  return Math.max(5, onePageSize >= 9 ? onePageSize : Math.min(28, widthFit, heightFit(2)))
}

export function ChordLine({ line, size, offset, flatStyle, maxColumns }: { line: SongLine; size: number; offset: number; flatStyle?: boolean; maxColumns: number }) {
  const model = useMemo(() => {
    let lyric = ''
    const chords: { at: number; value: string }[] = []
    const directives: string[] = []
    for (const event of line.events) {
      if (event.kind === 'text') lyric += event.value
      else if (event.kind === 'chord') chords.push({ at: Array.from(lyric).length, value: transposeChord(event.symbol, offset, flatStyle) })
      else { const visibleText = displayDirective(event.value); if (visibleText) directives.push(visibleText) }
    }
    return { lyric, chords, directives, blankLine: line.events.length === 0 || line.events.every(event => event.kind === 'text' && !event.value.trim()) }
  }, [line, offset, flatStyle])
  const chordReserve = Math.max(0, ...model.chords.map(chord => Array.from(chord.value).length))
  const lineColumns = Number.isFinite(maxColumns) ? Math.max(8, maxColumns - chordReserve) : maxColumns
  const rows = useMemo(() => splitAlignedLine(model.lyric, model.chords, lineColumns), [model, lineColumns])
  if (!model.lyric.trim() && model.chords.length === 0 && model.directives.length === 0) return model.blankLine ? <div className="chord-line blank-chord-line" aria-hidden="true"/> : null
  return <div className="chord-line" style={{ '--line-size': `${size}px` } as React.CSSProperties}>
    {rows.map((row, index) => <div className="chord-line-row" key={`${row.start}-${index}`}><div className="chord-track">{row.chords.map((chord, i) => <span className="aligned-chord" key={`${chord.at}-${i}`} style={{ left: `${chord.at}ch` }}>{chord.value}</span>)}</div><div className="performance-lyric">{row.text || '\u00a0'}</div></div>)}
    {model.directives.map((directive, i) => <span className="performance-directive" key={i}>{directive}</span>)}
  </div>
}

function splitAlignedLine(lyric: string, chords: { at: number; value: string }[], maxColumns: number): { start: number; text: string; chords: { at: number; value: string }[] }[] {
  const chars = Array.from(lyric)
  if (!chars.length || !Number.isFinite(maxColumns) || chars.length <= maxColumns) return [{ start: 0, text: lyric, chords: chords.map(chord => ({ ...chord })) }]
  const rows: { start: number; end: number; text: string; chords: { at: number; value: string }[] }[] = []
  let start = 0
  while (start < chars.length) {
    let end = Math.min(start + maxColumns, chars.length)
    if (end < chars.length) {
      const minBreak = start + Math.floor(maxColumns * 0.55)
      for (let cursor = end - 1; cursor >= minBreak; cursor--) {
        if (/\s/.test(chars[cursor])) { end = cursor + 1; break }
      }
    }
    rows.push({ start, end, text: chars.slice(start, end).join(''), chords: [] })
    start = end
  }
  for (const chord of chords) {
    let row = rows.findIndex((candidate, index) => chord.at >= candidate.start && (chord.at < candidate.end || (index === rows.length - 1 && chord.at === candidate.end)))
    if (row < 0) row = rows.length - 1
    rows[row].chords.push({ ...chord, at: chord.at - rows[row].start })
  }
  return rows.map(({ start, text, chords: rowChords }) => ({ start, text, chords: rowChords }))
}

function displayDirective(value: string): string | null {
  const match = /^\{\s*([^}:]+)(?::([\s\S]*?))?\s*\}$/.exec(value.trim())
  if (!match) return null
  const name = match[1].trim().toLowerCase()
  if (name === 'comment' || name === 'comment_italic' || name === 'comment_box') return (match[2] ?? '').trim() || null
  return null
}
