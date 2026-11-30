import { useLayoutEffect, useRef } from 'react'
import { calculatePrintFontSize, ChordLine } from './Performance'
import { intervalBetweenKeys, prefersFlats } from '../domain/music'
import type { Song } from '../types'

export type PrintSong = { song: Song; key: string }

export default function RepertoirePrint({ name, songs }: { name: string; songs: PrintSong[] }) {
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    for (const sheet of root.current?.querySelectorAll<HTMLElement>('.repertoire-print-song') ?? []) {
      sheet.style.setProperty('--print-font-size', `${calculatePrintFontSize(sheet)}pt`)
    }
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => window.print()))
    return () => cancelAnimationFrame(frame)
  }, [])

  return <div className="repertoire-print-screen" aria-hidden="true" ref={root}>
    <header className="repertoire-print-heading"><span>O MEU CANCIONEIRO · REPERTORIO</span><h1>{name}</h1><p>{songs.length} {songs.length === 1 ? 'canción' : 'cancións'}</p></header>
    {songs.map(({ song, key }, index) => {
      const shownKey = key || song.originalKey
      const offset = key && song.originalKey ? intervalBetweenKeys(song.originalKey, key) ?? 0 : 0
      const flatStyle = shownKey ? prefersFlats(shownKey) : undefined
      return <article className={`performance-sheet repertoire-print-song${index === 0 ? ' first-print-song' : ''}`} key={`${song.id}-${index}`}>
        <div className="performance-song-heading"><h2>{song.title || 'Sen título'}</h2>{song.subtitle && <h3>{song.subtitle}</h3>}{song.artist && <p>{song.artist}</p>}<div className="performance-meta">{shownKey && <span>Tonalidade <b>{shownKey}</b></span>}{song.capo > 0 && <span>Capo <b>{song.capo}</b></span>}{song.tempo && <span>Tempo <b>{song.tempo} BPM</b></span>}</div></div>
        {song.document.sections.map(section => <section className="performance-section" key={section.id}>{section.kind !== 'verse' && <h3>{({ chorus: 'Retrouso', bridge: 'Ponte', intro: 'Introdución', outro: 'Final', other: 'Sección', verse: 'Estrofa' })[section.kind]}</h3>}{section.lines.map(line => <ChordLine key={line.id} line={line} size={16} offset={offset} flatStyle={flatStyle} maxColumns={62}/>)}</section>)}
      </article>
    })}
  </div>
}
