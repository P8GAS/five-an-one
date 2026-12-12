import { useState } from "react"
import { useSearchParams } from "react-router-dom"
import PlayerCard from "../../components/Players/PlayerCard"
import styles from "./Players.module.css"

function normalize(text) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim()
}

export default function Players({ teams }) {
  const [search, setSearch] = useState("")
  const [params, setParams] = useSearchParams()
  const team = params.get("team") || ""
  const query = normalize(search)
  const filtered = teams
    .filter(t => !team || team === t.abbreviation)
    .flatMap(t => t.roster)
    .filter(p => normalize(p.PLAYER_NAME).includes(query))
    .sort((a, b) => (b.PTS ?? -1) - (a.PTS ?? -1))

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
          value={search} onChange={e => setSearch(e.target.value)} />
        <p>{filtered.length ? `${filtered.length} joueurs · Moyennes par match` : "Aucun joueur trouvé"}</p>
      </header>
      <div className={styles.grid}>
        {filtered.map(player => <PlayerCard key={player.PLAYER_ID} player={player} />)}
      </div>
    </>
  )
}
