import { useEffect, useState } from "react"
import TeamCard from "../../components/Teams/TeamCard"
import styles from "./Teams.module.css"

const storageKey = "nba.favoriteTeams"

function readFavorites() {
  try {
    const ids = JSON.parse(localStorage.getItem(storageKey))
    return Array.isArray(ids) ? ids : []
  } catch {
    return []
  }
}

function useTeamData(endpoint) {
  const [data, setData] = useState(null)
  useEffect(() => {
    const controller = new AbortController()
    async function refresh() {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL || "http://localhost:8000"}/teams/${endpoint}`, {
          signal: controller.signal,
        })
        if (!response.ok) throw new Error(response.statusText)
        setData(await response.json())
      } catch {
        if (!controller.signal.aborted) setData(previous => previous ?? {})
      }
    }
    refresh()
    const timer = setInterval(refresh, 900000)
    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [endpoint])
  return data
}

export default function Teams({ teams }) {
  const [tab, setTab] = useState("West")
  const [favorites, setFavorites] = useState(readFavorites)
  const [storageFailed, setStorageFailed] = useState(false)
  const lineups = useTeamData("lineups")
  const coaches = useTeamData("coaches")

  function toggleFavorite(id) {
    const next = favorites.includes(id) ? favorites.filter(item => item !== id) : [...favorites, id]
    setFavorites(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setStorageFailed(false)
    } catch {
      setStorageFailed(true)
    }
  }

  const pinned = tab === "Favorites"
  const visible = teams.filter(team => pinned ? favorites.includes(team.id) : team.conference === tab)
    .sort((a, b) => (b.stats?.wins ?? 0) - (a.stats?.wins ?? 0)
      || (a.stats?.losses ?? 0) - (b.stats?.losses ?? 0)
      || a.full_name.localeCompare(b.full_name))

  return (
    <>
      <header className={styles.header}>
        <h1 className={styles.title}>NBA Dashboard</h1>
        <p className={styles.subtitle}>Cinq majeurs · Derniers matchs</p>
        <nav className={styles.links} aria-label="Équipes">
          {["West", "East", "Favorites"].map(id => (
            <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
              {id === "Favorites" ? `★ Favorites (${favorites.length})` : id}
            </button>
          ))}
        </nav>
        {storageFailed && <p role="alert">Impossible d’enregistrer vos favoris dans ce navigateur.</p>}
      </header>
      <section className={styles.grid} aria-label={tab}>
        {!visible.length && <p className={styles.status}>
          {pinned ? "Cliquez sur ☆ pour ajouter une équipe à vos favoris." : "Classement indisponible."}
        </p>}
        {visible.map((team, index) => (
          <TeamCard key={team.id} team={team} rank={!pinned && team.stats ? index + 1 : null}
            favorite={favorites.includes(team.id)} onPin={() => toggleFavorite(team.id)}
            coach={coaches ? coaches[team.id] || "Indisponible" : "…"}
            lineup={lineups?.[team.id]} loading={!lineups} />
        ))}
      </section>
    </>
  )
}
