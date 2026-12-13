import PlayerModal from "../../components/Players/PlayerModal"
import { useState } from "react"
import { useSearchParams } from "react-router-dom"
import PlayerCard from "../../components/Players/PlayerCard"
import styles from "./Players.module.css"

const pageSize = 20

function normalize(text) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim()
}

export default function Players({ teams }) {
  const [selection, setSelection] = useState(null)
  const [search, setSearch] = useState("")
  const [params, setParams] = useSearchParams()
  const team = params.get("team") || ""
  const query = normalize(search)
  const filtered = teams
    .filter(t => !team || team === t.abbreviation)
    .flatMap(t => t.roster)
    .filter(p => normalize(p.PLAYER_NAME).includes(query))
    .sort((a, b) => (b.PTS ?? -1) - (a.PTS ?? -1))

  const total = Math.ceil(filtered.length / pageSize)
  const page = Math.min(total || 1, Math.max(1, parseInt(params.get("page"), 10) || 1))
  const start = (page - 1) * pageSize

  function goTo(next) {
    const updated = new URLSearchParams(params)
    updated.set("page", next)
    setParams(updated)
    window.scrollTo(0, 0)
  }

  const pagination = total > 1 && (
    <nav className={styles.pagination} aria-label="Pages des joueurs">
      <button disabled={page === 1} onClick={() => goTo(page - 1)}>← Précédent</button>
      <span aria-live="polite">{page} / {total}</span>
      <button disabled={page === total} onClick={() => goTo(page + 1)}>Suivant →</button>
    </nav>
  )

  return (
    <>
      <header className={styles.header}>
        <h1 className={styles.title}>Players</h1>
        <select className={styles.search} aria-label="Équipe" value={team}
          onChange={e => setParams(e.target.value ? { team: e.target.value } : {})}>
          <option value="">Toutes les équipes</option>
          {teams.map(t => <option key={t.id} value={t.abbreviation}>{t.full_name}</option>)}
        </select>
        <input className={styles.search} placeholder="Rechercher un joueur…"
          value={search} onChange={e => {
            setSearch(e.target.value)
            if (params.has("page")) setParams(team ? { team } : {}, { replace: true })
          }} />
        <p>{filtered.length ? `${filtered.length} joueurs · Moyennes par match` : "Aucun joueur trouvé"}</p>
        {pagination}
      </header>
      <div className={styles.grid}>
        {filtered.slice(start, start + pageSize).map(player => <PlayerCard key={player.PLAYER_ID} player={player}
          onOpen={(player, source) => setSelection({ player, source })} />)}
      </div>
      {pagination}
      {selection && <PlayerModal {...selection} onClose={() => setSelection(null)} />}
    </>
  )
}
